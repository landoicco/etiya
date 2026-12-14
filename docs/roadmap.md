# Roadmap

*Where the project stands and what comes next, updated at the end of every step. The why behind each item lives in [decisions](decisions.md); what is postponed with a trigger lives in its [still open](decisions.md#still-open) table.*

## Now

**Branch `docs/pitr-rehearsal`**, docs only, no tag: the point-in-time restore rehearsed on 2026-12-13 against production and written down as "Restoring the table" in [deployment](deployment.md#restoring-the-table). A recovery copies the items back into `EtiyaProd-Workouts` rather than pointing the Lambdas at the copy (see [decisions](decisions.md#security-rules-checked-on-every-synth)).

- [x] The rehearsal: restored at 18:00Z to `EtiyaProd-Workouts-Rehearsal` in about 4 minutes; 156 of 158 items, missing exactly that day's workout and the exercise added during it; the copy without PITR, deletion protection or tags; deleted
- [x] The same day, an exercise added at the gym checked in the table: `Diverging Lat Pulldown`, its slug as id and `SK`, in the user's partition. The workout holds it with `exerciseCatalogItemId` null, the path taken when registering it could not reach the API, matched by its name's slug as designed
- [x] The copy-back loop tested offline against a fake `aws` that throttles once, with no credentials: batches of 25, only the unprocessed item resent, done on `{}`. It also caught a loop on the literal `batch-*.json` when there are no items, fixed with `nullglob`. Never run for real
- [ ] Merge

**Next action:** open the PR and merge; tag `web-v1.6.0`, then `web-v1.6.1` (Next, item 1).

**`web-v1.6.0`, merged (#63) and deployed on 2026-12-10, used until 2026-12-13, waiting for its tag**: a landing that teaches the app.

A carousel that works as a how-to, with Sign in always in reach. Designed with the maintainer on 2026-12-10 over a local HTML mockup, which is not in the repo:

- **Who and when:** invited friends and visitors from LinkedIn. Only without a session: signed-in users were invited and know the app, so there is no "How to use".
- **Steps:** a verb title, one line, and the app's screen inside a phone frame with the control in question highlighted. Welcome (home, with History in view beside Start workout), pick the gym, add exercises, log a set, an exercise's last 30 days, no signal, install, "Let's start". The final copy is the maintainer's to confirm.
- **Phone and PC:** on a phone the frame keeps a legible size (~90% of the width) and is cropped around the highlight, its cut edges fading; scaling the whole phone left its text at ~8px. Dots and Sign in share the bottom row, with room between the logo and each step's eyebrow. On PC, text left, the whole phone right, arrows and keys.
- **Screens:** the real components (`SetLogger`, `ExerciseList`…) with demo data, so they follow the theme and never go stale. Whole screens through an in-memory `demoApi` with their own `QueryClient`, never the network nor the phone's storage; the frame is inert. Invented gyms, real catalog exercises. The exercises step shows four real drawings (Barbell Bench Press, Incline Dumbbell Bench Press, Seated Dumbbell Shoulder Press, Machine Chest Press) through `artUrl()` and `ArtThumbnail`: the art is already served without a session, so nothing is copied.
- **Install:** hidden when running installed. An iPhone | Android switch centred above the phone, preselected by detection, with numbered steps for each: Share → Add to Home Screen (Safari or Chrome), menu ⋮ → Install app. On PC, "Made for your phone". A one-tap install button (`beforeinstallprompt`) was turned down.
- **"Let's start":** a card with the steps ticked off, Sign in, and About as a link; the fixed Sign in steps aside there. Sign in opens the current `LoginScreen` with a way back; About opens the current About, which also stays behind the avatar.
- **Link preview:** `og:title`, `og:description` and `og:image` in `index.html`. Planned as a capture of the first step; what shipped is a designed card (see the checklist).

Built in batches of up to 10 files:

- [x] The skeleton (`web/src/landing/`): the Welcome and "Let's start" steps, shown when signed out. The demo screens read a `QueryClient` seeded in `demo.ts` with every query disabled, because the real hooks save what they fetch on the phone under the app's own keys; `demoApi` refuses every call. Sign in is kept in state, as before; About uses its route
- [x] The maintainer's look at the skeleton on phone and PC, light and dark
- [x] The workout steps: pick the gym, add exercises, log a set, the last 30 days. Inside the frame the app's fixed sheets fill the screen (a transform makes it their containing block) and `index.css` fits `dvh` and the safe areas to it. Each step finds its highlight by text, again whenever the screen changes, and the frame draws the ring over the screen with the element's radius (or its first child's), so no scrolling list cuts it and it is always rounded. The demo brings its own "Last time" gym (`GymPicker`'s `loadLast`), keeps the screen off (`WorkoutScreen`'s `keepAwake`), and seeds the art index, so all six demo exercises show their picture
- [x] The maintainer's look at the workout steps
- [x] No signal and install. No signal is the real home with a demo queue holding one workout, under a "No signal" status bar. Install is its own slide (`InstallSlide`), hidden when running installed: the iPhone | Android switch picks the steps and a neutral browser menu, preselected by `platformOf` (an iPad by its touch screen); on PC, "Made for your phone" with the address to open
- [x] The maintainer's look at no signal and install. On PC the phone's shadow was squared off: the frame now clips only on a phone, and leaves room for the shadow
- [x] The link preview: `og:*` and `twitter:card` in `index.html`, and `web/public/og-image.png` (1200×630), a design picked by the maintainer from local mockups rather than a capture: "Know what to beat next time." beside the last-workout card and a bench press's set chips. Drawn as SVG and rendered with `sharp` and Inter from nixpkgs, both used once and not added to the project; the source stays with the mockups, outside the repo
- [x] Check the preview once deployed, with LinkedIn's Post Inspector, which also refreshes its cache (2026-12-13, it looks right)
- [x] Docs and version 1.6.0: decisions (the landing, its demo data and why it skips the real hooks, the frame, installing taught rather than prompted, the link preview), testing (`demo.test.ts`, `install.test.ts`), the README's status
- [x] `/code-review high`, fixed: the fixed Sign in never hid on "Let's start" (a missing space), a resize sent the carousel back to the step it opened on, the dots flickered through the steps a smooth scroll passed, the link preview's domain moved out of the repo (`%SITE_URL%`, set by `deploy.sh` from `WebUrl`). Kept by the maintainer: a user whose session ended sees the landing, where new features can be shown. Not taken for now: loading the landing lazily, the demo's art index assuming every picture, the logo drawn by hand beside `BrandMark`
- [x] The maintainer's test of the fixes: one Sign in on "Let's start", a resize keeping the step, the dots going straight to a far step
- [x] Merge and `npm run deploy`. In production the `og:` tags carry absolute URLs (`SITE_URL` reached the build) and `og-image.png` answers `200` as `image/png`
- [x] Use it for a few days: the carousel on an iPhone, an Android and a PC, light and dark (2026-12-10 to 2026-12-13, it holds up; small adjustments may follow as patches)
- [ ] Tag `web-v1.6.0` · *A landing that teaches the app*

**Next action:** tag `web-v1.6.0`. After it, `web-v1.6.1` (Next, item 1).

## Next

In this order, one release at a time, each used for a few days before the next.

1. **"+ Add exercise" readable in dark mode** → `web-v1.6.1`: tinted background, accent dashed border and text. Split from the landing to keep that PR to the landing. With it, if the maintainer finds it off in the app, "Try again" in the home's queue notice centred on its two lines. Also with it, soon: in the app's gym picker the top of the "Last time" row's border is cut, as it sits flush with the top of its scrolling list (found on 2026-12-10).
2. **The first set of an added exercise starts from last session's heaviest set**, its weight and reps.
   "Last session" is the latest workout that had that exercise. The last month on the phone already holds it (`history/lastMonth.ts`, `history/exerciseStats.ts`), seeded through `nextSet` in `workout/workout.ts`; no API change.
3. **Java packages under `dev.licaza`** → `api-v1.0.1`, with the domain in the project's metadata and the held Maven dependabot update. The old `cloudfront.net` address is retired with it (ask first whether any invited user still runs the app installed from it), and the invitation email gains the banner.
4. **A workout clock that pauses when it is forgotten**: after 10 minutes without a set it stops, and asks whether to resume or finish.
5. **Correcting a logged set**, so a typo does not skew an exercise's average. To be evaluated: workouts are deliberately not editable today.

## Loose ends

Outside the releases, each needing the maintainer:

- **Review the whole repo**, by area (`core/`, `infra/`, `web/` by feature, `scripts/`, docs) with `/code-review`, never run on it so far: findings listed first, the maintainer picks, fixes in batches of up to 10 files. Docs, comments and conventions consistency in the same pass.

## On the radar

Not scheduled. Together they make the project openly AWS-native; the first to land gets its entry in [decisions](decisions.md).

- **Plain Java Lambdas instead of Spring Cloud Function**, after the packages release. Spring's portability was already given up (DynamoDB, Cognito, the CDK), and what it still provides — dependency injection, validation, the local profile — fits in plain Java: a hand-written composition root, Hibernate Validator on its own, a native `RequestHandler`, the local bridge on the JDK's `HttpServer`. The contract does not change, with the Bruno suite as the net. Measure the jar and the init or restore duration before and after. A baseline from the access logs of 2026-12-01: a request after a few idle minutes takes 3.1–3.6 s (SnapStart restoring), one right after another 30–340 ms, and the app goes idle between sets.
- **A monthly one-page PDF report**: days trained, progress, the exercises that went up. EventBridge Scheduler on the 1st, a plain Java Lambda, a private S3 bucket. Proposed as the pilot for plain Java, since it is deterministic. Open: delivery (a list in the app with a presigned URL, or email through SES), what "went up" means, and porting the stats that live in TypeScript today with shared test cases.
- **A progress review on Amazon Bedrock**, with routine suggestions. Its own plain Java Lambda calling the Converse API through the AWS SDK, not Spring AI; a small on-demand model, asked for by the user, limited per user and stored, with output tokens capped. Its prompt and what counts as advice come from the maintainer, and users are told their data goes through Bedrock. It could add a paragraph to the monthly report.

## Shipped

Newest first. Each release's notes are on GitHub.

| Tag | Date | Summary |
|---|---|---|
| — | 2026-12-13 | A point-in-time restore of production's table rehearsed, and how to recover documented (docs, no tag) |
| `web-v1.5.1` | 2026-12-10 | An exercise added during a workout is queued instead of lost when the API cannot be reached |
| `web-v1.5.0` | 2026-11-06 | "Add exercise" stays above the set logger; an exercise without sets can be removed. First release served on etiya.licaza.dev |
| — | 2026-11-06 | The domain etiya.licaza.dev (infra and docs, no tag) |
| `web-v1.4.0` | 2026-10-24 | New look: light and dark mode, own font, greeting by first name, new icon |
| `web-v1.3.0` | 2026-10-15 | A picture and a description for every exercise in the picker |
| `web-v1.2.0` | 2026-10-04 | Home as a menu, each exercise's last 30 days, About |
| `web-v1.1.0` | 2026-10-03 | Invited users choose their own password, and can reset it |
| `api-v1.0.0`, `web-v1.0.0` | 2026-09-22 | First stable release: exercises a user adds are private to them |
| `web-v0.2.0` | 2026-09-22 | Last tweaks before production |
| `api-v0.3.0`, `web-v0.1.0` | 2026-09-19 | The MVP: a workout logged end to end, offline included |
| `api-v0.2.0` | 2026-09-18 | Unit tests |
| `api-v0.1.0` | 2026-09-17 | First deploy with the CDK |
