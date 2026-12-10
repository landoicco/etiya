# Roadmap

*Where the project stands and what comes next, updated at the end of every step. The why behind each item lives in [decisions](decisions.md); what is postponed with a trigger lives in its [still open](decisions.md#still-open) table.*

## Now

**Branch `chore/portable_repo`** — no tag, docs and tooling only.

- [x] The Nix shells no longer ship Claude Code; it is installed globally
- [x] The project's state moves into the repo: this file, [AGENTS.md](../AGENTS.md) (`CLAUDE.md` imports it), the README pointing here
- [ ] Push, open the PR, merge

**Next action:** merge, then start the bug fix below.

## Next

In this order, one release at a time, each used for a few days before the next.

1. **An exercise created during a workout does not show in later sessions** → `web-v1.5.1`.
   The picker lets you create it and log sets on it, but in a later workout the search does not find it. The maintainer had signal, so the offline path (`ExercisePicker.tsx`, a failed POST leaves `exerciseCatalogItemId: null` and is never retried) is doubtful. First diagnose, read-only: list the pool's users ([looking at production](deployment.md#looking-at-production)) and query each user's own exercises, `PK = USER#<SUB>` and `begins_with(SK, EXERCISE#)`. Present in the partition means a read-side bug; absent means a write-side one. DynamoDB cannot hold two exercises with the same slug: a second create answers 409, which the app treats as "already exists".
2. **A landing that teaches the app** → `web-v1.6.0`.
   Shown before signing in, as a carousel that works as a how-to: what Etiya is and how it is used, with Sign in always in reach. About moves there, and a shared link previews the same pictures. Open: audience (invited friends, visitors from LinkedIn, both), whether it is also reachable signed in as "How to use", real screenshots or drawings and how they look in dark mode, an "install to home screen" step. Also in this release: "+ Add exercise" is nearly invisible in dark mode (tinted background, accent dashed border and text).
3. **The first set of an added exercise starts from last session's heaviest set**, its weight and reps.
   "Last session" is the latest workout that had that exercise. The last month on the phone already holds it (`history/lastMonth.ts`, `history/exerciseStats.ts`), seeded through `nextSet` in `workout/workout.ts`; no API change.
4. **Java packages under `dev.licaza`** → `api-v1.0.1`, with the domain in the project's metadata and the held Maven dependabot update. The old `cloudfront.net` address is retired with it (ask first whether any invited user still runs the app installed from it), and the invitation email gains the banner.
5. **A workout clock that pauses when it is forgotten**: after 10 minutes without a set it stops, and asks whether to resume or finish.
6. **Correcting a logged set**, so a typo does not skew an exercise's average. To be evaluated: workouts are deliberately not editable today.

## Loose ends

Outside the releases, each needing the maintainer:

- **Rehearse a point-in-time restore** of production's table; planned for the week of 2026-12-07. The procedure is in [still open](decisions.md#still-open).
- **Audit the repo for consistency**: docs, comments and conventions, not urgent.

## On the radar

Not scheduled. Together they make the project openly AWS-native; the first to land gets its entry in [decisions](decisions.md).

- **Plain Java Lambdas instead of Spring Cloud Function**, after the packages release. Spring's portability was already given up (DynamoDB, Cognito, the CDK), and what it still provides — dependency injection, validation, the local profile — fits in plain Java: a hand-written composition root, Hibernate Validator on its own, a native `RequestHandler`, the local bridge on the JDK's `HttpServer`. The contract does not change, with the Bruno suite as the net. Measure the jar and the init or restore duration before and after.
- **A monthly one-page PDF report**: days trained, progress, the exercises that went up. EventBridge Scheduler on the 1st, a plain Java Lambda, a private S3 bucket. Proposed as the pilot for plain Java, since it is deterministic. Open: delivery (a list in the app with a presigned URL, or email through SES), what "went up" means, and porting the stats that live in TypeScript today with shared test cases.
- **A progress review on Amazon Bedrock**, with routine suggestions. Its own plain Java Lambda calling the Converse API through the AWS SDK, not Spring AI; a small on-demand model, asked for by the user, limited per user and stored, with output tokens capped. Its prompt and what counts as advice come from the maintainer, and users are told their data goes through Bedrock. It could add a paragraph to the monthly report.

## Shipped

Newest first. Each release's notes are on GitHub.

| Tag | Date | Summary |
|---|---|---|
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
