# AGENTS.md

Etiya is a gym workout log: a Java API on AWS Lambda and a PWA. Start with [README.md](README.md); the why behind each choice is in [docs/decisions.md](docs/decisions.md), and where the project stands is in [docs/roadmap.md](docs/roadmap.md).

## Where we are

- **At the start of a session, read "Now" in [docs/roadmap.md](docs/roadmap.md)**: the branch in flight, what is done, what is next.
- **At the end of every step, update it**, so the next session, on any machine, resumes from the repo.

## Layout

```
core/         the API (Spring Cloud Function, DynamoDB), Java 21
web/          the PWA (Vite, React, TypeScript, Tailwind), grouped by feature
infra/        AWS CDK in Java, one stack: EtiyaProd
bruno-tests/  API integration tests
scripts/      the seed exercise catalog
docs/         guides, decisions and the roadmap
flake.nix     the toolchain; `nix develop .#dev` for code, `.#infra` for the CDK
```

## Checks

```bash
cd web && npm run lint && npm test && npm run build
cd core && mvn test && mvn spotless:apply
cd infra && mvn test && cdk synth >/dev/null     # needs no credentials
docker compose up --build -d && (cd bruno-tests && bru run --env Local)
docker compose down                              # always, once done
```

CI runs the same: [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Working on this repo

- **One PR is one release**, deployed and used for a few days before the next starts. See Releases below.
- **Nothing touches the AWS account without the maintainer's explicit yes, per command.** `cdk diff` may be run with the account ID masked; `cdk deploy`, `npm run deploy` and `npm run deploy:art` are run by the maintainer.
- **Deploy scripts are tested offline**: a fake `aws` on `PATH` and no credentials, never a real run.
- **The web app cannot be checked in a browser from an agent's session**: it needs a real Cognito sign-in. The maintainer tests it and reports back.

## Conventions

- **Everything in the repo is in English**: code, identifiers, comments, docs, commit messages, PR descriptions and UI copy.
- **Comments are one or two lines.** The rationale goes in `docs/decisions.md` or the commit message.
- **Web imports:** a sibling is `./X`, anything else `@/folder/X`; never `../`. One component per file when it is imported elsewhere.
- **Exercise names** follow `[Modifier] [Equipment] [Movement]`, singular. An exercise's id is the slug of its name, so renaming one is a migration.
- **The API changes only additively.** Installed apps and queued workouts on phones still speak the old shape.
- **Extra information in the UI goes behind an icon or a sheet**, not on an always-visible line.
- **Gym-domain assumptions come from the maintainer**, not from guesses about how lifters train.
- **Releases:** tags `web-vX.Y.Z` and `api-vX.Y.Z`, one per PR that changes the web app or the API, titled `<tag> · <summary>`. A PR that only changes infra or docs gets none; the next release's notes mention it. Fixes ship as patches.
- **Cost:** the project stays in the AWS free tier; anything outside it must be a fraction of a cent or a few cents a month, and is listed in the Cost table of [docs/deployment.md](docs/deployment.md#cost). Ask before adding a service or resource that bills outside the free tier.
- **Exercise art is private**: it lives outside the repo (`ART_DIR`) and in S3, never in `web/public/`.
