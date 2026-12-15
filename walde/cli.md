# walde CLI reference

Command reference for builder workflows. The binary is `walde`. Every command exits with code 0 on success and 1 on any failure (a validation, authentication, API, or system error); declining a confirmation prompt exits with 0. Commands that act on a site resolve it the same way: `--site-id <siteId>` wins; otherwise `--target <stageName>` selects a stage of the project in the nearest `walde.json`, and the default stage is `prod`.

## Environments and credentials

By default the CLI talks to the Walde platform with no configuration. Every command accepts the global `--stage <name>` option, which selects a named configuration: the CLI reads `walde.<name>.json` from the workspace or from `~/.walde/`, and keeps the credentials of that configuration apart, in `~/.walde/credentials.<name>.json`. Customers do not need it unless Walde gives them a stage name.

`walde login [--user <email>]` authenticates interactively with email and password and stores the tokens in `~/.walde/credentials.json`. `walde credentials get` prints the stored access, refresh, and ID tokens; `walde credentials get-token` prints only the ID token, ready for a script; `walde credentials refresh` exchanges the refresh token for fresh tokens. A credentials file written by the Walde platform inside an agent container (marked `"kind": "run"`) holds a self-refreshing run token: commands renew it through the platform when it nears expiry, so `walde` keeps working for the container's whole lifetime. Never run `walde login` against such a file.

## Project management

`walde project create [--name <name>] [--site-id <siteId>] [--create-site <name>] [--region <region>]` creates a project and prints its ID. `--site-id` reuses an existing site for the `prod` stage; `--create-site` provisions a new one, in the region given with `--region`.

`walde project list` prints every project the account can access, with ID, name, state, and stages.

`walde project delete <project-id> [--confirm]` deletes a project and its resources, asking for confirmation unless `--confirm` is passed.

## Workspace management

`walde init [<project-id>] [--path <path>]` initialises a workspace as described in the getting-started file of this skill. With a project ID it seeds a minimal `walde.json` and scaffolds the workspace; without one it expects an existing `walde.json` that already carries a `projectId`.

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

`walde site delete [--id <id>] [--name <name>] [--confirm] [--wait <timeout-seconds>]` deletes a site and its resources. The platform refuses while any store or user pool of the site has termination protection enabled: the command prints the refusal, which starts with `site/protected-resources:`, lists every protected store and user pool, and names the steps that lift the protection. Once the delete is accepted, the site's stores and user pools leave with it.

Every site command that takes `--id` and `--name` shows an interactive site selection when neither is given.

## Deployment

`walde push [--target <stageName>] [--site-id <siteId>] [--no-cache-invalidation]` runs the full build-and-deploy cycle described in the getting-started file of this skill. When `dev/cloud/package.json` exists, it first installs the cloud package dependencies, syncs the user pool registries, and type-checks the cloud code; then it builds the UI, uploads it, invalidates the CDN cache, and pushes the cloud code. A failed step stops the push before anything uploads, and a failed build or install prints the tail of the failing command's output.

The type check makes two passes over `dev/cloud`. The first finds store access written for an earlier SDK release and prints each line as `dev/cloud/src/<file>:<line>: <instruction>`, with the exact replacement to write. The second runs the cloud package's own TypeScript compiler, which must be a devDependency of `dev/cloud`, with `dev/cloud/tsconfig.json`. The compiler is also what refuses a store operation that the handler's `permissions` do not grant:

```text
$ walde push
✗ Type-checking cloud code... The cloud code does not type-check, so nothing was deployed.
  dev/cloud/src/tasks/cleanup.ts(14,30): error TS2684: ... missing permission: add .grant().write() for this store to readonly permissions
```

When a store's current schema uses constructs that cannot export to JSON Schema (such as `.transform()` or `z.date()`), the push succeeds and prints one warning per affected store. When the project declares user pools, the push prints the `Auth summary (<defaultPool>):` below the cloud code step.

`walde ui push [--path <directory>] [--site-id <siteId>] [--target <stageName>] [--no-cache-invalidation]` uploads the built UI files from a directory, defaulting to the one configured in `walde.json`, and invalidates the CDN cache.

`walde cloud push [--site-id <siteId>] [--target <stageName>] [--path <cloudSrcDir>]` deploys only the cloud code: it installs the cloud package dependencies, syncs the user pool registries, type-checks, and pushes `tasks/`, legacy `apis/`, `stores/`, and `user-pools/` from the cloud source directory (default `dev/cloud/src`; a missing directory means none). The push returns once the platform accepts the deploy, which then runs asynchronously. A deploy the platform refuses (a protected store removed, a changed partition key, a name that collides with a table the platform did not create) changes nothing and records `STORE_DEPLOY_REFUSED` with its reason in the site's events; fix the declaration and push again.

`walde cloud api push [--site-id <siteId>] [--target <stageName>] [--path <directory>]` is the legacy alias for `walde cloud push`. With `--path`, it deploys that single handler directory together with its sibling `stores` and `user-pools` directories.

`walde cache invalidate [--site-id <siteId>] [--target <stageName>]` invalidates the CDN cache for a site without deploying anything.

## Cloud code scaffolding

`walde task create --name <Name> --kind <kind> [--target-path <path>]` scaffolds a new task in `dev/cloud/src/tasks/` (only `--kind api` is supported today), along with its contracts file under `dev/cloud/src/contracts/` and an entry in `dev/ui/types/walde-cloud-api/index.d.ts`. `--name` takes the PascalCase class name (`ContactForm`); the kebab-case file name and camelCase registry key derive from it. The command also adds `zod` to `dev/cloud/package.json` when missing.

`walde api create --name <Name> [--target-path <path>]` is the legacy alias for `walde task create --kind api`. It writes to `dev/cloud/src/apis/` when `apis/` exists and `tasks/` does not, otherwise to `dev/cloud/src/tasks/`. See the backend file of this skill for what the scaffold contains.

`walde store create --name <Name> [--target-path <path>]` scaffolds a document store at `dev/cloud/src/stores/<kebab-name>.ts` with default settings (termination protection enabled, partition key `id`, any document shape). `--name` takes the PascalCase name with or without the `Store` suffix (`Leads` and `LeadsStore` both create `leads.ts` exporting `LeadsStore`); the command refuses to overwrite an existing file. The next `walde push` creates the store's table. See the backend file of this skill for store settings, schema versions, and handler grants.

`walde user-pool create --name <Name> [--default] [--target-path <path>]` scaffolds a user pool at `dev/cloud/src/user-pools/<kebab-name>.ts` and updates both generated user pool registries (`dev/cloud/src/walde-user-pool-registry.ts` and the user pools block of `dev/ui/types/walde-cloud-api/index.d.ts`). `--name` accepts the PascalCase name with or without the `UserPool` suffix; `--default` marks the new pool as the default one. The command refuses to overwrite an existing file and never edits other pool files.

## Stores

`walde store list [--site-id <siteId>] [--target <stageName>]` prints the site's deployed stores with partition key, approximate document count, termination protection, and current schema version.

`walde store scan <store> [--limit <n>] [--cursor <cursor>] [--search <text>] [--json] [--site-id <siteId>] [--target <stageName>]` lists a page of documents (default 50, maximum 100) as a table led by the partition key, and prints the `--cursor` command for the next page when more documents remain. `--search` filters top-level string attributes case-insensitively; `--json` prints `{ "items": [...], "nextCursor": "..." }`.

`walde store get <store> --key <key> [--site-id <siteId>] [--target <stageName>]` prints one document as indented JSON, given the value of its partition key; it exits with 1 when the key or the store does not exist.

`walde store put <store> --file <path> [--site-id <siteId>] [--target <stageName>]` creates or replaces a document from a JSON file holding the full document, partition key included. The platform validates it against the store's current schema, stamps `schemaVersion`, and lists one issue per line on rejection.

`walde store delete <store> --key <key> [--confirm] [--site-id <siteId>] [--target <stageName>]` permanently deletes a document, asking for confirmation unless `--confirm` is passed. Deleting a missing key succeeds.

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

`walde asset push <file> [--key <key>]` uploads one asset; without `--key`, the key is the file name. `walde asset push --all --path <directory>` uploads every file of a directory. Uploaded assets are served from `/_walde/assets/<key>` on the site origin. `walde asset list` prints the site's assets with key, size, and last-modified date; reference an asset from components only when its key appears in this list. `walde asset rename <oldKey> <newKey>` moves an asset to a new key (lowercase URL-safe path segments, same extension) and keeps its bytes, so references to the old path break. `walde asset delete <key> [--confirm]` deletes the asset's bytes and its manifest entry. All asset commands accept `--site-id` and `--target`.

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
