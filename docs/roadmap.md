# Roadmap

*Where the project stands and what comes next, updated at the end of every step. The why behind each item lives in [decisions](decisions.md); what is postponed with a trigger lives in its [still open](decisions.md#still-open) table.*

## Now

**Branch `fix/dark_mode_polish`** → `web-v1.6.1`, a patch: two details found while building the landing.

- [x] The roadmap from the brainstorm of 2026-12-13 (Next, the radar, still open)
- [x] "+ Add exercise" readable in both modes, not only dark (it was faint in light too): `tint` background, dashed border and text in `accent-ink`, as the accent buttons; text at 5.1:1 in light and 8.7:1 in dark
- [x] The gym picker's "Last time" row: its ring sits outside the border, and the scrolling list clipped its top; the list gains `pt-1`
- [x] The maintainer's look, light and dark, the landing's workout steps included (they show the same button)
- [x] Version 1.6.1
- [ ] Merge, `npm run deploy`, use it for a few days, tag `web-v1.6.1`

**Next action:** open the PR and merge, then `npm run deploy`.

## Next

In this order, one release at a time, each used for a few days before the next. Ordered with the maintainer on 2026-12-13: the small web releases first, none needing the API, then the packages, then the monthly report.

1. **The first set starts from last session, in pounds by default** → `web-v1.7.0`. An added exercise's first set is preloaded with last session's heaviest set, its weight and reps; "last session" is the latest workout that had that exercise, within the last month on the phone (`history/lastMonth.ts`, `history/exerciseStats.ts`), seeded through `nextSet` in `workout/workout.ts`. An exercise not done in that month starts from the default, which becomes **lb**: most machines and dumbbells in the maintainer's gyms are in pounds (`FIRST_SET`, and `lastWeightedUnit`'s fallback). No API change.
2. **The picker shows what was not done lately** → `web-v1.8.0`, for variety in free training. Two quiet headers split the list, "Not done lately" on top and "Done this week" below, muted; nothing is added to each row. Browsing a category orders each group least recent first; a search keeps its own order (`searchCatalog`) inside the same two groups. From the last month on the phone, offline. Open: the window, 7 days or shorter, the maintainer's call.
3. **"Look further back" in an exercise's stats** → `web-v1.9.0`. For an exercise not done in the last 30 days, a tap pages `GET /me/workouts` back until a workout holds it (matched with `identityOf`), and the sheet shows the same as today: each session's heaviest set. Reference only: it never feeds the preloaded first set, since after a month the numbers are not assumed to hold. Needs signal, so never automatic. No API change.
4. **A workout clock that stops when it is forgotten** → `web-v1.10.0`. After 5 minutes without a set the clock stops and asks: Resume, or Finish, which ends the workout at its last set instead of when the phone was picked up. Logging a set while it is stopped resumes by itself, so a long rest costs nothing. The phone keeps the last set's time; the clock is computed from timestamps, so it is right after the app was closed. No API change. A manual pause was turned down for now (see [still open](decisions.md#still-open)).
5. **Java packages under `dev.licaza`** → `api-v1.0.1`, with the domain in the project's metadata and the held Maven dependabot update. The old `cloudfront.net` address is retired with it (ask first whether any invited user still runs the app installed from it), and the invitation email gains the banner.
6. **Settings, with the theme** → `web-v1.11.0`: system, light or dark, kept on the phone. Small, and it is where the monthly email's switch will live. Later, if asked for, the default unit.
7. **The monthly report** → `api-v1.1.0` and `web-v1.12.0`. On the 1st, an email with congratulations and a short summary, and a PDF attached with the detailed metrics. Both come from **one JSON summary per user and month**, stored under `USER#<sub>` as `REPORT#YYYY-MM` with a `schemaVersion`, which is also what Bedrock reads later instead of the raw workouts. On by default, switched off in Settings, which brings a settings item and `GET`/`PUT /me/settings`. EventBridge Scheduler and a plain Java Lambda, the pilot for plain Java. Steps before the release, each with the maintainer:
   1. The metrics: candidates researched (frequency per muscle group, weekly volume, records, estimated 1RM, consistency) and picked by the maintainer, including what "progressed" means.
   2. The JSON's shape.
   3. The PDF as a local HTML mockup, with the logo, rendered by OpenHTMLtoPDF in the Lambda.
   4. SES: the domain's identity (DKIM through Route 53) and leaving the sandbox, run by the maintainer; AWS takes a day or so to answer.
   5. The stats ported from TypeScript to Java, with shared test cases.
8. **Correcting a logged set**, so a typo does not skew an exercise's average. To be evaluated: workouts are deliberately not editable today.

## Loose ends

Outside the releases, each needing the maintainer:

- **"Try again" in the home's queue notice**, maybe not centred on its two lines. The maintainer has only seen it for seconds before the phone reconnects, and will watch for it; ask again once `web-v1.6.1` ships. If it is off, a patch.
- **Review the whole repo**, by area (`core/`, `infra/`, `web/` by feature, `scripts/`, docs) with `/code-review`, never run on it so far: findings listed first, the maintainer picks, fixes in batches of up to 10 files. Docs, comments and conventions consistency in the same pass.

## On the radar

Not scheduled, roughly in order. The first to land gets its entry in [decisions](decisions.md).

- **Plain Java Lambdas instead of Spring Cloud Function**, after the monthly report has proved plain Java. Spring's portability was already given up (DynamoDB, Cognito, the CDK), and what it still provides — dependency injection, validation, the local profile — fits in plain Java: a hand-written composition root, Hibernate Validator on its own, a native `RequestHandler`, the local bridge on the JDK's `HttpServer`. The contract does not change, with the Bruno suite as the net. Measure the jar and the init or restore duration before and after. A baseline from the access logs of 2026-12-01: a request after a few idle minutes takes 3.1–3.6 s (SnapStart restoring), one right after another 30–340 ms, and the app goes idle between sets. SnapStart is dropped only if plain Java's own cold start measures faster than that restore.
- **Training modes: routines, then Bedrock.** Free training stays what it is, a workout started blank. Planned training starts from a routine: first ones the user writes (a new item under `USER#<sub>`, an additive API, and a workout started from one), then ones **Amazon Bedrock** suggests from the monthly summaries, in the same shape, so there is one way to follow a plan. For example, a month heavy on pull and light on legs gets a more balanced routine. Its own plain Java Lambda calling the Converse API through the AWS SDK, not Spring AI; a small on-demand model, asked for by the user, limited per user and stored, with output tokens capped, so it costs cents. Its prompt and what counts as advice come from the maintainer, and users are told their data goes through Bedrock.
- **Milestones**: 100, 500, 1000 workouts, congratulated in the monthly email and on the finish sheet of the workout that crosses one. The phone only holds the last month, so the total comes from the API. Perks, such as more Bedrock requests, were set aside: tied to a count, they invite logging empty workouts.
- **An exercise's whole sessions**: every set of one exercise across workouts, a richer view than its stats sheet.
- **Cardio**, logged with its own data rather than reps: time, the machine, incline, speed, and what else the maintainer lists first. See [still open](decisions.md#still-open).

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
