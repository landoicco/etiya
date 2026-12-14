# Decisions

*For reviewers, and for future me: why the project looks the way it does.*

Each entry is a choice that had alternatives worth considering, including the ones that were rejected.

## Three Lambdas, one per domain

One Lambda for gyms, one for exercises, one for workouts, all deploying the **same jar** and selecting their handler with `SPRING_CLOUD_FUNCTION_DEFINITION`.

The split buys separate metrics, logs and configuration per domain, and lets one domain fail without taking the others down. It does **not** make the code smaller or the cold start faster, since each Lambda still loads the full Spring context. With little traffic it also means each function goes cold more often, which is why SnapStart matters.

Rejected: a single Lambda for everything (fewer cold starts but no isolation), and one Lambda per route (more moving parts than three domains justify).

## AWS-specific edge, portable core

The handlers speak `APIGatewayV2HTTPEvent` and route on the event's `routeKey`. Everything below them — services, models, repository interfaces — has no AWS types.

The original design used generic Spring Cloud Function signatures for portability, but that portability was already lost elsewhere: DynamoDB key design, Cognito and the CDK are all AWS. Keeping generic signatures also meant no access to the `routeKey`, path parameters, query parameters or JWT claims, since the adapter only forwards the body and HTTP headers.

The rule that remains: **no AWS type travels past `api/apigateway` or `repository/dynamo`.** Migrating clouds would mean rewriting those two thin edges, not the domain.

Rejected: `spring-cloud-function-serverless-web`, which would keep portable `@RestController`s but adds Spring MVC startup cost, and its handling of Cognito claims was unverified.

## A local bridge instead of a second HTTP layer

`core/src/local/java` holds a controller that turns any local HTTP request into the same API Gateway event AWS would send, including fake JWT claims built from the `X-User-Id` header.

This means local and AWS execute the same handlers, and the same Bruno tests validate both. The alternative — plain `@RestController`s for local use — would have defined every route twice and tested different code than production. The bridge lives in a source folder only the `local` profile compiles, so it cannot reach Lambda.

### The local stack outlived the reason it was built

It was added to approximate AWS on a laptop, including the frontend. That goal is dead and was partly abandoned on the way: Cognito cannot be imitated, so identity is a header; the frontend never joined the Compose file and is [developed against a deployed API](#the-frontend-is-a-pwa) precisely so the real login is exercised.

It is kept anyway, for a reason it was not designed for: **CI has no AWS credentials**, by design, so the local stack is the only way to run integration tests on every pull request without letting the workflow reach AWS. With `EtiyaDev` now [destroyed between uses](deployment.md#two-environments), it is also the only integration environment that exists most of the time. What it does and does not prove is written down in [local development](local-development.md#what-the-local-stack-is-for).

### The two Maven profiles are about what ships, not about imitation

`prod` exists because Lambda's packaging is non-negotiable: it cannot load Spring Boot's nested `BOOT-INF` layout, so the shade plugin builds a flat jar with `start-class` as its `Main-Class`, and it bundles the AWS adapter and the JSON log encoder. None of that depends on a local stack existing — it is simply how the deployable artifact is built.

`local` does the opposite job: it adds `spring-boot-starter-web` and `src/local/java`, both of which **must never reach the Lambda jar**, which is already 54 MB. So the split is *what ships to Lambda versus what does not*, and it survives whatever happens to local development.

The Spring profiles then pick the DynamoDB client at runtime. The one that matters is `@Profile("prod")` on `DynamoDbConfig`, which lives in `src/main` and is therefore in **both** jars: without it, the local build would raise an AWS client next to the local one and the beans would collide. On the other three components the annotation is belt and braces, since `src/local/java` is not compiled into the Lambda jar at all.

## Package layout: layer, then technology

```
api/            portable HTTP layer
api/apigateway/ AWS implementation
api/local/      local implementation (src/local/java)
repository/     interfaces
repository/dynamo/       DynamoDB implementation + client config
repository/dynamo/local/ local client + table initializer (src/local/java)
```

An earlier `aws/` package at the root was renamed: naming by provider broke the pattern `repository/dynamo` already followed. There is no `config/` package; configuration lives with the layer it configures.

## Routes designed for a future frontend

* Resources and HTTP verbs (`POST /gyms`), not actions (`POST /registerGym`).
* `/me/workouts`, never `/users/{userId}/workouts`, so **the client never sends its own user ID**. Adding Cognito did not change a single route.
* Lists return `{ items, nextCursor }` from the start, so adding pagination was not a breaking change.
* No `/v1` prefix yet. There are no clients to break, and a version can later be introduced through a custom domain mapping without touching code.

## Workout IDs are ULIDs, times are UTC instants

See [the data model](data-model.md#workout-ids-are-ulids) for the mechanics. The short version: the ID is derived from `startedAt`, so one sort key serves both "get by ID" and "list by date", with no GSI and no timezone ambiguity.

**Retries are made safe by the ID itself.** The app's offline queue sends a finished workout until it gets an answer, and a lost response would otherwise store it twice. The client generates a ULID once per workout and sends it on every attempt; the server keeps its random part, stamps the time from `startedAt`, and writes conditionally. A repeat gets `200` with the stored workout. Rejected alternatives:

* **An `Idempotency-Key` header**, the Stripe approach: it needs a second item per request, with a TTL, to remember responses, when the workout's own ID can already be the key.
* **`PUT /me/workouts/{id}`**, idempotent by HTTP semantics: a new route in `core` and `infra`, and the ID in the path would have to agree with `startedAt` in the body. Stamping the time on the server removes that coupling.
* **Comparing the body on a repeat and answering `409` when it differs**: it only happens if the client reuses an ID for another workout, which is a bug in the client. The stored workout is returned as is.

Both `startedAt` and `endedAt` are required because **the database only stores completed workouts**. A session in progress belongs on the client (localStorage or IndexedDB), which also makes the app usable in a gym with bad signal.

## Server-generated IDs and 409 on duplicates

**Gyms are shared; exercises are curated, plus each user's own.** A gym is not owned by anyone: a user who does not find theirs registers it, and everybody else finds it from then on, which is the point — two people at the same gym find it already there. Two users typing the same name land on the same slug and the second gets `409`, which the app treats as "select the existing one".

Exercises started out the same way and changed before the first release. A shared list that anyone adds to grows with every user's variants, most of which nobody else uses, and names that differ more than a slug can absorb, like "Bench Press" and "Press de banca", become two entries: detecting synonyms would need curated aliases or fuzzy matching, and fuzzy matching gets "Pull-up" and "Chin-up" wrong. So the **shared catalog is curated**, written only through `POST /catalog/exercises` by the Cognito `admins` group, which is how the seed fills it, and **what a user adds is private to them**. It had to happen before production, because data has no owner once it is written: exercises added by real people to a shared list could not have been split up afterwards.

The destination is chosen **by the route, not by the caller**. An admin using the app still adds private exercises; only a request that explicitly names the shared catalog writes to it. That is what lets one account be both the person training and the person curating, without a second login and without anything leaking into everyone's list by accident. The muscle groups and categories come from fixed lists in both cases, so at least those cannot drift.

Catalog IDs are slugs derived from the payload, and any `id` in the request is ignored. Creation uses a conditional write, so registering the same gym twice returns `409` instead of silently overwriting the stored one. Workouts use the same conditional write, but a repeat is a retry rather than a conflict, so it returns the stored workout, [see above](#workout-ids-are-ulids-times-are-utc-instants).

For gyms, the slug includes the optional branch and the city, so two locations of the same chain coexist. The city is part of the ID because branches of one chain can share a name across cities.

Known limitation: `city` is free text, so `Monterrey` and `Monterrey, NL` produce different IDs. Google Places (`place_id`) is the real fix, and can be added later without changing the model.

### Exercise variations live in the name

A bench press is flat, inclined or declined, with a barbell, dumbbells, a machine or a Smith. Every one of those is a different exercise — nobody progresses the same way on incline as on flat — so each is its own catalog entry, and the variation is carried **in the name** rather than in fields beside it.

That is not only the cheapest option, it is the one the rest of the design forces. **An exercise's id is the slug of its name, and every stored workout holds that id.** Identity therefore cannot be restructured without orphaning history, so whatever describes a variation has to be either part of the name or metadata that does not touch the id.

The risk this leaves is not that a name cannot express a variation — names are 50 characters and the longest in the catalog uses 46 — but that two people express the same variation differently. The defences are a grammar, and a seed catalog complete enough that people pick instead of type:

```
[Modifier] [Equipment] [Movement]        singular
```

`Incline Dumbbell Bench Press`, `Close-Grip Barbell Bench Press`, `Single-Arm Cable Row`, `Machine Chest Press`. Three rules decide the awkward cases, and all three came out of naming a real gym's worth of exercises:

* **A cable attachment enters the name only where it separates exercises that are actually done.** Rope, V-bar and straight bar are three different pushdowns, so all three are named. A single-arm overhead extension has no competing attachment, so it stays `Cable`.
* **Where one variant is the obvious default, only the exceptions are marked.** The seated cable row is the V-handle one, so it keeps the plain name and the other is `Wide-Grip Seated Cable Row`. Search puts a name that starts with what was typed first, so the plain one also comes up first. Where there is no default, as with pushdowns, every variant is marked.
* **The equipment word stays when dropping it would create ambiguity.** `Straight-Bar Triceps Pushdown` needs no "Cable", since a pushdown is only ever a cable. `Straight-Bar Cable Curl` does, or it reads as the free-weight `Barbell Curl`.

Brand names stay out: a machine is `Machine Hip Thrust`, not the name of the manufacturer that gym happens to buy from.

The seed catalog is therefore part of the design rather than sample data, and it was written before production had one to migrate — because renaming an entry changes its id, which was free before the launch and is a migration from now on.

## Cognito from the first deploy

Self sign-up is disabled, so only an administrator creates users. The JWT authorizer sits on **every** route, which means unauthenticated traffic is rejected by API Gateway before any Lambda runs.

Adding auth later would have meant a temporary mechanism to throw away. Instead, identity comes from the `sub` claim in both environments, with the local bridge providing it.

Rejected for dev testing: IAM authorizers (secure but thrown away once a frontend exists), a Lambda authorizer with a shared secret (custom code to maintain), and relying on an unpublished URL (not a control at all).

## Provisioned DynamoDB, SnapStart behind an alias

The table is provisioned at 5/5 because the always-free tier covers provisioned capacity, while on-demand bills from the first request. SnapStart is enabled and each Lambda is exposed through a `live` alias, because **SnapStart only applies to published versions**: pointing the API at the function directly would silently disable it.

Throttling and access logs on the stage are set through an escape hatch (`CfnStage`), since the L2 construct does not expose the default stage's settings. That is the most fragile code in the stack and the first thing to check if a CDK upgrade breaks synthesis.

## Security rules checked on every synth

[cdk-nag](https://github.com/cdklabs/cdk-nag) runs the *AwsSolutions* rules on every `cdk synth`, so CI fails on any finding that is neither fixed nor acknowledged. An acknowledgment requires a written reason, and it lives next to the resource it applies to.

The first run found nine issues. Three were fixed, since they cost nothing or close to it:

* **Stronger password policy**, now requiring symbols. It applies the next time a password is set.
* **Access logs on the API.** Requests rejected with `401` never reach a Lambda, so before this they left no trace at all.
* **Point-in-time recovery on the table**, billed per GB of data, which here is a fraction of a cent. Rehearsed on 2026-12-13 against production. A restore lands in a new table without point-in-time recovery, deletion protection or tags, so a recovery copies the items back into `EtiyaProd-Workouts` instead of pointing the Lambdas at the copy: the table the stack owns keeps its protections, nothing drifts from the CDK, and one user's partition can be recovered without touching anyone else's. The procedure is in [deployment](deployment.md#restoring-the-table).

The rest are acknowledged, each with a trigger in [still open](#still-open) except MFA, which is decided:

| Rule | Why it is accepted today |
|---|---|
| MFA not required, Cognito *Plus* plan not used | Decided, not postponed: the app is opened at the gym between sets, a second step would cost every sign-in, and a workout log holds nothing that warrants it. *Plus* is paid, and required MFA would break the CLI login Bruno uses |
| AWS managed policy on the Lambda roles | `AWSLambdaBasicExecutionRole` only grants writing logs |
| Lambda runtime is not the latest | Java 21 is LTS; moving to 25 changes the whole toolchain at once |
| SnapStart without a published version | A false positive: each function publishes one behind the `live` alias |
| No access logs on the web bucket or the distribution | Both would need a log bucket; the files are public by design and the API access logs record every call that matters |
| No WAF or geo restriction on the distribution | WAF is billed per web ACL and per request, and the distribution only serves static files |
| TLS 1.0 allowed for viewers, only on a copy deployed without a domain | The default `cloudfront.net` certificate does not allow choosing the minimum version; with a domain the minimum is TLS 1.2 |

cdk-nag 3 matches acknowledgments by exact ID, walking up from the resource to its parents. Rules that report one finding per permission, like `AwsSolutions-IAM5[Action::s3:List*]`, need one acknowledgment each.

## Infrastructure as a separate Maven project

`infra/` has its own `pom.xml` and no parent project. It changes for different reasons than `core`, and `aws-cdk-lib` must never end up in the Lambda jar. The price is duplication that has to be kept in sync by hand: function names, route keys and table keys.

## Per-deployment values stay out of the repo

`bruno-tests/environments/Dev.bru` is ignored and a `Dev.example.bru` with placeholders is versioned instead. The API URL and the Cognito user belong to whoever deployed the stack, and publishing a live URL invites traffic that is billed even when it is rejected.

The web app follows the same rule: it reads those values from a `config.json` that the deploy script writes next to the build, never from the source or from build-time variables.

The AWS account ID never appears in versioned files either. It is not a credential, but a public repo has no reason to carry it, and anything that would need it, like an acknowledgment naming the CDK assets bucket, is avoided.

## The frontend is a PWA

The app is meant to be used with one hand, between sets, on a phone. A progressive web app opens from a link with nothing to install, and a service worker keeps it working with bad signal. Vite, React, TypeScript and Tailwind are mainstream choices that need no justification to whoever reads the code next.

* **The workout in progress lives on the phone**, in IndexedDB, and is sent once finished. A send that fails waits in a queue and is retried when the app opens or the connection returns; iOS has no Background Sync. Those retries are why workout idempotency comes before any other API change.
* **The set logger is pinned to the bottom of the screen** and the workout scrolls above it. Everything tapped repeatedly during a set — the steppers, the unit, "Log set" — stays under the thumb of the hand holding the phone, and never moves as the exercise list grows. "Add exercise" closes the list and sticks above the logger once the list scrolls, with the exercises fading under it: at the end of a long list it was off screen, the one control a workout needs five or six times. The logic behind it is a set of pure functions in [`web/src/workout/workout.ts`](../web/src/workout/workout.ts), which is what the unit tests cover; the screens themselves are not tested.
* **The exercise catalog is downloaded whole and searched on the phone.** `GET /exercises` takes no limit and sends no cursor, so one request brings all of it; it is kept in IndexedDB and seeded into the query cache before the first render, as **already stale**, so the picker opens on the stored copy and a fresh one replaces it on the same launch. Seeding it as fresh instead is what the cache does by default, and it quietly means a phone that already holds a copy never sees a new catalog at all. That buys a picker that answers as fast as the typing, a substring search instead of the prefix one the API does, and a catalog that still works in a basement. It stops being the right trade when the catalog outgrows a single response, which is also when the API will need paging. The catalog and the gyms also stay in the query cache for as long as the app is open (`gcTime: Infinity`): by default a query nobody is reading is dropped after five minutes, and that is exactly what happens to the picker between two exercises. Reopened, it waited on a cold Lambda instead of the copy on the phone, and offline it claimed there was no copy at all.
* **The last month of workouts is kept on the phone.** [`history/lastMonth.ts`](../web/src/history/lastMonth.ts) fetches the last 30 days, and never less than the latest workout, so "Last workout" survives a break longer than that. It is stored and seeded like the catalog, so the home screen opens on it instead of waiting on the network, and its query key sits under `["workouts"]`, so the send queue's invalidation refreshes it once a workout goes through. Workouts still in the queue are merged in wherever it is read: the session from the basement counts before it is sent. Signing out deletes it, with the catalog. 30 days is a window, not a requirement: a new user's stats start from their first session.
* **The home screen is a menu, not a feed.** The ten most recent workouts it used to show pushed "Start workout" off the screen. It now says what was trained last ("Push · Tuesday, 3 days ago"), as a reference for what comes next, then History and About, with Start at the bottom, in reach of the thumb.
* **A day's split is derived from its exercises, not stored.** A stored workout carries an exercise's id and name, not its category, so [`exercises/dayCategory.ts`](../web/src/exercises/dayCategory.ts) looks each one up in the catalog on the phone: push, pull or legs with the most sets wins, core, cardio and other only count on a day with none of the three, a tie names both ("Push + Pull"), and an exercise missing from the catalog is left out. It labels the home screen's last workout and every card in the history.
* **The picker does not open on the category being trained.** It was planned, and dropped: the category chip filters the search too, so on a push day the abs would be hidden until "All" was tapped, which trades the tap it saves for a confusing one. The chips are one tap away already.
* **Extra information waits behind a tap.** The app is meant to be quiet between sets, so what is not needed for logging the next one is one tap away rather than always on screen. Each exercise in a workout has a small stats icon that opens a sheet with its last 30 days: the average and the max of each session's heaviest set, and that set for every session, newest first. The average is of each session's heaviest set rather than of every set, because warm-ups would drag it down. It is shown in the unit of the exercise's last set, converting kilograms and pounds; a set without weight counts reps instead, and the two are never mixed.
* **Exercises have pictures, and the pictures are not in the repo.** The first thing new users said was that they did not recognise exercises by their English names, and a picture names nothing. Each is a pictogram of two phases, start and end, in one colour used as a CSS mask, so it is painted with the theme's tokens and follows the dark mode without being redrawn. The picker shows the end phase as a thumbnail beside the name, and tapping it opens both phases with a sentence on how the exercise is done; tapping the name still adds it, so looking never adds. Exercises without a picture, such as a user's own, keep the row they always had. The art and its descriptions live in the bucket under `art/`, uploaded apart from the build, with an index of which exercises have one: the code is MIT and public, but the art is what gives this deployment its look, so a fork brings its own or goes without — and without, CloudFront's fallback answers the index with `index.html`, which the app reads as "no pictures". The bucket is versioned because it holds the only copy, and the service worker keeps the pictures for the basement while fetching fresh ones in the background, so a redrawn picture arrives without a release. They are not secret: CloudFront serves anything in the bucket.
* **The history pages by a button, not by scrolling.** A tap is honest about costing a request, and an infinite scroll is easy to trigger by accident on a phone held in one hand.
* **A workout opened from the history is already in hand.** The detail screen seeds itself from the history already loaded, so it appears with no wait and reads the same with no signal, and only fetches when it was opened cold, by a link or a reload. Nothing refreshes it afterwards, because a stored workout cannot change: there is no `PUT` yet.
* **The URL says what is on screen, sheets included.** A phone's back gesture is the app's main way out of anything, and without this it leaves the app instead of closing what is on top. So there is no separate stack of open sheets to keep in step with the browser's: picking an exercise is `/workout/exercises`, adding one is `/workout/exercises/new`, and closing either is the same `history.back()` the gesture performs. The router is [one small file of our own](../web/src/app/router.ts) rather than a library, because parsing ten paths is not worth a dependency, and its parsing is where the tests are. The typed name of a new exercise rides in the history entry instead of the path: it is a half-finished thought, not something worth linking to. Deep links already work, since CloudFront falls back to `index.html` and so does the service worker.
* **Anything that throws away work asks twice.** Discarding a workout and undoing a set both arm on the first tap and act on the second, and both forget after four seconds, so a tap in a pocket cannot arm one and a later one finish the job. Only the behaviour is shared, in `useConfirm`; each button renders its own two states, since what differs is the words and the colour. Undoing also moved out from under "Log set", where it was full width one line below the button a thumb taps all session: it was hit by mistake in a gym, and a set logged by hand is not recoverable. A confirmation, not a dialog — a modal between two sets would cost more than the accident it prevents. On an exercise with no sets the same button reads "Remove" and takes the exercise out of the workout, so one added by mistake does not have to sit there until the end. It never removes an exercise with sets: those are undone one by one first, so nothing logged goes in a single tap. That replaced swiping an exercise away, which would have been a second gesture for the same job and a way to lose every set at once. For the same reason "Finish" is always enabled, even before the first set: the sheet it opens is also the only way to discard, and a workout with no sets had no way out. "Save" in that sheet still waits for a set.
* **Backing out of a workout in progress bounces back into it**, which costs a dead press and, twice, leaves the app. That is not a problem worth solving: the workout lives in IndexedDB, so leaving loses nothing and reopening lands straight back on it.
* **The app asks the browser to keep its storage, and says so when it will not.** A finished workout lives only on the phone until it reaches the API, and a browser may clear a site's storage to reclaim space; Safari does it to sites that have not been opened for a few days. [`navigator.storage.persist()`](../web/src/platform/storage.ts) takes that right away. It is asked for once at startup rather than when the first workout is saved, so the guarantee is already in place before there is anything to lose — the cost being that Firefox, the only browser that puts the question to the person, asks it before the reason is obvious. Nothing is nagged: the warning appears only when a workout is actually waiting *and* the browser refused, and it says the one thing that turns the refusal into a yes, which is adding the app to the home screen. Safari grants it to a home-screen app, Chrome to one it considers installed.
* **Finishing a workout queues it; the queue sends it.** The finish button writes the request to IndexedDB and returns to the home screen without waiting for anything, because the gym is the one place a phone reliably has no signal. The queue is emptied when the app opens and whenever the connection returns, which together cover walking out and opening the app on the way home; iOS has no Background Sync to do better. Sending is sequential, so workouts keep the order they were finished in, and the first one that cannot reach the API stops the rest from trying. A repeat is safe because the request carries the client ULID, so a send that actually went through the first time answers `200` with the stored workout. A `4xx` other than `401` or `429` is the API meaning it: that workout is marked on the home screen with the reason and can only be discarded, rather than retried forever.
* **An exercise added without reaching the API is queued too.** Until `web-v1.5.1` it was dropped: the workout carried the name, but the exercise never reached the catalog, so the picker never offered it again. It happened with signal, since the request never left the phone, and the likeliest cause is the access token failing to refresh mid-workout. Now it is queued, and the queue registers it before sending workouts; a `409` counts as done, and a refusal for good drops it. The picker lists it at once, but **kept out of the catalog and picked by name only** until it is registered: a workout pointing at an id the API does not have yet would be refused whole, and its sets still count in the exercise's stats, which match by slug. The queue removes what it registered from what is stored *then*, not from what it read before the network, so an exercise queued meanwhile survives. Like the workouts, queued exercises hold sign-out.
* **Signing out waits for the queue to empty.** The queue does not record whose workouts it holds, and the owner comes from the token it sends them with, so on a shared phone whoever signed in next would send the previous person's workouts as their own, into their history for good. While anything is queued, "Sign out" is replaced by a line saying why; a refused workout can be discarded, so nothing keeps someone signed in forever. Recording the owner in each queued workout was rejected: it would leave workouts nobody present can send, with no good answer for what to do with them. Signing out also deletes the phone's copies of the exercise catalog, which holds that user's own exercises, and of their last month of workouts.
* **A workout longer than twelve hours is saved with its end capped**, not thrown away. The API refuses anything longer and would refuse it forever, so an unfinished workout from the night before would sit in the queue for good. The summary shows the duration before anything is sent, so the absurd number is visible rather than silent. Recording the time of the last set, which would give a truthful end instead, is in [still open](#still-open).
* **The gym is chosen when the workout starts, not when it ends.** Where you are is known before the first set and awkward to recall after the last one, and the end of a workout should be one button. So "Start workout" opens the gym list, every row starts the workout there, and the gym of the previous workout sits on top: training where you always train is one tap. It stays optional, because training at home must not be a dead end. The gym is remembered per device rather than per account, since it is about where this phone has been.
* **The app builds slugs the same way the API does.** An exercise's id is the slug of its name, so [`web/src/platform/slugs.ts`](../web/src/platform/slugs.ts) repeats `Slugs.of` step for step, and its tests are the cases from `SlugsTest` copied over. That is what lets the app recognize an exercise the catalog already holds, and land on the right one when a registration comes back `409` because somebody added it first. It is also what identifies an exercise inside a workout: two are the same when `id ?? slugOf(name)` agrees, so one added without an id merges with the same one added with it rather than appearing twice. That case is not hypothetical — the network dropped the reply to a `POST` the server had saved, the app fell back to the name alone, and the retry came back with the real id.
* **The palette is a set of tokens, light and dark, and every contrast was measured rather than eyeballed.** [`web/src/index.css`](../web/src/index.css) defines them and nothing else in the app spells a colour out. Two are the same orange doing different jobs: `#f97316` reads at 2.6:1 on the bone background, which is illegible, so the bright one only ever fills a button and `accent-ink` is the one that carries a label. Text clears 4.5:1 in both modes, including the dark label on the gradient buttons, which is why the gradient is the same in both. The dark mode (warm charcoal) follows the phone's setting; an in-app switch can come later. `BACKGROUND` in `vite.config.ts` has to keep matching the light `--color-surface`, because the manifest paints the screen before the first render, and it takes one colour, so the splash is light even in dark mode. The bar above the app follows both modes through two `theme-color` tags.
* **Inter is bundled with the app, not fetched from Google Fonts.** A gym basement has no signal, and a font that falls back mid-workout is the thing this app exists to avoid. It comes from `@fontsource-variable/inter`, and the service worker precaches only the Latin file (~50 kB), the one the English UI and Spanish names need. Numbers use tabular figures so a timer or a weight does not shift while it changes.
* **The home screen greets by first name, from Cognito's optional `name` attribute.** It exists on every pool without being declared and rides in the ID token, so it is set at invitation or with `admin-update-user-attributes` (see [deployment](deployment.md#inviting-someone)), and the app shows its first word. It must stay optional and must not become a sign-in alias: both are fixed when a pool is created, and replacing production's pool gives every user a new `sub`, orphaning their workouts. The name and email last read online are kept on the phone and forgotten on sign-out, because the app is mostly opened in a gym with no signal and an expired token, when reading them needs the network. If other users ever need to see a name, it belongs in a profile item under `USER#<sub>`, where the API can return it.
* **One drawing is the icon, the favicon and the logo.** A loaded barbell on the buttons' gradient, in [`web/public/icon.svg`](../web/public/icon.svg); the build generates every icon size and the favicon from it, and `ui/Barbell.tsx` repeats its shapes for the logo on the sign-in steps and About. It keeps the barbell the app had, so an installed phone that updates still recognises it. Everything stays inside the central 80% circle, the part a maskable icon keeps whatever shape the phone crops it to.
* **The screen is kept awake while a workout is open**, through the Wake Lock API, and the lock is taken again whenever the app returns to the foreground, since browsers drop it on the way out. A browser without the API simply does not get it: the alternative, a hidden looping video, is a battery cost and a hack.
* **Login is the app's own form, using Amplify Auth with SRP**, so the password never travels to the server. The Cognito Hosted UI would mean a redirect to a generic page, which breaks the feel of an app on a phone.
* **Without a session, the app opens on a landing that teaches it**, since `web-v1.6.0`: a carousel of the app's own screens inside a phone frame, each step a verb, one line and the control it is about ringed, with Sign in always in reach. It is for invited friends and for visitors from LinkedIn, so it is never shown signed in: whoever has an account was invited and shown the app. A user whose session ended does see it, on purpose rather than straight on the form: it is where new features can be shown to people who already use the app. About stays on its route, reachable from the last step and still behind the avatar; Sign in opens the form as before, now with a way back.
* **The landing's screens are the real components, fed demo data**, so they follow the theme and cannot go stale the way screenshots would. The data cannot reach them through the real hooks, though: those save what they fetch on the phone, under the keys the app reads at startup, so a demo workout could show up in a real user's home after signing in. The demo has its own `QueryClient` instead, seeded before anything renders and with every query disabled, so no query function ever runs; its API refuses every call, and the frame is `inert`. Two screens read the phone or the browser on their own, and take an optional prop the demo sets: the gym picker its "Last time" gym, the workout screen its wake lock, which would otherwise keep a visitor's screen on.
* **Inside the frame the app's sheets stay in the phone.** They are `fixed` and sized in `dvh`, so the screen area carries a transform, which makes it the box they fill, and `index.css` fits `dvh` and the safe areas to it there. The ring is drawn by the frame over the screen rather than as an outline on the element, which a scrolling list clipped, with the element's own corner radius. On a phone the frame keeps a legible size and is cropped around the ring, with fading edges; scaling the whole phone down left its text at about 8px.
* **Installing is taught, not prompted.** An iPhone | Android switch, preselected by the device, shows the numbered steps and a neutral browser menu; on PC, "Made for your phone". A one-tap install button through `beforeinstallprompt` was turned down: it exists only on some Android browsers, and steps that work everywhere are one thing to explain instead of two. The step is hidden when the app already runs installed.
* **A shared link previews the app.** `index.html` carries the Open Graph tags, and `public/og-image.png` is a designed card rather than a capture: the headline beside the last-workout card and a bench press's sets, drawn from the app's own pieces. Crawlers need absolute URLs, and the domain is the stack's configuration, so `index.html` holds `%SITE_URL%`, which `deploy.sh` sets from the `WebUrl` output and a small plugin in `vite.config.ts` fills in. Without it, in development or CI, the URLs are left relative, which only matters for a link shared to that build.
* **S3 and CloudFront, on the project's own domain, `etiya.licaza.dev`.** Service workers require HTTPS, and CloudFront's always-free tier covers personal use. The app started on the default `cloudfront.net` address and moved once there was something to share: a name that says what it is, and a certificate that allows TLS 1.2 as the minimum. The domain is configuration in `infra/cdk.json`, not code, so a copy in another account deploys with its own or with none; the hosted zone is given by id because a lookup would need credentials to synth and would commit the account id in `cdk.context.json`.
* **Both addresses are allowed in CORS, for now.** An installed app belongs to the address it was installed from, queue included, so the old one has to be able to send what it holds before it is removed. Redirecting the old address right away would leave that app half working: a browser refuses a service worker served through a redirect, and `config.json` would fail on CORS.
* **The bucket is private** and only CloudFront can read it, through Origin Access Control. S3 website hosting would need a public bucket and serves HTTP only.
* **Caching is decided by CloudFront, not by S3 metadata.** Files under `/assets/*` carry a content hash in their name, so they are cached for a year as `immutable`. Everything else is never cached, because a stale `index.html` or service worker would keep phones on an old version. That makes invalidations unnecessary. Deep links fall back to `index.html` on a 403 or 404, since the app routes in the browser.
* **The app is uploaded by a script, not by the CDK.** `BucketDeployment` would add a Lambda of the CDK's own to the stack, which needs nine cdk-nag acknowledgments, one of them naming the account's assets bucket. [`web/scripts/deploy.sh`](../web/scripts/deploy.sh) runs `aws s3 sync` instead, so a UI change never goes through CloudFormation. The cost is a second command, and emptying the bucket by hand before `cdk destroy`.
* **Stack values reach the app at runtime**, through a `config.json` written next to the build. One build works for any stack, and changing the API does not mean rebuilding the app.
* **Development runs against a deployed API on AWS**, not the Docker stack, so the real login is exercised from day one. With dev destroyed between uses that is usually production's: `npm run config` defaults to it, and localhost is an allowed origin there too. The alternative needed a mode without login that would exist only for development.

### The web app is grouped by feature, not by kind

```
src/
  main.tsx  index.css

  app/        the shell: the home screen, the account sheet, About and the router
  auth/       signing in
  landing/    what a visitor sees before signing in: the carousel, the phone frame
              and the demo data its screens run on
  workout/    logging one: the screen, its components, and the pure logic under them
  exercises/  the exercise catalog and its picker
  gyms/       the gym catalog and its picker
  history/    past workouts: the list, one of them, the last month on the phone
              and the stats of one exercise
  platform/   what belongs to no feature: the API client, config, storage,
              the send queue, slugs, the browser-API hooks
  ui/         the visual pieces every feature shares: buttons, icons, sheets,
              the search field, the logo
```

Each folder holds a feature's screen, its components, its pure logic and that logic's tests together, instead of `components/`, `hooks/` and `api/` folders that would each hold a slice of everything.

The reason is how changes arrive. Every item in [still open](#still-open) is shaped like a feature, not like a layer: carrying last session's numbers forward is `workout/`, logging cardio as time is `workout/` and `history/`, a workout clock that pauses when forgotten is `workout/` and `platform/`. Grouping by kind would scatter each of those across four folders, and would put a whole screen and a two-state button in the same drawer because both are "components".

`platform/` is the exception that keeps the rule honest: it is not a feature, it is the things every feature needs, and anything landing there should be something no single feature owns. `ui/` is the same exception for what is seen rather than what runs underneath.

**Imports say where a module lives.** `@/` resolves to `src`, declared in `tsconfig.json`, `vite.config.ts` and `vitest.config.ts` — all three, since the test config does not inherit the app's. A sibling is still imported as `./Stepper`, so an import reads either "my neighbour" or "this lives over there", and no path counts `../` upwards.

**One component per file, where a file earns its keep.** A component imported from anywhere else gets its own file. One that is the private presentation detail of a single caller — `Line` inside the finish sheet, `StepButton` inside the stepper — stays with it, because a file whose export boilerplate outweighs its body makes its neighbour harder to read, not easier. `WorkoutScreen.tsx` held fourteen components and 528 lines before this rule was applied to it; it now holds two. The longest files left are the two pickers, at a bit over three hundred lines each, and they are the rule working rather than failing: each holds seven or eight components, of which exactly one is exported and the rest are private to the screen that renders them.

## Workouts are not deleted

The app will not grow a way to delete a workout. That was decided, not postponed.

A training log is worth keeping because it is **faithful**. Deleting a session edits your own history; correcting a number does the opposite, which is why the two are not the same feature wearing different names. Deletion is also irreversible and lives one stray tap away from an hour of training — the same risk that put [two taps](#the-frontend-is-a-pwa) on discarding and undoing.

The case for building it was that deleting is simpler than editing: one route, no merge, no partial update. That is a cost argument about the implementation, dressed up as a reason for the person using it, and it did not survive the question of what a log is for.

**What was built instead is "View summary"** in the finish sheet, folded away by default, listing every exercise's sets with their reps and weight. The sheet already showed duration, gym, and a count of exercises and sets — the *shape* of the workout, without a single number in it. A typo lives in the numbers, so the confirmation was checking everything except where a mistake actually happens. Now the numbers are on screen before anything is saved, which is the moment a mistake is still free to fix.

If that turns out not to be enough, the next step is editing a **set**, not deleting a workout, and it needs `PUT`. `DELETE` is not in [still open](#still-open), because it is not waiting for a trigger.

## Changing the stored shape later

Stored data outlives the code that wrote it, and this project expects plenty of changes. The plan, cheapest first:

* **Add, do not change.** `StaticTableSchema` ignores attributes it does not recognize and leaves absent ones `null`, so a new field is readable next to items written before it existed. Most changes can be designed this way, and those need no migration at all.
* **Upgrade an item when it is read** when a change cannot be additive: the old shape is mapped to the new one in memory, and written back on the next save. No downtime, no separate job.
* **A one-off script** when a backfill really is needed: scan the table, rewrite the items, with an on-demand backup taken first. At a few MB and a few thousand items this runs in seconds for pennies — [`scripts/seed-catalog.mjs`](../scripts/seed-catalog.mjs) is the same pattern. Migrations are cheap here and only stop being cheap at millions of items.
* **[`schemaVersion`](data-model.md#every-item-says-which-shape-it-was-written-with) tells the three apart**, which is why it is stamped from the first production write.

**AWS Glue was considered and rejected.** It is Spark-based ETL for data lakes: billed per DPU-hour with a per-run minimum, which for a table this size costs more than everything else in the project combined, and it brings a crawler, a catalog and job scripts to solve a problem a `for` loop solves. It is also the wrong shape, since migrating in place means reading DynamoDB and writing back to it. Glue's moment would be **analytics** — trends across workouts — and even then DynamoDB's native S3 export with Athena is serverless and cheaper; Glue only earns its place once the transformation itself is complex.

## Still open

Deliberately postponed, with the trigger that would justify each:

| Item | Do it when |
|---|---|
| Reserved concurrency per Lambda, which needs the account's limit of 10 concurrent executions raised first, since Lambda keeps 10 unreserved | Real traffic, not the prospect of it. The stage already throttles at 10 requests a second, which with SnapStart-warm invocations of a few hundred milliseconds is three or four concurrent executions: the throttle bites long before the account limit does, and it is also what guards the budget. A queue in front of writes would not change this either — reads cannot be queued, writes would lose the `201`/`200` answer that makes them retry-safe, and the retry queue that role needs already runs on the phone |
| Cardio with its own data, so it is logged as time, machine, incline or speed rather than a count. Which fields comes from the maintainer first; on [the radar](roadmap.md#on-the-radar) | Logging cardio becomes common |
| **The first set of an exercise starting from last session's numbers** instead of from `10 × 0`. Within one workout this already happens, through `nextSet`, and the previous sessions are already visible behind each exercise's stats icon. What is left is seeding the first set from them: the [last month on the phone](#the-frontend-is-a-pwa) already holds what it needs, so no new route is involved | Its trigger has fired — the MVP shipped. Nobody remembers what they lifted, not even from two days ago, which is a large part of why a log is worth keeping at all: this is close to the point of the app rather than a nicety. Scheduled in [the roadmap](roadmap.md#next) |
| The time of the last set recorded on the workout in progress, so a workout somebody forgot to finish ends when the training did instead of at the twelve hour cap | Scheduled in [the roadmap](roadmap.md#next), as a clock that stops after 5 minutes without a set |
| **A manual pause** of the workout clock, for a break mid-workout. The duration is `endedAt - startedAt`, so a pause that counts needs a `pausedSeconds` on the workout, an API change, while the clock that stops when forgotten needs none | Breaks turn out to skew durations |
| Deploying the web app from CI, with an AWS role assumed through GitHub OIDC instead of stored keys, running the same `deploy.sh` | Deploying by hand becomes a chore, or someone else contributes |
| **Retiring the `cloudfront.net` address**: a CloudFront Function answering it with a 301 to the domain, so there is one canonical address for links and search engines, and its origin dropped from the API's CORS | Every installed app has moved to the domain. Planned with the Java packages release |
| A link to a personal website in About, beside GitHub and LinkedIn | The website exists |
| `gymName` read from the catalog instead of trusting the client | Anything other than this app writes a workout. The history does show the name now, so a wrong one would be visible — but the only client there is reads it from the catalog it downloaded, so getting it wrong takes a hand-written request |
| `PUT` for a workout, so a set logged with the wrong number can be corrected | "View summary" before saving turns out not to catch enough of them. `DELETE` is not here on purpose: it was [decided against](#workouts-are-not-deleted), not postponed |
| Moderating the shared gym catalog (reporting, merging or hiding entries) | Duplicates or wrong entries start getting in the way. MFA is not here: it was [decided against](#security-rules-checked-on-every-synth) |
| **Spanish search terms for the shared catalog.** The users read English but talk about the gym in Spanish, and one exercise goes by several names: at the gym, "jalón con triángulo" was not recognisable as a lat pulldown with a V-bar. Typing the name you know should find it while the interface stays in English. The other half of this, a picture per exercise, [is done](#the-frontend-is-a-pwa). Descriptions in another language would be a second index beside the first (`index.es.json`), never a change to its shape, which installed apps already read | The next change to the catalog, or the pictures turn out not to be enough |
| **`equipment` on a catalog exercise** (barbell, dumbbell, machine, cable), which is what makes total load derivable: a set records [what one implement weighs](data-model.md#what-the-two-numbers-in-a-set-mean), and only the exercise knows whether there were two of them. Additive, and it fixes every workout ever stored at once, since a workout references the exercise by id | Something needs the total rather than the number logged — a volume chart, or grouping every bench press variant together. Note there is no `PUT /exercises`, so backfilling the entries that already exist means a new route or a one-off script |
| **Making `prod` the default Spring profile instead of `local`.** `application.properties` sets `spring.profiles.active=local`, so the production jar defaults to a profile whose beans it does not contain, and only works because `Functions.java` overrides it with `SPRING_PROFILES_ACTIVE=prod`. Inverting it — `prod` by default, `local` set by the Dockerfile and Compose — would make the safe value the default one | Any change to how the Lambdas get their environment. Today it works; the failure mode is what argues for it, since dropping that variable would leave a Lambda with no `DynamoDbClient` bean, failing at startup rather than at build time |
| Narrower IAM: per-item-type conditions instead of `grantReadWriteData`, and an inline logs policy instead of the managed one | Tightening dev into something production-shaped |
| Java 25: Lambda runtime, flake JDK, Docker images and compiler release together | Spring or a dependency needs it, or Java 21 nears end of support on Lambda |
| Measuring the real cold start in CloudWatch | Latency becomes a complaint. It did once, and the cause was on the phone: the cached catalog was dropped after five idle minutes, and the home screen had no copy at all. Both now open on what the phone holds, so a cold start is only felt where nothing is cached yet |
| A smaller Lambda jar: it is 54 MB, mostly Netty, Reactor, WebFlux and native QUIC libraries for every OS, none of them used on Lambda | Deploys or cold starts become slow. Trim with the integration suite against AWS as the safety net |
| Slugs for non-Latin alphabets: `ß` and `Ø` are dropped, Cyrillic produces an empty slug and the item is rejected | A user needs names in another alphabet. Needs transliteration (ICU) |
