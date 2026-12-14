# Roadmap

*Where the project stands and what comes next, updated at the end of every step. The why behind each item lives in [decisions](decisions.md); what is postponed with a trigger lives in its [still open](decisions.md#still-open) table.*

## Now

**Branch `docs/pitr-rehearsal`**, docs only, no tag: the point-in-time restore rehearsed on 2026-12-13 against production and written down as "Restoring the table" in [deployment](deployment.md#restoring-the-table). A recovery copies the items back into `EtiyaProd-Workouts` rather than pointing the Lambdas at the copy (see [decisions](decisions.md#security-rules-checked-on-every-synth)).

- [x] The rehearsal: restored at 18:00Z to `EtiyaProd-Workouts-Rehearsal` in about 4 minutes; 156 of 158 items, missing exactly that day's workout and the exercise added during it; the copy without PITR, deletion protection or tags; deleted
- [x] The same day, an exercise added at the gym checked in the table: `Diverging Lat Pulldown`, its slug as id and `SK`, in the user's partition. The workout holds it with `exerciseCatalogItemId` null, the path taken when registering it could not reach the API, matched by its name's slug as designed
- [x] The copy-back loop tested offline against a fake `aws` that throttles once, with no credentials: batches of 25, only the unprocessed item resent, done on `{}`. It also caught a loop on the literal `batch-*.json` when there are no items, fixed with `nullglob`. Never run for real
- [ ] Merge

**Next action:** merge #64, then `web-v1.6.1` (Next, item 1).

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
| `web-v1.6.0` | 2026-12-13 | A landing that teaches the app: a carousel of the real screens with demo data, install steps, and a link preview |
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
