# walde CLI reference

Command reference for builder workflows. The binary is `walde`. Every command exits with code 0 on success and 1 on any failure (a validation, authentication, API, or system error); declining a confirmation prompt exits with 0. Without a terminal (in a script or CI job), a command that would ask for confirmation exits with 1 and asks for `--confirm` instead; a command that would ask for a value reads it from the next line piped on stdin and, when there is none, exits with 1 naming the flag that supplies it (for example `walde login --user <email>`). Commands that act on a site resolve it the same way: `--site-id <siteId>` wins; otherwise `--target <stageName>` selects a stage of the project in the nearest `walde.json`, and the default stage is `prod`.

## Environments and credentials

By default the CLI talks to the Walde platform with no configuration. Every command accepts the global `--stage <name>` option, which selects a named configuration: the CLI reads `walde.<name>.json` from the workspace or from `~/.walde/`, and keeps the credentials of that configuration apart, in `~/.walde/credentials.<name>.json`. Customers do not need it unless Walde gives them a stage name.

`walde login [--user <email>] [--password-stdin [--new-password-stdin]]` authenticates with email and password and stores the tokens in `~/.walde/credentials.json`, readable by its owner only. It prompts for what the flags do not give; in a script, pass `--user <email> --password-stdin` and pipe the password, for example `printf '%s' "$WALDE_PASSWORD" | walde login --user ada@example.com --password-stdin` (one trailing newline is dropped).

An account Walde created, or whose password Walde reset, signs in the first time with a temporary password and must set a new one: at least 8 characters with a lowercase letter, an uppercase letter, and a digit. The prompt asks for it; in a script, pipe two lines, the temporary password and the new password, and add `--new-password-stdin`:

```console
$ printf '%s\n%s\n' "$TEMPORARY_PASSWORD" "$NEW_PASSWORD" | walde login --user ada@example.com --password-stdin --new-password-stdin
Password changed
Authentication successful
```

When the account did not ask for a new password, the command prints `No password change was needed` instead of `Password changed`, and the password stays as it was. Without `--new-password-stdin`, an account that must set a new password fails with a message that says so; a second line on stdin without the option, or a third line, is refused before any sign-in. A temporary password expires if unused: the command then says so, and only Walde can issue a new one. An account that asks for MFA cannot sign in with the CLI: the command says so and exits with 1.

`walde credentials get` prints the stored access, refresh, and ID tokens; `walde credentials get-token` prints only the ID token, ready for a script; `walde credentials refresh` exchanges the refresh token for fresh tokens. A credentials file written by the Walde platform inside an agent container (marked `"kind": "run"`) holds a self-refreshing run token: commands renew it through the platform when it nears expiry, so `walde` keeps working for the container's whole lifetime. Never run `walde login` against such a file.

## Project management

`walde project create [--name <name>] [--site-id <siteId>] [--create-site <name>] [--region <region>]` creates a project and prints its ID. `--site-id` reuses an existing site for the `prod` stage; `--create-site` provisions a new one, in the region given with `--region`.

`walde project list` prints every project the account can access, with ID, name, state, and stages.

`walde project delete <project-id> [--confirm]` deletes a project and its resources, asking for confirmation unless `--confirm` is passed.

## Workspace management

`walde init [<project-id>] [--path <path>] [--skip-install] [--confirm]` initialises a workspace as described in the getting-started file of this skill. With a project ID it writes `walde.json` with the default UI settings after one confirmation and scaffolds the workspace; without one it expects an existing `walde.json` that already carries a `projectId` and prompts for the UI settings. Both forms then run `npm install` in `dev/cloud` and `dev/ui`, unless `--skip-install` is given; a failed install keeps the workspace, exits with 1, and prints the `cd <folder> && npm install` commands that finish it. `--confirm` skips the confirmation and, without a project ID, takes the default UI settings instead of prompting; without a terminal (a script, CI, or an agent shell) the command exits with 1 and asks for `--confirm`.

`walde dev [--path <path>]` checks the cloud code (see `walde push` below), syncs the user pool registries, and then starts three processes: the local cloud API server on `http://localhost:3001`, the Vite dev server of `dev/ui`, and a TypeScript watcher over `dev/cloud`. Their output streams with an `[api]` prefix (server and watcher) or a `[ui]` prefix; the watcher prints only errors, and its exit never stops the session. A failed check prints each finding under `[api]` and stops before any server starts. `--path` selects the workspace root; by default the command walks up from the current directory to the nearest one. `walde dev start` is the same command.

Before starting, `walde dev` warns when the root `.gitignore` does not ignore `.walde/` (where the local store and user pool data lives, under `dev/cloud/.walde/`) or `dev/cloud/.env.local`, when `.env.local` is readable by other users or tracked by git, and, when the project declares a user pool, when the Vite proxy in `dev/ui/vite.config.ts` does not cover `/_walde`. Locally, sign-up, code resend, and password recovery print six-digit codes to the `[api]` stream instead of sending email, and notifications are logged there instead of emailed. When the project declares user pools, the server prints an `Auth summary (<defaultPool>):` that groups every API into `Public`, `Authenticated`, and `Restricted`. Delete a store's directory under `dev/cloud/.walde/stores/` to reset its local data.

## Site management

`walde site list` prints every site with ID, name, region, state, URL, and custom domains.

`walde site create [site-name] --region <region> [--locale <code>] [--wait <timeout-seconds>]` creates a site, prompting for the name when it is omitted. `--locale` declares the site's primary language (a catalogue code such as `it-it`); without it the site has none, and the language can be set later in the hub under Settings › Language. Without `--wait` the command returns as soon as the request is accepted; with it, the command polls until provisioning completes or the timeout passes.

`walde site add-custom-domain (--id <id> | --name <name>) --domain <domain>` adds a custom domain to a site and prints the DNS entries to create at the domain's DNS provider: the certificate validation record and the CDN record.

`walde site associate-certificates [--id <id>] [--name <name>]` associates the custom-domain certificates with the site's CDN once the DNS entries exist, and prints one line per domain with its status. A domain whose certificate is still validating stays `VERIFICATION_PENDING` with `still validating, wait for DNS propagation and retry`; re-run the command after propagation. A domain reported with `verification problem — contact support` needs Walde's help.

```text
$ walde site associate-certificates --id my-site-id
  www.example.com: VERIFICATION_PENDING — still validating, wait for DNS propagation and retry

  Some domains are still pending. Wait for DNS propagation and retry.
```

`walde site delete [--id <id>] [--name <name>] [--confirm] [--wait <timeout-seconds>]` deletes a site and its resources. The platform refuses while any store or user pool of the site has termination protection enabled: the command prints the refusal, which starts with `site/protected-resources:`, lists every protected store and user pool, and names the steps that lift the protection. Once the delete is accepted, the site's stores and user pools leave with it. Deleting a site that is already deleted changes nothing: the command says so and exits with 0.

Every site command that takes `--id` and `--name` shows an interactive site selection when neither is given.

## Deployment

`walde push [--target <stageName>] [--site-id <siteId>] [--no-cache-invalidation]` runs the full build-and-deploy cycle described in the getting-started file of this skill. When `dev/cloud/package.json` exists, it first installs the cloud package dependencies, syncs the user pool registries, and type-checks the cloud code; then it builds the UI, pushes the cloud code and waits for the platform to apply it, uploads the UI, and invalidates the CDN cache. A failed step stops the push and exits 1, and a failed build or install prints the tail of the failing command's output. Because the cloud code goes first, a cloud code deploy the platform refuses or fails stops the push before the UI uploads, so the site keeps serving what it served before.

The type check makes two passes over `dev/cloud`. The first finds store access written for an earlier SDK release and prints each line as `dev/cloud/src/<file>:<line>: <instruction>`, with the exact replacement to write. The second runs the cloud package's own TypeScript compiler, which must be a devDependency of `dev/cloud`, with `dev/cloud/tsconfig.json`. The compiler is also what refuses a store operation that the handler's `permissions` do not grant:

```text
$ walde push
✗ Type-checking cloud code... The cloud code does not type-check, so nothing was deployed.
  dev/cloud/src/tasks/cleanup.ts(14,30): error TS2684: ... missing permission: add .grant().write() for this store to readonly permissions
```

When a store's current schema uses constructs that cannot export to JSON Schema (such as `.transform()` or `z.date()`), the push succeeds and prints one warning per affected store. When the project declares user pools, the push prints the `Auth summary (<defaultPool>):` below the cloud code step.

Once the platform has applied the cloud code, the push prints what the deploy changed under the cloud code step:

```text
$ walde push
✓ Building UI... (18.204s)
✓ Pushing cloud code... (21.407s)
  Cloud code deploy 4ewrx3mq8jyzfllaexuaw-deploy-1797374640113 completed: 4 tasks deployed · 1 store created
✓ Pushing UI... (9.516s)
✓ Invalidating cache... (1.002s)
```

`walde ui push [--path <directory>] [--site-id <siteId>] [--target <stageName>] [--no-cache-invalidation]` uploads the built UI files from a directory, defaulting to the one configured in `walde.json`, and invalidates the CDN cache.

`walde cloud push [--site-id <siteId>] [--target <stageName>] [--path <cloudSrcDir>]` deploys only the cloud code: it installs the cloud package dependencies, syncs the user pool registries, type-checks, and pushes `tasks/`, legacy `apis/`, `stores/`, and `user-pools/` from the cloud source directory (default `dev/cloud/src`; a missing directory means none). `walde push` and `walde cloud push` both wait until the platform has applied the cloud code, usually 10 to 30 seconds, and print `✓ Pushing cloud code...` only then. A deploy the platform refuses applies nothing of the push, not even unrelated task changes, and the command exits 1 with the reason and what to do:

```text
$ walde cloud push
✗ Pushing cloud code... The platform refused the cloud code deploy, so nothing in this push was applied. [store/protected-removal] Store "notes" has termination protection enabled and cannot be removed by a push. ...
  Read this deploy again with: walde cloud deploy status 4ewrx3mq8jyzfllaexuaw-deploy-1797374461832
```

The refusal reasons are a protected store or user pool removed (`store/protected-removal`, `user-pool/protected-removal`; turn protection off, push, then remove the file and push again), a changed partition key, a changed or newly required user pool attribute, a name that collides with a resource the platform did not create, and `deploy/busy`: deploys of one site run one at a time, and a push made while another deploy runs waits for it, but one still running after two minutes refuses the push; push again. A deploy that fails, or reports no outcome within ten minutes, also exits 1. On a platform version that cannot report the outcome, the push succeeds with a warning that it cannot confirm the cloud code was applied; check the site if it does not change.

`walde cloud deploy list [--limit <n>] [--site-id <siteId>] [--target <stageName>]` prints a site's latest cloud code deploys, newest first (10 by default, 50 at most): each deploy's id, its state (`Completed`, `Refused`, `Failed`, `In progress`, or `No outcome recorded` for one still pending fifteen minutes after its request) with the request time in UTC and the duration, and one line with what it changed or why it stopped. `walde cloud deploy status [<deploy-id>] [--site-id <siteId>] [--target <stageName>]` prints one deploy, the latest without an id:

```text
$ walde cloud deploy status
Site: Bonanno Rappresentanze (prod)

Deploy     4ewrx3mq8jyzfllaexuaw-deploy-1797374461832
State      Refused
Requested  2026-12-16 09:41:03 UTC
Finished   2026-12-16 09:41:06 UTC
Reason     store/protected-removal (store: notes)

[store/protected-removal] Store "notes" has termination protection enabled and cannot be removed by a push. ...
```

A completed deploy prints `Changes    4 tasks deployed · 1 store created`, a failed one `Stage      <stage>` and the message. Both commands exit 0 whatever the state, and 1 for an unknown site or deploy id, an invalid `--limit`, or a site with no deploy yet. Without `--site-id` they need a workspace.

`walde cloud api push [--site-id <siteId>] [--target <stageName>] [--path <directory>]` is the legacy alias for `walde cloud push`. With `--path`, it deploys that single handler directory together with its sibling `stores` and `user-pools` directories.

`walde cache invalidate [--site-id <siteId>] [--target <stageName>]` invalidates the CDN cache for a site without deploying anything.

`walde cloud error <errorId> [--site-id <siteId>] [--target <stageName>] [--json]` finds the failure behind the error id a deployed task's `500 Internal error (error id <id>)` answer carried, searching the last 30 days. The site resolves as for `walde push`. With `--json` the record prints alone as JSON.

```text
$ walde cloud error Bx7c1hzGliAEJ0Q=
✓ Error Bx7c1hzGliAEJ0Q= on site k3v9q2m7xw1p0zr8t4yb

  When:     2026-12-16 11:59:59 UTC
  Task:     checkout-api (api)
  Outcome:  Task failed
  Error:    Error: connect ECONNREFUSED 10.0.3.7:5432

    Error: connect ECONNREFUSED 10.0.3.7:5432
        at handler (/var/task/index.js:2:41157)

  Duration: 214 ms
```

A task the platform refused to run shows `Outcome:  Task misconfigured` and a `Reason:` line, and no stack or duration. It exits 0 when found. When no failure carries the id, it prints `✗ No task failure of site <siteId> carries error id <id> in the last 30 days.` and a hint on standard error and exits 1, also with `--json`: a failure's line takes a few seconds to become searchable, so retry shortly after the failure, then send the id to Walde support. An id outside 1 to 128 characters of letters, digits, and `+ / = _ . : -` is refused before any request; every other refusal prints `✗ Error: <message>` and exits 1. `member` users cannot look errors up.

### Deploy history

Every push to a stage branch, every project's first deploy, and every restore is a deployment of one commit to one stage, and the platform records each one. `walde deploy` reads that history and deploys any recorded commit to any stage. Each command takes the project from `--project <projectId>`, else from the `walde.json` workspace, and `--target <stage>` must name one of the project's stages. Times print in the machine's local time.

`walde deploy list [--project <projectId>] [--limit <n>] [--before <commit>] [--json]` lists the project's commits, newest first (20 by default, 50 at most), with one column per stage:

```text
$ walde deploy list
Project: Bonanno Rappresentanze

COMMIT    MESSAGE                      STAGING          PROD
9f3c2a1   Add pricing page hero        16 Dec 10:32 *   —
e12a8c4   Newsletter task: store sub…  15 Dec 18:10     15 Dec 18:20 ✗
77d1f05   Update brand colours         15 Dec 17:41     15 Dec 17:42 *

* what the environment shows now   ✗ failed
3 of 14 commits. Older: walde deploy list --before 77d1f05
```

A cell holds when the deployment finished, or for a failed one when it was requested followed by `✗`; `in progress` while one runs; `—` when the commit never went to that stage. `*` marks what the stage shows now. The last line is left out on the last page. A project with no recorded commit prints `No changes recorded yet. The next push to a stage branch records them.` `--json` prints the payload as the API answers it. With `--target <stage>` it lists that stage's deployments instead (columns `COMMIT`, `MESSAGE`, `STATE`, `REQUESTED`, `DURATION`, `TRIGGER`, where the trigger is `push`, `initial`, or `restore`), and `--before` takes the deployment id the last line prints.

`walde deploy restore <commit> --target <stage> [--project <projectId>] [--yes]` builds and deploys one recorded commit, given as 4 to 40 of its hexadecimal characters, to the stage's site. The stage's branch does not move: the next push to it deploys the branch head again. Store data and environment values are not touched. The command shows what changes, asks for the stage name, and waits for the outcome:

```text
$ walde deploy restore c0d4e77 --target prod
prod serves   77d1f05 Update brand colours
It will serve c0d4e77 Blog index paginates by 12
1 commit leaves prod. Store data and environment values stay as they are.
Branch prod does not move: the next push to prod deploys it again.
Type the environment name to confirm: prod
Deploying c0d4e77 to prod… completed in 1 min 4 s
```

The third line counts the listed commits between the one the stage shows and the target, and is left out when the target is newer. `--yes` skips the question; without a terminal the command requires it. A failed deployment prints `failed after <duration>`, the reason (such as `ui-build: npm ci exited with code 1`), and the `walde deploy status <deploymentId> --target <stage>` command that reads it again. A refusal prints `refused` and the platform's reason, for example `deploy/busy` while the stage has a deployment in progress (wait for it to end) or `deploy/ambiguous-change` when the short id matches several commits (give more characters). Only a completed deployment exits 0; a refusal, a failure, a wrong stage name, and any error exit 1. `member` users cannot deploy.

`walde deploy status [<commit|deploymentId>] [--target <stage>] [--project <projectId>]` reads what a stage shows now, a commit's latest deployment there, or one deployment. Without `--target` it prints one block per stage, headed by the stage's name:

```text
$ walde deploy status --target prod
Commit       c0d4e77 Blog index paginates by 12
Deployed     17 Dec 2026, 11:21 · 1 min 4 s · restore
UI           published
Cloud code   4 tasks deployed
```

A failed deployment prints `Failed` and `Reason`, a running one `In progress  since <time> · <trigger>`, and a stage with nothing deployed `Nothing recorded yet`. `Cloud code` is what the deployment's cloud code deploy changed (`none` when it pushed no cloud code); `walde cloud deploy status <deploy-id>` shows its detail. The command exits 0 for any recorded state and 1 on an error.

## Cloud code scaffolding

`walde task create --name <Name> --kind <kind> [--target-path <path>]` scaffolds a new task in `dev/cloud/src/tasks/` (only `--kind api` is supported today), along with its contracts file under `dev/cloud/src/contracts/` and an entry in `dev/ui/types/walde-cloud-api/index.d.ts`. `--name` takes the PascalCase class name (`ContactForm`); the kebab-case file name and camelCase registry key derive from it. `Ping` and `Sping` are refused, because API Gateway reserves `/ping` and `/sping`. The command also adds `zod` to `dev/cloud/package.json` when missing.

`walde api create --name <Name> [--target-path <path>]` is the legacy alias for `walde task create --kind api`. It writes to `dev/cloud/src/apis/` when `apis/` exists and `tasks/` does not, otherwise to `dev/cloud/src/tasks/`. See the backend file of this skill for what the scaffold contains.

`walde store create --name <Name> [--target-path <path>]` scaffolds a document store at `dev/cloud/src/stores/<kebab-name>.ts` with default settings (termination protection enabled, partition key `id`, any document shape). `--name` takes the PascalCase name with or without the `Store` suffix (`Leads` and `LeadsStore` both create `leads.ts` exporting `LeadsStore`); the command refuses to overwrite an existing file. The next `walde push` creates the store's table. See the backend file of this skill for store settings, schema versions, and handler grants.

`walde user-pool create --name <Name> [--default] [--target-path <path>]` scaffolds a user pool at `dev/cloud/src/user-pools/<kebab-name>.ts` and updates both generated user pool registries (`dev/cloud/src/walde-user-pool-registry.ts` and the user pools block of `dev/ui/types/walde-cloud-api/index.d.ts`). `--name` accepts the PascalCase name with or without the `UserPool` suffix; `--default` marks the new pool as the default one. The command refuses to overwrite an existing file and never edits other pool files. It prints the default-pool rule only when the workspace now breaks it: two or more pools and none (or several) marked as default, or `--default` while another pool file is already marked.

## Stores

`walde store list [--site-id <siteId>] [--target <stageName>]` prints the site's deployed stores with partition key, sort key, indexes, approximate document count, termination protection, and current schema version. A store without a sort key or indexes shows `-`; an index DynamoDB is still building shows as `byStatus (creating)`, and querying it from a handler fails until it is active.

```
$ walde store list
NAME      PARTITION KEY  SORT KEY   INDEXES             DOCUMENTS  TERMINATION PROTECTION  SCHEMA
invoices  customerId     invoiceId  byStatus, byNumber  ≈ 1,204    Enabled                 2026-12-18
leads     email          -          -                   ≈ 88       Enabled                 Any
```

`walde store scan <store> [--limit <n>] [--cursor <cursor>] [--search <text>] [--json] [--site-id <siteId>] [--target <stageName>]` lists a page of documents (default 50, maximum 100) as a table led by the partition key, and prints the `--cursor` command for the next page when more documents remain. `--search` filters top-level string attributes case-insensitively; `--json` prints `{ "items": [...], "nextCursor": "..." }`.

`walde store get <store> --key <key> [--sort-key <value>] [--site-id <siteId>] [--target <stageName>]` prints one document as indented JSON, given the value of its partition key, and of its sort key when the store has one; it exits with 1 when the key or the store does not exist. `--sort-key` is required exactly when the store declares a sort key:

```
$ walde store get invoices --key cus_rossi --sort-key 2026-0042
{ "customerId": "cus_rossi", "invoiceId": "2026-0042", "status": "paid", ... }

$ walde store get invoices --key cus_rossi
The store "invoices" has the sort key "invoiceId"; pass it with --sort-key <value>.
```

The second command exits with 1, as does `--sort-key` on a store without a sort key.

`walde store put <store> --file <path> [--site-id <siteId>] [--target <stageName>]` creates or replaces a document from a JSON file holding the full document, partition key (and sort key, when the store has one) included. The platform validates it against the store's current schema, stamps `schemaVersion`, and lists one issue per line on rejection.

`walde store delete <store> --key <key> [--sort-key <value>] [--confirm] [--site-id <siteId>] [--target <stageName>]` permanently deletes a document, taking `--sort-key` as `get` does, asking for confirmation unless `--confirm` is passed. Deleting a missing key succeeds.

## Charts of accounts and accounts

`walde chart create <name> [--target-path <path>]` scaffolds a chart of accounts at `dev/cloud/src/charts/<name>.ts`, where `<name>` is the chart's kebab-case name and the class its PascalCase form (`italian-gaap` exports `ItalianGaap`). It refuses an existing file; the next `walde push` creates the chart. `walde chart list [--site-id <siteId>] [--target <stageName>]` prints the deployed charts:

```
$ walde chart create italian-gaap
Created dev/cloud/src/charts/italian-gaap.ts (chart "italian-gaap").

$ walde chart list
NAME          LEDGERS        PROTECTED
italian-gaap  books, budget  yes
us-gaap       -              yes
```

`LEDGERS` names the site's ledgers that post against the chart; a chart with ledgers cannot leave the project until they do.

`walde account` manages the accounts of one book of one chart, so every subcommand requires `--chart <chart>` and `--book <book>`, and accepts `--site-id` and `--target`. `--file` reads JSON: the account for `create`, the properties object for `set-properties`, the merge patch (RFC 7396) for `patch-properties`.

| Command | Arguments | What it does |
|---|---|---|
| `walde account list` | `[--limit <n>] [--cursor <cursor>]` | Prints `CODE`, `NAME`, `TYPE`, `NORMAL`, `CURRENCY`, `STATUS` in code order, 50 per page by default (at most 100), and the `--cursor` command when more remain. |
| `walde account get` | `<code>` | Prints the account as JSON. |
| `walde account create` | `--file <path>` | Creates the account (`code`, `name`, `type`, `normalBalance`, `currency`, `properties`); an account with the same values is reported as existing. |
| `walde account rename` | `<code> --name <name>` | Renames the account. |
| `walde account set-properties` | `<code> --file <path>` | Replaces the properties. |
| `walde account patch-properties` | `<code> --file <path>` | Merges the patch into the properties; `null` deletes a member. |
| `walde account deactivate` / `reactivate` | `<code>` | Deactivates or reactivates the account; both are idempotent. |

```
$ walde account list --chart italian-gaap --book acme-srl
CODE  NAME                                   TYPE       NORMAL  CURRENCY  STATUS
1500  Equipment                              asset      debit   EUR       active
1590  Accumulated depreciation, equipment    asset      credit  EUR       active

$ walde account create --chart italian-gaap --book acme-srl --file account.json
Created account 6100 (Rent) in book acme-srl of chart italian-gaap.

$ walde account patch-properties --chart italian-gaap --book acme-srl 6100 --file patch.json
Updated the properties of account 6100 in book acme-srl of chart italian-gaap.
```

Each failure prints one line and exits with 1:

| Case | Output |
|---|---|
| Unknown chart | `No chart "<name>" on this site. Charts: italian-gaap, us-gaap.` |
| `--chart` or `--book` missing | `walde account <command> needs --chart <chart> and --book <book>.` |
| Unknown account | `No account "<code>" in book "<book>" of chart "<chart>".` |
| `create` meets other values | `Account 6100 exists with another type, normalBalance, or currency: <fields>.` |
| Properties refused | `Properties refused: <reason>: <message>`, the reason being `properties-schema-mismatch` or `properties-too-large` |
| Missing permission | the refused `dev.chart.read` or `dev.chart.manage` action |

## Ledgers

A ledger is a double-entry journal over one chart of accounts: each book of the chart has its entries, balances, and lines in the ledger. `walde ledger create <name> --chart <chart> [--target-path <path>]` scaffolds `dev/cloud/src/ledgers/<name>.ts`, whose class names the chart class of `dev/cloud/src/charts/<chart>.ts`; the chart file must exist, and the next `walde push` creates the ledger. The chart cannot change afterwards.

Every other subcommand takes the ledger's name as its first argument and accepts `--site-id` and `--target`; all but `list` and `books` also require `--book <book>`. Amounts print in minor units (cents for EUR) as integers, and the balance is signed by the account's normal balance, so a credit account with more credits shows a positive balance.

| Command | Arguments | What it does |
|---|---|---|
| `walde ledger list` | | Prints `NAME`, `CHART`, `BOOKS`, `PROTECTED`. |
| `walde ledger books` | `<name> [--limit <n>] [--cursor <cursor>]` | Prints the books in id order with their first post; a book appears with its first post. |
| `walde ledger entries` | `<name> [--from <ts>] [--to <ts>] [--limit <n>] [--cursor <cursor>]` | Prints the entries in recording order, 50 per page by default (at most 100), and the `--cursor` command when more remain. `--from` and `--to` are ISO timestamps with milliseconds, such as `2026-12-01T00:00:00.000Z`. |
| `walde ledger entry` | `<name> <id>` | Prints the entry as JSON, amounts as decimal strings. |
| `walde ledger post` | `<name> --file <path>` | Posts the entry the file holds. |
| `walde ledger reverse` | `<name> <id> --date <YYYY-MM-DD> [--description <text>]` | Posts `reversal:<id>`, every line of the entry flipped. An entry is reversed at most once, and a reversal cannot be reversed. |
| `walde ledger balance` | `<name> --account <code> [--account <code> ...]` | Prints `ACCOUNT`, `CURRENCY`, `NORMAL`, `DEBITS`, `CREDITS`, `BALANCE`, up to 100 accounts; an account never posted shows zeros. |
| `walde ledger trial-balance` | `<name>` | Prints every posted account by type, then the totals per currency and the read's consistency: `snapshot`, or `balanced-reread` for books with more than 100 posted accounts. |
| `walde ledger lines` | `<name> --account <code> [--from <ts>] [--to <ts>] [--limit <n>] [--cursor <cursor>]` | Prints the account's lines in recording order. |
| `walde ledger audit` | `<name>` | Compares every account's balance with the sum of its lines and prints the result; a discrepancy exits with 1. |

The `--file` of `post` holds the entry as JSON, amounts as decimal strings: `lines` holds 2 to 10 lines, each with exactly one of `debit` and `credit`, and the debits must equal the credits in every currency. `id` makes the post idempotent: posting the same file again changes nothing.

```json
{
  "id": "manual-2026-12-31-01",
  "date": "2026-12-31",
  "description": "Accrued consulting fees",
  "lines": [
    { "account": "6200", "currency": "EUR", "debit": "150000" },
    { "account": "2400", "currency": "EUR", "credit": "150000" }
  ],
  "metadata": { "source": "month-end" }
}
```

```
$ walde ledger create books --chart italian-gaap
Created dev/cloud/src/ledgers/books.ts (ledger "books", chart "italian-gaap").

$ walde ledger post books --book acme-srl --file accrual.json
Posted entry manual-2026-12-31-01 to book acme-srl (2 lines; EUR debits 150000, credits 150000).

$ walde ledger trial-balance books --book acme-srl
ASSET
  1200  Trade receivables                    EUR  debit   1840500
  1500  Equipment                            EUR  debit   480000
  1590  Accumulated depreciation, equipment  EUR  credit  480000
INCOME
  4000  Services revenue                     EUR  credit  31002000
TOTAL  EUR  debits 44102000  credits 44102000  (snapshot)

$ walde ledger reverse books --book acme-srl manual-2026-12-31-01 --date 2027-01-01 --description "Reverse accrual"
Posted reversal:manual-2026-12-31-01 to book acme-srl.

$ walde ledger audit books --book acme-srl
Checked 148 accounts of book acme-srl: no discrepancies.
```

A post or reversal that repeats one already made prints `Entry <id> was already posted; nothing changed.` and exits with 0. Each failure prints one line and exits with 1:

| Case | Output |
|---|---|
| Unknown ledger | `No ledger "<name>" on this site. Ledgers: books, budget, us-books.` |
| `--book` missing | `walde ledger <command> needs --book <book>.` |
| Unknown book | `No book "<id>" in ledger "<name>".` (entries, lines, trial balance, audit) |
| Unknown account | `No account "<code>" in book "<book>" of chart "<chart>".` |
| Refused post or reversal | `Entry refused: <reason>: <message>`, such as `Entry refused: currency-mismatch: line 2, account 4000 is in USD, the line is in EUR.` The reasons: `unbalanced`, `line-count`, `invalid-entry`, `metadata-too-large`, `unknown-account`, `account-deactivated`, `currency-mismatch`, `idempotency-conflict` (the id was posted with other values), `already-reversed`, `not-reversible`, `entry-not-found` |
| Audit discrepancy | one line per account with its stored and summed totals, then `<n> discrepancies in book <book>.` |
| Missing permission | the refused `dev.ledger.read` or `dev.ledger.post` action |

## User pools and users

`walde user-pool list [--site-id <siteId>] [--target <stageName>] [--local]` prints the user pools of a deployed site, or with `--local` the pools declared under `dev/cloud/src/user-pools`, with name, default flag, self sign-up mode, groups, and termination protection.

Every `walde user` subcommand targets one pool through `--pool <name>` (default: the site's or the workspace's default pool), and either a deployed site through `--site-id` or `--target`, or the local pools of `walde dev` through `--local`. `--local` needs neither a login nor a running `walde dev`, and it cannot be combined with `--site-id` or `--target`. No subcommand accepts a password. Every subcommand except `create` and `list` identifies the user with exactly one of `--email <email>` or `--id <id>`.

| Command | Options | What it does |
|---|---|---|
| `walde user create` | `--email <email>`, `--name <name>`, `--group <name>` (repeatable), `--attribute <name=value>` (repeatable) | Invites the user with a verified email and emails a temporary password; with `--local` it prints the password. Every custom attribute the pool requires must be passed with `--attribute`. |
| `walde user list` | target and `--pool` only | Prints `EMAIL`, `ID`, `STATUS`, `ENABLED`, and `CREATED` for every user of the pool. |
| `walde user add-group` | `--group <name>` | Adds the user to a declared group. |
| `walde user remove-group` | `--group <name>` | Removes the user from a group. |
| `walde user disable` | | Disables the user so they cannot sign in. |
| `walde user enable` | | Re-enables a disabled user. |
| `walde user reset-password` | | Requires a password reset and emails a reset code; with `--local` it prints the six-digit code. |
| `walde user delete` | `--confirm` | Permanently deletes the user, asking for confirmation unless `--confirm` is passed. |

## Environment variables and secrets

`walde env list [--site-id <siteId>] [--target <stageName>]` prints the variables and secrets declared by the site's tasks, their values (masked for secrets), which tasks use each entry, the environment's byte size against the 4 KB limit, and the propagation state.

`walde env set <NAME> [VALUE] [--from-stdin] [--wait <seconds>] [--site-id <siteId>] [--target <stageName>]` sets or replaces the value of a declared entry. A secret refuses a positional `VALUE`, so it never enters shell history: it opens a hidden prompt, or reads standard input with `--from-stdin`. `--wait` polls until the change reaches the deployed tasks or fails.

`walde env delete <NAME> [--confirm] [--wait <seconds>] [--site-id <siteId>] [--target <stageName>]` clears the configured value and keeps the declaration, asking for confirmation unless `--confirm` is passed.

`walde env propagate [--wait <seconds>] [--site-id <siteId>] [--target <stageName>]` triggers the propagation of the saved environment to the deployed tasks again.

`walde env rotate-key [--confirm] [--wait <seconds>] [--site-id <siteId>] [--target <stageName>]` rotates the site's secret encryption key, re-encrypts every secret under the new key, and propagates the result, asking for confirmation unless `--confirm` is passed.

## Content and assets

Content and assets are managed in the hub by preference: editors write posts, upload article images, and publish from the browser, so nothing about content needs to live in the project repository. The commands below are the automation path, for pipelines and scripted flows. An asset is an image that belongs to a piece of content; static files and images that are part of the UI are not assets and belong inside `dev/ui`, carried by the frontend bundle. Every command that changes content or assets invalidates the CDN cache afterwards unless `--no-cache-invalidation` is passed.

`walde content list --site-id <siteId>` lists the site's content with ID, key, name, and state. Soft-deleted posts are not listed. The listing is eventually consistent: a post published a moment ago can be missing until the index catches up.

`walde content push <file>` publishes one markdown post whose YAML frontmatter carries `name`, `title`, and `description`; `walde content push --all <folder>` publishes every post of a folder, which must be given. `walde content publish --key <key> --name <name> (--body <text> | --body-file <path>) [--metadata <name=value>...]` publishes one post inline. The key is the post's stable identity: publishing an existing key creates a new version of that post, while the key of a soft-deleted post creates a new post. Because the key is matched against the eventually consistent listing, wait until a first publish is listed before publishing the same key again. All three accept `--site-id`, `--target`, `--locale`, and `--no-cache-invalidation`.

The publishing language comes from `--locale <code>`, otherwise from the site's primary language, otherwise `en-us`; each command prints one `Publishing locale:` line naming the source. When the site's language cannot be read, the command still publishes in `en-us` and warns.

```text
$ walde content push content/catalogo.md
Publishing locale: it-it (the site's primary language)
✓ content/catalogo.md
```

`walde content push-custom <file> --locale <code>` publishes one post of a custom format from a JSON document with the members `formatId`, `key`, `name`, and `fields` (an object keyed by field identifier). `--locale` is required here. Field values follow their type: strings for `string`, `text`, `markdown`, `date` (`YYYY-MM-DD`), and `select`; a number for `number`; the `assets/...` key for `image` and `file`; a content ID (or `''`) for `reference`; an array of content IDs for `referenceList`. An omitted field takes its default. The CLI checks the document's shape before any network call; the platform's rejections (an unknown field, a value outside the options, a reference to missing content) print as `✗ Error: ...` with exit code 1.

```text
$ walde content push-custom ./catalogo-vb-2026.json --locale it-it
Publishing locale: it-it (--locale)
✓ Published content 'catalogo/vb-electric/listino-1-2026' (id: 0jxfjz4zljxzqfdl4wtt8)
```

`walde content delete <contentId>` soft-deletes a post: it leaves the site and every listing, and its versions are kept. `walde content restore <contentId>` publishes it again with the latest version of every locale. Both accept `--site-id`, `--target`, and `--no-cache-invalidation`.

`walde asset push <file> [--key <key>]` uploads one asset; without `--key`, the key is the file name. `walde asset push --all --path <directory>` uploads every file of a directory. Uploaded assets are served from `/_walde/assets/<key>` on the site origin. `walde asset list` prints the site's assets with key, size, and last-modified date; reference an asset from components only when its key appears in this list. `walde asset rename <oldKey> <newKey>` moves an asset to a new key (lowercase URL-safe path segments, same extension) and keeps its bytes, so references to the old path break. `walde asset delete <key> [--confirm]` deletes the asset's bytes and its manifest entry; for a key the site does not hold, it says there is nothing to delete and exits with 0. All asset commands accept `--site-id` and `--target`.

## Custom formats

A custom format is a named, ordered list of typed fields that a project's posts can follow. Every `walde format` subcommand resolves the project from `--project <projectId>`, then from the `projectId` of the current directory's `walde.json`, and fails when neither is available. Posts of a custom format are published from the hub, the SDK, or `walde content push-custom`.

`walde format list [--project <projectId>]` prints the format IDs, names, field counts, and last-updated dates.

`walde format create [--project <projectId>] [--name <name>] [--field <spec>]...` creates a format. With `--name` and at least one `--field` the command runs without prompts; otherwise it prompts for whatever is missing. A field spec is `label:type:default`. The label is free text (`Serving Size`), and the platform derives the field's camelCase identifier from it, which the command prints. The type is one of `string`, `text`, `markdown`, `date`, `number`, `image`, `file`, `select=<option>|<option>...`, `reference=<formatId>`, or `referenceList=<formatId>`. The default is optional: without it, `number` defaults to `0`, `referenceList` to `[]`, and every other type to the empty string. A `select` default names one of its options, and a reference default must be empty.

```text
$ walde format create --name Brand --field 'Name:string:' --field 'Region:select=Lazio|Umbria:Lazio'
✓ Format created: Brand (e5jrdtqzo5as44zrr3s95)
  Name    string              identifier: name
  Region  select (2 options)  identifier: region
```

The spec splits on every colon, so a label, default, or option that contains a colon, and a field description, can only be entered through the interactive flow. The CLI validates the definition before sending it: a name of 1 to 60 characters other than `Post`, labels of at most 60 characters with distinct identifiers, 1 to 50 distinct options of at most 60 characters for `select`, and 1 to 20 fields.

`walde format edit <formatId> [--project <projectId>] [--name <name>] [--field <spec>]...` replaces the format's name and its whole field set: fields not re-entered are dropped. Published posts are untouched; the next edit of a post validates against the new definition.

`walde format delete <formatId> [--project <projectId>] [--confirm]` deletes a format. The platform refuses while a post uses the format or another format references it, and the command prints the referencing posts (up to ten content IDs) or the referencing field.

## Briefs

A brief is the living specification of a change to a project. It moves through the states `DRAFT`, `INTENT_DEFINED`, `TECH_SPEC_DEFINED`, `IMPLEMENTING`, then `IMPLEMENTED` or `FAILED`, and can be `ARCHIVED` from any state. Commands that take `--project` default to the `projectId` of the current `walde.json`, and every writing command accepts `--author <name>`.

`walde brief create [--title <title>] [--intent <content>] [--project <projectId>]` creates a brief in `INTENT_DEFINED`, prompting for what is missing. `walde brief list [--project <projectId>]`, `walde brief show <briefId>`, and `walde brief events <briefId>` read briefs and their event history.

`walde brief set-sections <briefId>` sets sections through `--intent`, `--naming-conventions`, `--contracts`, `--architecture`, `--approach`, `--appendix`, and `--design-decisions`, each with a `-file <path>` variant that wins when both are given; without any of them it prompts for the sections the brief's state still allows. `INTENT_DEFINED` locks the intent; `TECH_SPEC_DEFINED` leaves only the appendix and design decisions editable; the later states lock every section.

`walde brief implement`, `walde brief mark-implemented`, `walde brief fail [--reason <text>]`, and `walde brief archive` move a brief to the next state. `walde brief comment add <briefId> <content>` appends a comment, and `walde brief event append <briefId>` appends a raw event, from flags or from a JSON file with `--file <path>`.

## Knowledge base

`walde kb search <query> [--limit <n>] [--project <projectId>]` searches the project's knowledge base and prints each matching passage with its relevance score and the identifier of its source object. `walde kb fetch <id> [--version <version>] [--project <projectId>]` prints that whole object, at its latest version unless `--version` is given.

## Reading a deployed site

`walde frontend content --url <siteUrl> (--id <id> | --name <name> | --key <key>) [--locale <code>]` fetches one rendered content item from a site's public content endpoint (locale default `en-us`). `walde frontend manifest list --url <siteUrl>` prints the site's public content manifest. Both show what a deployed site serves, without credentials.

## Raw API access

`walde curl [options] <path>` sends an authenticated request to the Walde API with the stored credentials: `-X, --request <method>` selects the HTTP method (default `GET`), `-d, --data <json>` sends a body, and `-H, --header <"Key: Value">` adds a header, repeatable. Example: `walde curl /v1/sites`.

`walde ws connect` opens an authenticated connection to the Walde WebSocket API and sends each typed line as a chat message, printing the replies.
