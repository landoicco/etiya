# Deployment (AWS CDK)

*For deploying your own copy to an AWS account, and for understanding what it costs.*

`infra/` is an independent Maven project that defines the infrastructure with the **AWS CDK in Java**:

| Construct | Resources |
|---|---|
| `Database` | DynamoDB table `<stack>-Workouts`, provisioned 5 RCU / 5 WCU |
| `Auth` | Cognito user pool with self sign-up disabled, plus a public app client |
| `Functions` | Three Lambdas (one per domain) with SnapStart, each exposed through a `live` alias |
| `Api` | HTTP API with a Cognito JWT authorizer on every route, CORS, throttling and access logs |
| `Web` | Private S3 bucket and a CloudFront distribution that serves the web app from it, on its own domain when one is configured |

## Two environments

One stack per environment, and there are two of them:

| | `EtiyaProd` | `EtiyaDev` |
|---|---|---|
| Purpose | Holds real workouts, always up | Raised to try something, destroyed afterwards |
| Table and user pool | `RETAIN`, and the table also refuses `DeleteTable` | `DESTROY` |
| Point-in-time recovery | On | Off |
| `Web` (S3 + CloudFront) | Created | **Not created** |
| Outputs | All six | No `WebUrl` or `WebBucketName` |

Which one a stack is comes from `EtiyaStack.Kind`, passed to the constructs that care. The difference is about what survives a mistake: production is meant to outlive its own stack, while a dev environment that cannot be razed cheaply stops being raised at all.

Dev skips `Web` because it is developed against `npm run dev` on localhost, which the API already allows as a CORS origin. That alone is what makes dev quick to create and destroy: a CloudFront distribution takes about 15 minutes each way, and its bucket has to be emptied by hand first.

> ⚠️ **Always name the stack.** Both are defined in the app, so a bare `cdk deploy` or `cdk destroy` would act on both.

Every synth also runs [cdk-nag](decisions.md#security-rules-checked-on-every-synth) security checks, and fails if a finding is neither fixed nor acknowledged.

![Resources created by EtiyaProd](images/architecture.png)

That diagram is drawn by hand ([`architecture.svg`](images/architecture.svg)), so it is only right until `infra/` changes: redraw it in the same change. To check it against what the stack really holds, `cdk-dia` draws the construct tree, into a file that is not committed:
```bash
cd infra && cdk synth >/dev/null
npx cdk-dia --include EtiyaProd --target-path /tmp/etiya-architecture.png
```
`--include` matters now that there are two stacks: without it `cdk-dia` draws both in one image. `EtiyaProd` is the one worth showing, since dev is the same thing without `Web`.
It reads `cdk.out/tree.json` and needs Graphviz, which the `infra` shell provides. Pass an absolute path: `cdk-dia` mangles relative ones that start with `..`.

## Prerequisites

**AWS credentials.** Either sign in with the console session (temporary credentials, no long-lived keys):
```bash
aws login
aws sts get-caller-identity
```
…or configure an IAM user's access keys with `aws configure --profile etiya` and `export AWS_PROFILE=etiya`.

**Bootstrap**, once per account and region:
```bash
cd infra && cdk bootstrap
```

> On nixpkgs, `aws-cdk-cli` 2.1131.0 does not ship `bootstrap-template.yaml` where the CLI looks for it, so `cdk bootstrap` fails with `ENOENT`. Workaround: point it at the copy that is shipped:
> ```bash
> cdk bootstrap --template "$(dirname "$(readlink -f "$(which cdk)")")/../lib/api/bootstrap/bootstrap-template.yaml"
> ```
> This only affects `bootstrap`, not `synth` or `deploy`.

**A domain, optional.** The app is served on a name in a Route 53 hosted zone that already exists in the account, set in the `context` of [`infra/cdk.json`](../infra/cdk.json):
```json
"etiya:domainName": "etiya.licaza.dev",
"etiya:hostedZoneName": "licaza.dev",
"etiya:hostedZoneId": "Z0300615D56TUX8HMJGF"
```
A copy deployed to another account replaces the three with its own, or deletes them to be served on CloudFront's `*.cloudfront.net` address instead. All three or none: synth fails on a partial set. The zone id is `aws route53 list-hosted-zones-by-name --dns-name <zone>`, without the `/hostedzone/` prefix, and is given rather than looked up so that synth needs no credentials. The stack must be in `us-east-1`, the only region whose certificates CloudFront accepts.

## Deploying

The Lambda jar is built first, since the CDK packages it as an asset:
```bash
cd core && mvn -P prod clean package -DskipTests
cd ../infra && cdk deploy EtiyaProd
```

`cdk synth` needs no credentials and touches nothing in AWS, so it is a safe way to check both stacks before deploying.

The deploy prints everything needed to use the API:
```
WebUrl           = https://etiya.licaza.dev    (https://<distribution-id>.cloudfront.net without a domain)
WebBucketName    = etiyaprod-webbucketxxxxxxxx-xxxxxxxxxxxx
ApiUrl           = https://<api-id>.execute-api.us-east-1.amazonaws.com
UserPoolId       = us-east-1_xxxxxxxxx
UserPoolClientId = xxxxxxxxxxxxxxxxxxxxxxxxxx
TableName        = EtiyaProd-Workouts
```

`cdk deploy EtiyaDev` prints the same list without the first two, since dev serves no web app.

The first deploy takes a few minutes: it uploads the jar, publishes the SnapStart snapshots and creates the CloudFront distribution. With a domain it also waits for the certificate, which ACM issues once the validation record it adds to the zone resolves, and renews by itself as long as that record stays.

**What else names the maintainer.** A copy deployed elsewhere should make these its own:

* **The link preview's card**, [`web/public/og-image.png`](../web/public/og-image.png): 1200×630, with the maintainer's domain written on it. Replace it with one of the same name and size. Its URL, like `og:url`, follows the stack on its own: `deploy.sh` sets `SITE_URL` from `WebUrl`.
* **About**, in [`web/src/app/AboutScreen.tsx`](../web/src/app/AboutScreen.tsx): the links to the maintainer's GitHub and LinkedIn, and "Developed by". That is authorship rather than deployment, so whether to change it or keep the credit is the copy's call.

## Deploying the web app

`cdk deploy EtiyaProd` creates the bucket and the distribution, but leaves the bucket empty. The app is uploaded separately, and every UI change takes seconds without going through CloudFormation:
```bash
cd web && npm run deploy
```

[`web/scripts/deploy.sh`](../web/scripts/deploy.sh) reads the outputs of the stack, builds the app, writes `dist/config.json` with the API URL and the Cognito IDs, and syncs `dist/` to the bucket. The app is then at `WebUrl`.

**It only deploys `main`, as pushed.** It stops before building on any other branch, with uncommitted changes, when `main` differs from `origin/main`, or when `web/public/` holds a file git does not track (`config.json` aside). Vite copies `public/` whole into `dist/`, ignored files included, so a local file there would otherwise reach the bucket.

`STACK` selects the stack for this and for `npm run config`, and **defaults to `EtiyaProd`**, the only one with a bucket to upload to. To point a local `npm run dev` at the dev API instead, write its config explicitly:
```bash
cd web && STACK=EtiyaDev npm run config
```

* `config.json` is written after the build, so the same build works for any stack and none of those values is committed.
* Files under `assets/` have a content hash in their name and are cached for a year. Everything else, including `index.html`, the service worker and `config.json`, is never cached, so a deploy reaches the phones on their next launch and no CloudFront invalidation is needed.
* `assets/` is uploaded first, so a phone that fetches the new `index.html` mid-upload finds every file it points to. Old hashed files are not deleted, for phones still running the previous build.

### Moving to a new address

An installed app belongs to the address it was installed from, and so do its storage and its queue of unsent workouts: a new domain is a different app to the phone. The API allows the `cloudfront.net` origin as well as the domain, so the old app can still send what it holds. On each phone:

1. Open the old app online and check the home screen shows no workout waiting to be sent.
2. Remove it from the home screen.
3. Open the new address, add it to the home screen, and sign in again.

The old address keeps serving the app until it is retired: redirected to the domain and dropped from CORS, see [decisions](decisions.md#still-open).

### The exercise pictures

The pictures shown in the exercise picker are not in the repo: each deployment brings its own (see [decisions](decisions.md#the-frontend-is-a-pwa)). They are uploaded apart from the app, from a folder outside the repo:
```bash
cd web && ART_DIR=<folder> npm run deploy:art
```

* `<folder>/exercises/` holds one `<exercise id>.svg` per picture and an `index.json` mapping each id to a short description, which the app shows under the picture. An exercise missing from the index shows no picture, so the app looks as it did before there were any.
* Each SVG is one colour on a transparent background, used as a mask and painted with the app's colour tokens, and holds two phases side by side: start on the left, end on the right. The thumbnail shows the right half.
* [`web/scripts/deploy-art.sh`](../web/scripts/deploy-art.sh) checks the index, uploads the pictures and then the index, so it never names a picture that is not there yet. Nothing is deleted.
* Uploading needs no new build and no release: phones show the new pictures after their next launch, and the service worker keeps them for offline use.
* The bucket is **versioned**, and that is the only backup the pictures have: a replaced or deleted one can be restored for 90 days.
* `npm run dev` serves them from the same folder: `ART_DIR=<folder> npm run dev`. Never copy them into `web/public/`: the build would take them into the next `npm run deploy`, which now refuses to run.

## Creating the first user

Users cannot sign themselves up, so an administrator creates them. This is for your own account and the test users Bruno signs in as; to let someone else in, [invite them](#inviting-someone) instead:
```bash
POOL=<POOL_ID>
EMAIL=you@example.com
aws cognito-idp admin-create-user --user-pool-id "$POOL" --username "$EMAIL" \
  --user-attributes Name=email,Value="$EMAIL" Name=email_verified,Value=true \
  --message-action SUPPRESS
```
Then read the password without echoing it or leaving it in the shell's history. **Paste this line on its own**: pasted together with the next command, `read` would take that command as the password.
```bash
read -rsp "Password: " PW && echo
```
```bash
aws cognito-idp admin-set-user-password --user-pool-id "$POOL" \
  --username "$EMAIL" --password "$PW" --permanent
unset PW
```

* The password needs at least 8 characters, with uppercase, lowercase, a digit and a symbol.
* `--message-action SUPPRESS` skips the invitation email.
* **A real account needs a real address, marked verified.** Account recovery is by email only, and Cognito sends no reset code to an unverified address. A throwaway dev user can have a fake one, since it is never contacted.
* `--permanent` matters: without it the user stays in `FORCE_CHANGE_PASSWORD` and login returns a challenge instead of tokens.
* `--password` is briefly visible in the process list while the command runs; fine on your own machine, not on a shared one.

The `sub` claim of that user is the ID the API stores as the owner of their workouts:
```bash
aws cognito-idp admin-get-user --user-pool-id "$POOL" --username "$EMAIL" \
  --query 'UserAttributes[?Name==`sub`].Value' --output text
```

## Inviting someone

Anyone else gets an invitation instead, and chooses their own password in the app:
```bash
aws cognito-idp admin-create-user --user-pool-id <POOL_ID> \
  --username friend@example.com \
  --user-attributes Name=email,Value=friend@example.com Name=email_verified,Value=true \
    Name=name,Value=Maria
```

* Cognito emails them the app's link, their email and a temporary password. On their first sign-in the app asks for a new password and signs them in with it. The text of that email is in [`Auth.java`](../infra/src/main/java/licaza/etiya/infra/Auth.java).
* `email_verified=true` is what lets **Forgot password?** send them a code later. Without it the address has never been confirmed, so Cognito has nowhere to send one.
* The email comes from Cognito's own address and may land in spam: tell them to look there.
* The temporary password expires after **7 days**. Past that, the app tells them to ask for a new one, which is the same command with `--message-action RESEND` added.
* Cognito's own sender allows 50 emails a day, invitations and reset codes together.
* `name` is their **first name**, for the greeting on the home screen. It is optional: without it the app greets without a name and the avatar shows the email's initial.

To give an existing user a name, use their `Username` from `list-users` (the `sub`):
```bash
aws cognito-idp admin-update-user-attributes --user-pool-id <POOL_ID> \
  --username <USERNAME> --user-attributes Name=name,Value=Maria
```

It reaches the app with the next ID token: on the next sign-in, or within the hour when the token renews itself.

## Seeding the exercise catalog

A new stack starts with an empty catalog. [`scripts/seed-catalog.mjs`](../scripts/seed-catalog.mjs) registers the common exercises listed in [`scripts/exercises.json`](../scripts/exercises.json), each with its muscle group and category, in the shared catalog through the API.

That route only accepts the Cognito **`admins` group**, so add the account first. A token issued before that does not carry the group, so **sign in again** afterwards, in the app too:
```bash
aws cognito-idp admin-add-user-to-group --user-pool-id "$POOL" \
  --username "$EMAIL" --group-name admins
```

Then:
```bash
node scripts/seed-catalog.mjs
```
It signs in as `ETIYA_USERNAME` / `ETIYA_PASSWORD` and reads the stack outputs, so it needs AWS credentials; `STACK` selects the stack and defaults to `EtiyaProd`. Every new environment needs this run once. It is safe to run again: an exercise that already exists gets `409` and is skipped, and nothing stored is changed. To add exercises for everyone, add them to the JSON and run it again.

The credentials come from `.env.<stack>` when that file exists, and from the environment otherwise. Dev keeps a file (`.env.EtiyaDev`, git-ignored, see [testing](testing.md)); **production does not**, because a real account's password does not belong in a file. Export it for the one command that needs it, without putting it in the shell's history, again pasting the `read` line on its own:
```bash
read -rsp "Password: " ETIYA_PASSWORD && export ETIYA_PASSWORD
```
```bash
export ETIYA_USERNAME="$EMAIL"
node scripts/seed-catalog.mjs
unset ETIYA_PASSWORD
```

Your own account is the natural admin. The shared catalog records nothing about who seeded an entry, and seeding registers no workouts, so it leaves nothing behind in that account's history. Being an admin does not change what the app does either: exercises added from the app stay private, because only the seed's route writes to the shared catalog. A `403` on every exercise means the account is not in the group, or its token predates joining it.

Gyms are not seeded: users add their own from the app, and that catalog is shared, see [decisions](decisions.md#server-generated-ids-and-409-on-duplicates).

## Tearing it down

Only `EtiyaDev` is meant to be torn down, and it owns no bucket, so nothing has to be emptied first:
```bash
cd infra && cdk destroy EtiyaDev
```
Its table, user pool and log groups use `RemovalPolicy.DESTROY`, so nothing is left behind and nothing keeps costing money. Raising it again is three manual steps, because a new stack means a new user pool: create the dev users, refresh the API URL and `sub` in `bruno-tests/environments/Dev.bru`, and reseed the catalog.

`EtiyaProd` resists the same command on purpose: the table has deletion protection and both it and the user pool are `RETAIN`, so a destroy would fail on the table and, if forced, would leave the data and the accounts behind rather than delete them. Removing production for real means turning deletion protection off by hand first — which is the point.

> If a stack ever does own a bucket that CloudFormation refuses to delete, empty it first and run the destroy again. Production's bucket is versioned, so `aws s3 rm --recursive` is not enough: it leaves the old versions behind. **Empty** in the S3 console removes those too.

## Looking at production

Read-only commands, to see who has an account and what they have logged. `<POOL_ID>` and `<TABLE_NAME>` are the stack outputs `UserPoolId` and `TableName`.

Who is in the pool, with their status and first name:
```bash
aws cognito-idp list-users --user-pool-id <POOL_ID> \
  --query 'Users[].[Username, UserStatus, Attributes[?Name==`email`].Value | [0], Attributes[?Name==`name`].Value | [0]]' \
  --output table
```

`Username` is the `sub`, the owner of that user's workouts. Their ten latest, newest first:
```bash
aws dynamodb query --table-name <TABLE_NAME> \
  --key-condition-expression 'PK = :pk AND begins_with(SK, :prefix)' \
  --expression-attribute-values '{":pk": {"S": "USER#<SUB>"}, ":prefix": {"S": "WORKOUT#"}}' \
  --no-scan-index-forward --max-items 10 \
  --projection-expression 'SK, startedAt, endedAt, gymName' --output table
```

One of them in full, by its `SK`:
```bash
aws dynamodb get-item --table-name <TABLE_NAME> \
  --key '{"PK": {"S": "USER#<SUB>"}, "SK": {"S": "WORKOUT#<ULID>"}}' --output json
```

* A user's private exercises share that partition under `EXERCISE#`; the prefix keeps them out of the list.
* Nothing here writes, and nothing scans the table.

## Restoring the table

Production's table has point-in-time recovery: it can be rebuilt as it was at any second of the last 35 days. A restore always creates a **new** table and never touches the original, and the Lambdas keep reading `EtiyaProd-Workouts`. So a recovery is two steps: restore to a copy, then copy the items that matter back. Rehearsed on 2026-12-13 ([below](#the-rehearsal)).

The copy comes back **without** point-in-time recovery, deletion protection or tags, and the stack knows nothing about it. That is why the data goes back into `EtiyaProd-Workouts` rather than the Lambdas being pointed at the copy: the table the stack owns keeps its backup, its protection and its `RETAIN`, and nothing drifts from the CDK.

**1. Look at the window**, and at the table's size:
```bash
aws dynamodb describe-continuous-backups --table-name EtiyaProd-Workouts \
  --query 'ContinuousBackupsDescription.PointInTimeRecoveryDescription' --output table
aws dynamodb describe-table --table-name EtiyaProd-Workouts \
  --query 'Table.[ItemCount, TableSizeBytes]' --output text
```

**2. Pick the time**, in UTC like every timestamp in the table: just before the damage. A workout's `startedAt` and `endedAt` help place it, and its item is written once the phone sends it, after `endedAt`.

**3. Restore to a copy.** On-demand, so it needs no capacity planning and costs nothing while idle. It takes a few minutes even for a small table (about 4 for 100 KB); the console shows it as *Restoring* until it is *Active*:
```bash
aws dynamodb restore-table-to-point-in-time \
  --source-table-name EtiyaProd-Workouts \
  --target-table-name EtiyaProd-Workouts-Restored \
  --restore-date-time <YYYY-MM-DDTHH:MM:SSZ> \
  --billing-mode-override PAY_PER_REQUEST
aws dynamodb wait table-exists --table-name EtiyaProd-Workouts-Restored
```

**4. Check the copy** before trusting it: the same queries as in [Looking at production](#looking-at-production), with `--table-name EtiyaProd-Workouts-Restored`. Counting a partition in both tables shows what differs:
```bash
aws dynamodb query --table-name <TABLE> --select COUNT \
  --key-condition-expression 'PK = :pk AND begins_with(SK, :prefix)' \
  --expression-attribute-values '{":pk": {"S": "USER#<SUB>"}, ":prefix": {"S": "WORKOUT#"}}' \
  --query Count --output text
```

**5. Copy back.** Usually one user's partition, which is a `query`; the whole table only after a table-wide mistake, which is a `scan` of the copy (scanning it is fine, it serves nothing). Each item is written whole, replacing what production holds under the same key; items written after the restore time are left alone. Run it in the `.#infra` shell, which has `node`, from an empty directory:
```bash
aws dynamodb query --table-name EtiyaProd-Workouts-Restored \
  --key-condition-expression 'PK = :pk' \
  --expression-attribute-values '{":pk": {"S": "USER#<SUB>"}}' --output json > items.json
# or, for everything: aws dynamodb scan --table-name EtiyaProd-Workouts-Restored --output json > items.json

# batch-write-item takes 25 items per call
node -e '
const fs = require("fs");
const items = JSON.parse(fs.readFileSync("items.json")).Items;
for (let i = 0; i < items.length; i += 25) {
  const puts = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
  fs.writeFileSync(`batch-${String(i / 25).padStart(5, "0")}.json`, JSON.stringify({ [process.argv[1]]: puts }));
}' EtiyaProd-Workouts

# A throttled write comes back as UnprocessedItems, and is sent again until none is left.
# nullglob: with no items there are no batches, instead of a loop on the literal pattern
shopt -s nullglob
for f in batch-*.json; do
  until aws dynamodb batch-write-item --request-items "file://$f" \
      --query UnprocessedItems --output json > left.json \
      && [ "$(tr -d '[:space:]' < left.json)" = "{}" ]; do
    [ -s left.json ] && mv left.json "$f"
    sleep 2
  done
  echo "$f done"
done
```
The table writes 5 units a second, about five 1 KB items, so a few thousand items take minutes and the loop above absorbs the throttling. For more than that, raise the write capacity for the duration and lower it back after; until then the table differs from the stack, so do not deploy in between. Above the free 25 units it bills about $0.02 an hour at 50:
```bash
aws dynamodb update-table --table-name EtiyaProd-Workouts \
  --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=50
# ...copy back, then:
aws dynamodb update-table --table-name EtiyaProd-Workouts \
  --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5
```

**6. Check production** with the queries of step 4, then **delete the copy**. It has no deletion protection, so read the name back before running it:
```bash
aws dynamodb delete-table --table-name EtiyaProd-Workouts-Restored
```

### The rehearsal

On 2026-12-13, against production, with steps 1 to 4 and 6. The table held 158 items (104 KB). It was restored to `EtiyaProd-Workouts-Rehearsal` at 18:00Z, minutes before that day's workout started:

* The restore took about 4 minutes.
* The copy held 156 items: everything but that day's workout and the exercise added during it. The latest workout, the user's own exercises, the shared catalog (99) and the gyms (2) matched production otherwise.
* The copy had point-in-time recovery `DISABLED`, no deletion protection, `PAY_PER_REQUEST` billing and no tags; production kept all of its own.

Step 5 was not run: production had nothing to recover.

## Cost

Everything here fits the AWS free tier, with three exceptions worth knowing about:

| Service | Situation |
|---|---|
| Lambda | 1M requests and 400k GB-s per month, always free. **SnapStart costs nothing extra for Java** |
| DynamoDB | The always-free 25 RCU / 25 WCU apply to *provisioned* capacity, which is why the table is provisioned rather than on-demand |
| DynamoDB backups | ⚠️ Point-in-time recovery is not free: $0.20 per GB-month of table size. A personal workout history weighs a few MB, so this is a fraction of a cent. Only `EtiyaProd` pays it. [A restore](#restoring-the-table) bills ~$0.15 per GB restored, plus the copy while it exists |
| Cognito | Free monthly active users far above what this project needs |
| CloudWatch Logs | 5 GB per month; log groups, including the API access logs, keep 14 days, since the default is to keep them forever |
| HTTP API | ⚠️ ~$1 per million requests. Its free tier only lasts 12 months |
| S3 (CDK assets) | ⚠️ Each deploy uploads the ~54 MB jar. Cents per month, but old assets accumulate |
| CloudFront | 1 TB of transfer and 10M requests per month, always free. Cache and header policies, Origin Access Control and error pages cost nothing. No invalidations are used |
| S3 (web bucket) | ⚠️ Not in the always-free tier: a few hundred KB per build, plus one GET per app launch for the uncached files. A fraction of a cent per month |
| Route 53 and ACM | Nothing added by the stack: alias queries to CloudFront are free, and so are public certificates. The hosted zone (~$0.50 a month) and the domain belong to the account already |

Deliberately avoided: NAT gateways, customer-managed KMS keys, Secrets Manager, WAF, Lambda@Edge and a dedicated IP for the domain (SNI is free, a dedicated IP is ~$600 a month).

## Abuse and limits

* Every route requires a valid Cognito token, and API Gateway answers `401` **before invoking any Lambda**, so unauthorized traffic costs no Lambda time. It still shows up in the access logs, with the source IP and the reason for the rejection.
* Self sign-up is disabled, so knowing the URL is not enough to get an account.
* The default stage throttles at 10 requests per second with a burst of 20.
* **Honest limitation:** API Gateway bills for every request it receives, including the ones it rejects, at ~$1 per million. The API URL is not in this repo, but it is not a secret either: the app's `config.json` carries it, and the domain appears in public certificate logs the moment its certificate is issued. What limits a sustained flood is the throttle, and the budget alarms are the safety net.
* Still open: reserved concurrency per Lambda and a lower throttle. See [decisions](decisions.md#still-open).
