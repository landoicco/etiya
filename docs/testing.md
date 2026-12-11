# Testing

*For running the suite against either environment, and knowing what it covers.*

Two layers:

* **Unit tests** for the logic with the most edge cases, on both sides. Plain JUnit for the API, no Spring context and no database; **Vitest** for the web app. Both run in milliseconds.
* **An integration suite** of plain-text requests written for **Bruno**, run against the local stack or the deployed API. No graphical client is needed; the Nix shell bundles the CLI (`bru`).

## API unit tests

```bash
cd core && mvn test
```

| Test | What it pins down |
|---|---|
| `SlugsTest` | Accents, apostrophes and symbols, and that a partial search is a prefix of the full ID |
| `WorkoutServiceTest` | Time normalization to UTC, the 12 hour and future limits, ULIDs sorting by start time, client IDs keeping their random part and landing on the same ID when retried, the owner coming from the token, page size limits |
| `ExerciseServiceTest` | An exercise a user adds is stored under them, a name the shared catalog has is refused, a list holds the shared catalog plus the caller's own with the shared one winning on the same ID, and someone else's exercise reads as missing |
| `TableSchemaFactoryTest` | `PK`/`SK` for each item type, a user's exercise under their partition, enums stored by name, and no key at all when a part is missing |
| `ApiRequestTest` | A route limited to a group answers `401` to nobody and `403` to somebody outside it |
| `ApiGatewayAdapterTest` | The groups read from `cognito:groups`, which the HTTP API passes as one string like `[admins]` |
| `WorkoutCursorsTest` | Cursors are URL-safe, and anything the API did not issue is rejected |
| `RequestBodyReaderTest` | A value outside a fixed list names the field and the accepted values, however deeply nested |

`SlugsTest` also records a known limitation: letters outside the Latin alphabet are dropped, so `Жим лёжа` produces an empty slug. See [still open](decisions.md#still-open).

## Web app unit tests

```bash
cd web && npm test          # once
cd web && npm run test:watch # re-runs on save
```

The screens are not tested; what is, is the logic underneath them, which is written as pure functions, in `web/src/workout/workout.ts` and beside each feature, so it needs neither a browser nor a rendered component.

| Test | What it pins down |
|---|---|
| `workout.test.ts` | The id stamped from the start time so a retried send lands on the same workout, picking an exercise twice returning to it instead of duplicating it (a superset), one added by name merging with the same one added with its catalog id, sets logged and undone on the current exercise only, an exercise removed only once it has no sets and the logger moving to its neighbour, the weight cleared on a set logged without one, what the next set suggests (the previous one, the unit already in use, never a set without weight), the steppers and the keypad sharing one set of limits, and the elapsed clock |
| `workouts.test.ts` | How a saved workout reads: minutes rounded, hours split out past the hour, and the summary line naming the gym, the length and the exercises, singular included, and how long ago it was: calendar days on the phone's clock, so last night is "Yesterday" this morning. Also the history's months: consecutive workouts grouped in the order given, the year named only for another year's month, and the day and weekday of the date tile |
| `router.test.ts` | That every route survives a round trip through its path, that a new exercise's typed name rides in the history entry and a reload without it still opens the screen, and that an unknown path goes home rather than nowhere. Also that closing goes back only to an entry this page load pushed, never to one a reload left behind, and lands a workout's sheets on the workout otherwise |
| `greeting.test.ts` | The greeting's hours, morning from 5, afternoon from noon, evening from 7 PM, and the avatar's initial: the name's, the email's without one, nothing without either |
| `sendQueue.test.ts` | What the send queue does with each answer: an empty queue when everything goes through, stopping at the first workout it cannot reach the API with so the order survives, another go after a `401` or a `429`, and a `4xx` marked as refused for good without holding up the ones behind it. The same for exercises queued without signal: a `409` counts as registered, and one refused for good is dropped |
| `slugs.test.ts` | That the app builds slugs exactly as the API does, using the cases from `SlugsTest` including `Straße` and Cyrillic |
| `catalog.test.ts` | The catalog search: matching anywhere in the name, names starting with what was typed coming first, accents and spacing ignored, the category filter, and recognizing an exercise the catalog already holds |
| `lastMonth.test.ts` | Which workouts the phone keeps: the last 30 days, asking for another page only while the last one ended inside them, the latest workout alone after a longer break, and queued workouts merged in newest first, once each, leaving out the ones the API refused |
| `exerciseStats.test.ts` | An exercise's last 30 days: the average and the max of each session's heaviest set, from a single session up, kilograms and pounds converted to one decimal, reps for a set without weight and never mixed with weighted ones, an exercise typed offline matching its catalog entry, and the unit it was last logged in |
| `artIndex.test.ts` | Reading the pictures' index: each exercise id with its description, and no pictures at all from the page CloudFront answers for a missing file or from JSON of another shape |
| `dayCategory.test.ts` | A day's split: push, pull or legs by most sets, core and cardio only when alone, ties naming both, exercises missing from the catalog left out |
| `demo.test.ts` | The landing's demo data: a month of push days that the app's own stats read as "Push", 58 minutes and 18 sets two days ago, and a bench press averaging 63.5 kg with a max of 70; only catalog exercises, times in the API's shape, today's workout on its second exercise, one queued workout for the no-signal step, and a query client that is seeded and never fetches, with an API that refuses every call |
| `install.test.ts` | Which phone the install step opens on: an iPhone whatever its browser, an iPad by its touch screen since it asks for desktop pages, Android, and anything else taken for a computer |
| `passwordRules.test.ts` | The checklist under a new password: each of Cognito's five rules named when it is missing, and only the letters and symbols Cognito counts ticking a rule, so `Ñ` is not an uppercase letter and `¡` is not a symbol |

Two more commands run over the whole app:

```bash
cd web && npm run lint      # oxlint
cd web && npm run typecheck # tsc --noEmit, also part of npm run build
```

`oxlint` needs no configuration beyond [`.oxlintrc.json`](../web/.oxlintrc.json) and no TypeScript plugin, which is why it is here instead of ESLint: `typescript-eslint` still asks for TypeScript below 6.1, and this app is on 7.

Storage is not unit tested. `web/src/workout/activeWorkout.ts` and the stored copies of the catalog, the gyms and the last month only read and write one IndexedDB key each through `idb-keyval`, and they swallow every error on purpose: a browser with storage blocked costs the workout in progress or a cached copy, not the app. What `lastMonth.ts` does with the API is tested, through a stub.

## Against the local stack

With `docker compose up` running:
```bash
cd bruno-tests && bru run --env Local
```

> **Run the suite against a fresh database.** Gyms and exercises cannot be created twice (the API answers `409 Conflict`), so a second run over the same data fails on the registration tests. DynamoDB Local is in memory, so restarting the stack wipes it:
> ```bash
> docker compose down -v && docker compose up --build
> ```

## The suite never runs against production

It runs locally and against `EtiyaDev`, and that is the whole of it. Production receives **the same jar and the same constructs** that dev has already validated, so running the suite there would re-prove logic that did not change, while writing fake workouts into a table meant for real ones and leaving test accounts in the pool that can sign in forever.

What dev genuinely cannot prove is the **wiring**: that production's authorizer is bound to production's user pool, that `TABLE_NAME` points at production's table, and that CORS allows the CloudFront origin — the last one being a branch dev never executes at all, since a disposable environment has no `Web` construct and passes `null` as the origin.

All three are checked by opening the app on a phone and signing in. That exercises the pool, the authorizer, CORS and the table in one go, with a workout that is real instead of fixture data. A `curl` with no `Authorization` header confirms the `401`.

Isolation between users gets the same treatment: it is confirmed the first time a second **real** person signs in, rather than with a pair of dummy accounts created to prove it. Two people who cannot see each other's workouts is the same evidence, and it leaves nothing behind.

## Against AWS

The same tests run against the deployed API with the `Dev` environment. Every request needs a Cognito token, which the collection sends as `Authorization: Bearer {{authToken}}`.

The logins of the two dev users live in `.env.EtiyaDev` at the repository root, which git ignores. **One file per stack, named after it**, so two environments' credentials cannot be confused for each other. That is a shortcut accepted for throwaway dev users only, and never for a real account:
```bash
ETIYA_USERNAME=you@example.com
ETIYA_PASSWORD='<PASSWORD>'
ETIYA2_USERNAME=you+second@example.com
ETIYA2_PASSWORD='<PASSWORD>'
```

The second user exists only to prove that one user cannot reach another's workouts or exercises, and that it cannot write to the shared catalog. It never registers anything, so it stays empty run after run, and it is **never added to the `admins` group**. The first user is, since seeding dev needs it (see [deployment](deployment.md)).

Both tokens are requested on the spot and passed on the command line, so neither is ever written to a file:
```bash
source .env.EtiyaDev
token_for() {
  aws cognito-idp initiate-auth --auth-flow USER_PASSWORD_AUTH \
    --client-id <CLIENT_ID> \
    --auth-parameters USERNAME="$1",PASSWORD="$2" \
    --query 'AuthenticationResult.AccessToken' --output text
}
TOKEN=$(token_for "$ETIYA_USERNAME" "$ETIYA_PASSWORD")
OTHER_TOKEN=$(token_for "$ETIYA2_USERNAME" "$ETIYA2_PASSWORD")

cd bruno-tests && bru run --env Dev \
  --env-var authToken="$TOKEN" --env-var otherAuthToken="$OTHER_TOKEN" \
  --exclude-tags local-only
```

Tokens last one hour; when one expires, request another. If the password is lost, set a new one with `aws cognito-idp admin-set-user-password ... --permanent`; it needs uppercase, lowercase, a digit and a symbol.

The `Dev` environment is **not versioned**, since the API URL and the user belong to whoever deployed the stack. Create yours from the example and fill in the values `cdk deploy` printed:
```bash
cp bruno-tests/environments/Dev.example.bru bruno-tests/environments/Dev.bru
```
Note that `userId` there is the Cognito `sub`, not `user-default` as in the local environment.

To repeat the full suite against AWS, delete the items from the previous run first, or the registration tests get `409`. The suite registers one gym, which is shared, and three exercises, which are the dev user's own and so live under their `sub`:
```bash
SUB=<the userId in Dev.bru>
for key in GYM,GYM#golds-gym-sunset-st-los-angeles \
           USER#$SUB,EXERCISE#barbell-pin-press \
           USER#$SUB,EXERCISE#overhead-barbell-press \
           USER#$SUB,EXERCISE#farmers-walk-basico; do
  aws dynamodb delete-item --table-name <TABLE_NAME> \
    --key "{\"PK\":{\"S\":\"${key%%,*}\"},\"SK\":{\"S\":\"${key#*,}\"}}"
done
```

**The exercise fixtures must never be in the seed.** Dev is usually seeded, and a name the shared catalog already has is refused, so the registration tests would get `409` on every run. That is why the suite registers `Barbell Pin Press` and not a bench press.

The workouts the suite registers stay in the dev user's history, since the API cannot delete them yet.

## The `local-only` tag

Four tests are tagged `local-only` and excluded when running against AWS:

* **The two that expect `401` without a user.** On AWS, API Gateway rejects those before any code runs, and the collection always sends a token.
* **An admin writing to the shared catalog, and another user then seeing it.** On AWS that would leave a fixture in a catalog every user sees. There, the seed script proves the same route: it runs as an admin, and a `403` on every exercise would mean the group never reached the API.

## Two users, two identities

The tests that prove one user cannot reach another's workouts or exercises, or write to the shared catalog, run **in both environments**, because a second identity can be expressed in a way each understands. They send an `X-User-Id` header *and* their own `Authorization`, overriding the collection's:

* **Locally** the bridge fakes the Cognito `sub` from `X-User-Id`, and the groups from `X-User-Groups`, and never looks at the token, so the empty `otherAuthToken` is ignored.
* **On AWS** the token is the identity and `X-User-Id` is inert, exactly as it already is for every other request in the suite.

This matters more than it looks. Until the second user existed, the only evidence that a user's workouts are private came from the local bridge, where identity is a header anyone could set. On AWS it comes from a Cognito token, which is the mechanism that actually protects the data, and that path had never been exercised.

## In CI

[GitHub Actions](../.github/workflows/ci.yml) runs on every pull request and push to `main`, with the tools from the flake's `ci` shell:

| Job | Checks |
|---|---|
| API tests | Starts the Docker Compose stack and runs the suite with `--env Local` |
| Build | Spotless formatting, the unit tests while building the `prod` Lambda jar, and `cdk synth` with its security checks |
| Web | oxlint, the Vitest suite, the type check and the production build of the PWA |

The workflow has **no AWS credentials** and a read-only token, so it never deploys and never runs against the `Dev` environment. That keeps the repo safe to have public: pull requests from forks run the exact same checks with nothing to steal.

Every job must pass to merge into `main`, including on the pull requests **Dependabot** opens: once a week it proposes dependency updates for Maven, npm, GitHub Actions and the Docker images (see [its configuration](../.github/dependabot.yml)). `flake.lock` is not covered, so the toolchain is updated by hand with `nix flake update`, which the CI then tests in the same pull request. **CodeQL** scans the Java code on every pull request as well.

## What the integration suite covers

Registration and retrieval for the three domains, prefix search, filtering by muscle group, slug normalization, pagination with cursors, and the error paths: validation, malformed JSON, unknown IDs, duplicates (`409`), retried workouts (`200` with the stored one), sets without weight, values outside the fixed lists, unauthenticated requests, invalid `limit`, forged cursors, one user being unable to list or open another's workouts or exercises, and the shared catalog refusing a write from outside the `admins` group.

That is 45 requests locally and 41 against AWS, the difference being the four `local-only` tests.
