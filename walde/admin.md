# Admin SDK

How Node scripts and custom tools manage sites, content, assets, cloud code, and site configuration through the admin side of `@walde.ai/sdk`. The CLI runs on the same chains, so anything a `walde` command does, a script can do too.

## Creating the admin client

`MakeWaldeAdmin` comes from `@walde.ai/sdk/node`. It needs one thing, a credentials provider: an object with `retrieve()`, which returns the signed-in user's `Credentials`, and `save(credentials)`, which stores refreshed ones. `walde login` writes the tokens to `~/.walde/credentials.json` (`credentials.<stage>.json` with `--stage`), so a script run by a logged-in user can read them from there:

```typescript
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Credentials, MakeWaldeAdmin } from '@walde.ai/sdk/node';
import type { CredentialsProvider } from '@walde.ai/sdk/node';

const file = join(homedir(), '.walde', 'credentials.json');

const credentialsProvider: CredentialsProvider = {
  async retrieve() {
    const { accessToken, refreshToken, idToken } = JSON.parse(readFileSync(file, 'utf-8'));
    return new Credentials(accessToken, refreshToken, idToken);
  },
  async save(credentials) {
    writeFileSync(file, JSON.stringify(credentials, null, 2));
  },
};

const admin = MakeWaldeAdmin({ credentialsProvider });
```

Every other field is optional. Without them the client reaches the same environment the CLI reaches without `--stage`: values come, in order, from the arguments, from a `walde.json` found walking up from the current directory, from `~/.walde/walde.json`, and from the SDK's built-in defaults. Pass `stage: 'staging'` to read `walde.staging.json` files instead, or pass `endpoint`, `wsEndpoint`, `clientId`, and `region` explicitly.

The client refreshes the ID token on its own whenever it has five minutes or less left, through the refresh token, and hands the new tokens to `save`. `admin.credentials().get()` resolves to the current (refreshed if needed) `Credentials`, `admin.credentials().getToken()` to the ID token alone, and `admin.credentials().refresh()` forces a refresh. When one of them fails, `unwrapErr()` is a text, and after `isErr()` the result also has a `code`: `refresh-token-refused` when the sign-in is over and only a new one helps, `no-credentials` when nothing is stored, and `other` for everything else, such as a network that is down. Never log in on behalf of the user: they run `walde login` themselves.

A browser application uses `MakeWaldeAdmin` from `@walde.ai/sdk/browser-admin` instead. It requires all of `credentialsProvider`, `endpoint`, `wsEndpoint`, `clientId`, `region`, and `userPoolId`, and offers the read and configuration chains (sites, projects, formats, stores, environment) but no file-system operations: uploads, folder pushes, and downloads exist only on the Node client.

## Results and errors

Every chain ends in `.resolve()`, which never throws and returns a `Result`: check `isOk()` / `isErr()`, then `unwrap()` or `unwrapErr()`. Admin chains usually carry the server's message as the error, so print it verbatim. Navigation steps such as `admin.site({ id })` or `admin.site({ id }).environment()` only build the chain; resolving one directly is an error.

```typescript
const result = await admin.site({ id: siteId }).get().resolve();
if (result.isErr()) {
  console.error(result.unwrapErr());
} else {
  console.log(result.unwrap().state);
}
```

## Sites

```typescript
const created = (await admin.sites().create({ name: 'my-site', region: 'eu-central-1', defaultLocale: 'it-it' }).resolve()).unwrap();
const site = (await admin.site({ id: created.id }).ready({ timeoutMs: 300_000 }).resolve()).unwrap();
const sites = (await admin.sites().list().resolve()).unwrap();
```

Creation is asynchronous: `create()` returns at once with the site in `UPDATE_REQUESTED`, and `ready({ timeoutMs })` polls with growing intervals until the site settles, answering an error when it reaches `ERROR` or the time runs out. `ready()` is the one wait for every site operation, deletion included: after `site({ id }).delete()` it waits for `DELETED`. When somebody deletes the site while you wait for its setup, `ready()` answers the site in `DELETED`, so check `state` before you use it. A site's `url` and `defaultLocale` are `Option` values: test them with `isSome()`.

`site({ id }).setDefaultLocale('it-it')` declares the primary language of a site that is `UPDATED`; it can be changed, never cleared. `site({ id }).addCustomDomain('www.example.com')` starts a custom domain, and once its DNS records are in place `site({ id }).associateCertificates()` checks and attaches its certificate, answering per domain whether it is `associated` and a `reason` (`associated-now`, `certificate-not-ready`, `certificate-not-found`, or `distribution-not-found`).

Every locale code the platform accepts is in `LOCALE_CATALOGUE`, exported with the `Locale` type, the `isLocale(value)` guard, and `localeLabel(entry)`, which renders `Italiano · it-it`.

`admin.projects().list()` lists the tenant's projects with their stages, and `admin.project({ id }).get()` reads one.

## Content

`content.md` covers the unified publish (`admin.contentRepo.publishContent`) and `setCustomContent`. Native posts also have key-based helpers on the site chain:

```typescript
await admin.site({ id: siteId }).setContent({
  key: 'home/main',
  name: 'Home page',
  metadata: { title: 'Luminarie Palmiro' },
  body: '# Hello',
  locale: 'it-it',
}).resolve();

await admin.site({ id: siteId }).setContentFromFile({ path: markdownFilePath, locale: 'it-it' }).resolve();
await admin.site({ id: siteId }).uploadContentsFromFolder({ path: 'content', locale: 'it-it' }).resolve();
```

`setContent` publishes a native post and supersedes the previous version when the key already exists, so a script never handles content ids. Without `locale` the SDK publishes in `en-us`, whatever the site's primary language; pass the locale every time. `admin.site({ id }).contents().list()` lists the site's posts.

`admin.contentRepo.delete(siteId, { contentId })` soft-deletes a post: it leaves the site and every listing, and `admin.contentRepo.restore(siteId, { contentId })` puts it back by re-rendering its latest version in every locale. Publishing the key of a deleted post with `setContent` creates a new post. These two methods, like `publishContent`, return promises that reject with the server's message instead of a `Result`.

### Formats

A project's custom post formats are managed through `admin.formats({ projectId })`:

```typescript
const formats = admin.formats({ projectId });
const recipe = (await formats.create({
  name: 'Recipe',
  fields: [
    { friendlyName: 'Title', type: 'string', defaultValue: 'Untitled recipe' },
    { friendlyName: 'Servings', description: 'How many it serves', type: 'number', defaultValue: 4 },
    { friendlyName: 'Course', type: 'select', options: ['Starter', 'Main', 'Dessert'], defaultValue: '' },
  ],
}).resolve()).unwrap();

const all = (await formats.list().resolve()).unwrap();
await formats.edit({ formatId: recipe.id, name: 'Recipe', fields: [/* the full new field list */] }).resolve();
await formats.delete({ formatId: recipe.id }).resolve();
```

A field carries `friendlyName`, `type`, `defaultValue`, and an optional `description`; a `reference` or `referenceList` field also names `referenceFormatId`, and a `select` field lists `options`. The server derives each field's camelCase `name` from its label. `edit` replaces the name and the whole field list. `list()` returns the custom formats in creation order, never the native one. The rules (field types, defaults, references) are in `content.md`; the server enforces them and a refusal arrives as the error message.

## Assets, UI, and cache

```typescript
const asset = admin.site({ id: siteId }).asset({ key: 'images/logo.png' });
await asset.upload({ path: './logo.png' }).resolve();
await asset.rename({ to: 'images/brand-logo.png' }).resolve();
await admin.site({ id: siteId }).asset({ key: 'images/brand-logo.png' }).delete().resolve();
await admin.site({ id: siteId }).uploadAssetsFromFolder({ path: './assets' }).resolve();

const manifest = (await admin.site({ id: siteId }).assets().resolve()).unwrap(); // { entries, basePath }

await admin.site({ id: siteId }).uploadUiFromFolder({ path: './dev/ui/dist', workspaceRoot: '.' }).resolve();
const { invalidationId } = (await admin.site({ id: siteId }).invalidateCache().resolve()).unwrap();
```

`uploadUiFromFolder` leaves out names that start with a dot (but not `.well-known`), `node_modules` beside a `package.json`, and links that lead to one of these or out of `workspaceRoot`, the folder of the project; without `workspaceRoot` no link may leave the uploaded folder. Pass `onLeftOut: (paths) => ...` to hear of what is left out. It errs for a folder without a file to publish. `uploadUiFromFolder` and `uploadAssetsFromFolder` err with a `WaldeUploadError` when files did not arrive, also when you pass `onProgress`: `failures` holds each file's `path` and `error`, `heldBack` the UI pages that were not sent because of them, and `siteState` says what the site shows now. Upload the folder again to complete it.

`asset({ key }).upload(...)` takes the content type from the file extension and records the asset in the asset manifest; `rename` and `delete` update the manifest the same way. Uploads and UI pushes do not invalidate the CDN cache: call `invalidateCache()` afterwards, as `walde push` does. The asset chain also answers a PDF's preview addresses with `previews()` and `preview({ box })`, as `frontend.md` describes for the browser.

## Cloud code

`walde push` deploys cloud code through this chain, which a script can call directly:

```typescript
const pushed = await admin.site({ id: siteId }).cloud().tasks().directories({
  tasks: ['dev/cloud/src/tasks'],
  stores: 'dev/cloud/src/stores',
  userPools: 'dev/cloud/src/user-pools',
}).push().resolve();
```

`stores` and `userPools` are required; a directory that does not exist means none. The push reads every store, user pool, and task first, so a file that breaks a rule stops it before anything uploads. It waits until the platform has applied the deploy, usually 10 to 30 seconds, and errs with `WaldeCloudDeployError` when the deploy is refused or fails (its `outcome`, `reason`, and `deployId` say which and why). The result carries `deployId`, `deployState` (`completed`, or `unconfirmed` on a platform version that cannot report the outcome), `changes` (the counts of tasks, stores, and user pools the deploy changed), `containerWarnings` (what the platform says about the containers of the account, usually empty), `warnings` (for example a store schema JSON Schema cannot fully express), `unconfiguredRequired` (required environment entries with no value yet), `unconfiguredRequiredEntries` (the same entries, each with `kind` and `usedBy`, the tasks that need it), and `authSummary`. `unconfiguredRequiredEntriesOf(environment)` answers the same list from a `site({ id }).environment().get()` read. Use `.file({ path, stores, userPools })` in place of `.directories(...)` to push one task.

A site's deploys can be read later, as `walde cloud deploy list` and `status` do:

```typescript
const deploys = (await admin.site({ id: siteId }).deploys().list({ limit: 5 }).resolve()).unwrap();
for (const deploy of deploys) {
  console.log(deploy.deployId, deploy.state, deploy.changes ? renderCloudDeployChanges(deploy.changes) : deploy.message);
}
const one = (await admin.site({ id: siteId }).deploy({ deployId: deploys[0].deployId }).status().resolve()).unwrap();
```

`list` takes a `limit` from 1 to 50 and answers the newest deploys first; each row's `state` is `pending`, `completed`, `refused`, or `failed`, with `requestedAt`, `finishedAt`, and the failure's `stage`, `reason`, and `message`. `status` answers the same fields, or the state `unconfirmed` on a platform version that cannot report them. `renderCloudDeployChanges` is exported from `@walde.ai/sdk`.

A version of a task or an agent that does harm can be kept from the steps of [workflows](backend.md#stopping-a-version-that-does-harm). The runs that reach it are paused, and `cases()` finds and continues them:

```typescript
const site = admin.site({ id: siteId });
const version = { kind: 'task', name: 'create-order', version: 7 } as const;
await site.cloud().versions().block({ ...version, reason: 'Creates each order twice' }).resolve();

let cursor = '';
do {
  const page = (await site.cases().releaseBlocked({ version, mode: 'move', cursor }).resolve()).unwrap();
  page.items.forEach((run) => console.log(run.case.reference, run.outcome, run.message));
  cursor = page.nextCursor;
} while (cursor !== '');
```

`versions()` also has `list({ name, blocked: true })`, whose items hold the `state` of a version and its `block`, and `unblock(version)`. `cases().blocked({ version })` lists the paused runs. `releaseBlocked` takes the mode `move`, to the current version of the workflow, or `resume`, which works after an `unblock`. Each run answers `moved`, `resumed`, or `held` with a `code` and a `message`; one that somebody else is changing is left out. Blocking is in the Node entry of the SDK alone.

## Deploy history

Every deployment of a project stage is recorded: a push to `main`, which resets every stage branch to it, the project's first deploy, and a restore. These chains read that history and deploy any recorded commit to any stage, as `walde deploy` does:

```typescript
const project = admin.project({ id: projectId });
const page = (await project.changes().list({ limit: 20 }).resolve()).unwrap();
for (const change of page.changes) {
  console.log(change.changeId.slice(0, 7), change.title, change.deployments.prod?.state ?? 'never deployed');
}
const change = (await project.change({ changeId: 'c0d4e77' }).get().resolve()).unwrap();

const deployed = await project.stage({ name: 'prod' }).deploy({ changeId: change.changeId }).resolve();
if (deployed.isErr()) {
  console.error(deployed.unwrapErr().message); // a WaldeDeployError: outcome refused, failed, or unknown
}
const live = (await project.stage({ name: 'prod' }).deployment().status().resolve()).unwrap();
```

`changes().list({ limit, before })` answers `stages`, `changes` newest first, `total`, and `nextBefore` (pass it as `before` for the next page, `null` on the last). A change carries `changeId`, `title`, `message`, `author`, `createdAt`, and `deployments`, keyed by stage and absent for a stage the change never went to: `{ state: 'completed', deploymentId, deployedAt, live }`, where `live` marks what the stage shows now, `{ state: 'failed', deploymentId, requestedAt, reason, message }`, or `{ state: 'in-progress', deploymentId, requestedAt }`. `change({ changeId })` takes 4 to 40 hexadecimal characters of the commit id.

`stage({ name }).deploy({ changeId })` builds and deploys that commit to the stage's site; the stage's branch does not move, so the next push to `main` resets the branch and deploys it again. `resolve()` waits for the outcome, reading it every five seconds, and answers the completed deployment; `start()` answers as soon as the platform accepts it, in the state `in-progress`. Both err with `WaldeDeployError`, whose `outcome` is `refused` (the platform's message, such as `deploy/busy` while the stage has a deployment in progress), `failed` (with `deploymentId` and `reason`), or `unknown` (the deployment could not be read three times in a row). Starting a deployment needs a root user or an agent's run token; `member` users are refused.

`stage({ name }).deployment()` reads what the stage shows now (an error starting `deploy/nothing-live` when the stage has no live deployment, also for a project on a site already in use, until its first push or restore), `deployment({ deploymentId })` one deployment, and `deployments().list({ limit, before })` the stage's deployments newest first. A deployment carries `deploymentId`, `stageName`, `siteId`, `changeId`, `title`, `trigger` (`push`, `initial`, or `restore`), `state`, and `requestedAt`; a finished one adds `finishedAt`, `ui` (`published`, `not-published`, or `unknown`), and `cloudDeployId` (`null` when it pushed no cloud code, else readable through `site({ id }).deploy({ deployId }).status()`), and a failed one `reason` and `message`. A deployment still in progress 75 minutes after its request reads as failed with the reason `no-outcome`. `limit` takes 1 to 50. `project({ id }).stage` keeps its `add`, `update`, and `remove` members for editing stages.

## Stores, user pools, and the environment

The store browser chain, `admin.site({ id }).stores()`, is described in `backend.md` under "Browsing and editing from the admin SDK".

The file store chain, `admin.site({ id }).files()`, lists a site's file stores and reaches one by name, gated by the `dev.files.list`, `dev.files.read`, and `dev.files.write` permissions and never by handler grants:

```typescript
const stores = (await admin.site({ id: siteId }).files().list().resolve()).unwrap();   // [{ name, access, accept, maxSizeBytes, terminationProtection }]
const contracts = admin.site({ id: siteId }).files().store({ name: 'contracts' });
const page = (await contracts.list({ prefix: 'acme/2026/' }).limit(100).resolve()).unwrap();   // { items: [{ path, size, modifiedAt }], nextCursor }
const file = (await contracts.get({ path: 'acme/2026/contract-42.pdf' }).resolve()).unwrap();   // Option<WaldeFile>
const target = (await contracts.download({ path: 'acme/2026/contract-42.pdf' }).resolve()).unwrap();   // { path, url, expiresAt }, five minutes
await contracts.put({ path: 'acme/2026/contract-43.pdf', file: './contract-43.pdf', contentType: 'application/pdf' }).resolve();   // node only
await contracts.download({ path: 'acme/2026/contract-42.pdf', destPath: './contract-42.pdf' }).resolve();   // node only
await contracts.delete({ path: 'acme/2026/contract-42.pdf' }).resolve();
```

A store name, a path, and a prefix are validated when the chain is built. `put` takes the content type as given and obeys the store's `accept` and size limit. A refusal resolves to the server's message, never a throw.

The feed list, `admin.site({ id }).feeds().list()`, answers who may listen to each feed of the deployed site. It is gated by the `dev.feeds.list` permission:

```typescript
const feeds = (await admin.site({ id: siteId }).feeds().list().resolve()).unwrap();   // [{ name: 'order-status', mode: 'required', pools: ['customers'], parameters: true, authorize: 'method' }]
```

`mode` is `public`, `optional`, or `required`, and `authorize` is `none`, `any-params`, or `method`. The admin SDK publishes no message and listens to none.

`admin.site({ id }).agents().list()` answers the agents of the site that people can talk with. It is gated by the `dev.agents.list` permission, and empty where such conversations are not available yet:

```typescript
const agents = (await admin.site({ id: siteId }).agents().list().resolve()).unwrap();   // [{ profile: 'support-chat', name: 'Support', description: 'Answers questions about orders.', handle: 'support', requiredValues: [] }]
```

An agent with `requiredValues` can be started only by code that gives those values.

The chart of accounts chain manages the accounts of one book, with the same results and `WaldeChartError` reasons as a handler (see `backend.md`, "Ledgers and charts of accounts"). It is gated by the `dev.chart.read` and `dev.chart.manage` permissions and returns properties as stored:

```typescript
const site = admin.site({ id: siteId });
const charts = (await site.charts().list().resolve()).unwrap();   // [{ name: 'italian-gaap', terminationProtection: true, ledgers: ['sales'] }, ...]
const accounts = site.chart({ name: 'italian-gaap' }).book({ id: 'acme-srl' });
await accounts.create({ code: '6100', name: 'Rent', type: 'expense', normalBalance: 'debit', currency: 'EUR', properties: {} }).resolve();
await accounts.account('6100').properties().patch({ reporting: { tags: ['opex'] } }).resolve();
const page = (await accounts.list().limit(50).resolve()).unwrap();   // { items, nextCursor }
```

`account(code)` also offers `get()` (an `Option`), `rename({ name })`, `properties().set(value)`, `deactivate()`, and `reactivate()`.

The ledger chain reads and posts a ledger's books, with the same results and `WaldeLedgerError` reasons as a handler (see `backend.md`, "Ledgers and charts of accounts"). It is gated by the `dev.ledger.read` and `dev.ledger.post` permissions, and records the signed-in user as the entry's `postedBy`. Run tokens cannot post:

```typescript
const ledgers = (await site.ledgers().list().resolve()).unwrap();   // [{ name: 'sales', chart: 'italian-gaap', books: 3, terminationProtection: true }]
const book = site.ledger({ name: 'sales' }).book({ id: 'acme-srl' });
await book.entries().post({ id: 'adj-2026-12', date: '2026-12-31', lines: [
  { account: '6100', currency: 'EUR', debit: 50000n },
  { account: '2400', currency: 'EUR', credit: 50000n },
], metadata: { reason: 'December rent accrual' } }).resolve();
await book.entries().reverse('adj-2026-12', { date: '2027-01-01' }).resolve();
const trial = (await book.trialBalance().resolve()).unwrap();
const audit = (await book.audit().resolve()).unwrap();   // { checked, discrepancies, nextCursor }
```

A book also offers `entries().get(id)` and `.list()`, `balance({ account })`, `balances({ accounts })`, and `lines({ account })`; `site.ledger({ name }).books().list()` pages the books. `audit()` folds each account's lines and compares them with its balance, 50 accounts per call; follow `cursor(nextCursor)` to the end.

`admin.site({ id }).userPools().resolve()` lists the site's deployed pools. `admin.site({ id }).userPool({ name: 'users' })` administers one pool's users without a handler, as `walde user` does:

```typescript
const pool = admin.site({ id: siteId }).userPool({ name: 'users' });
await pool.user({ email: 'ada@example.com' }).profile({ name: 'Ada Lovelace', language: 'en' }).groups('editor').create().resolve();
await pool.user({ email: 'ada@example.com' }).profile({ language: 'it' }).update().resolve();
await pool.user({ email: 'ada@example.com' }).group('admin').add().resolve();
await pool.user({ email: 'ada@example.com' }).disable().resolve();
const firstPage = (await pool.users().resolve()).unwrap();
```

The verbs are `create`, `update`, `group(name).add()` / `.remove()`, `disable`, `enable`, `resetPassword`, and `delete`; `users().cursor(c)` pages the listing. `update()` changes the name and [the language](backend.md#user-administration) that `profile` names and leaves the other one alone. It refuses groups and attributes, and a member of your account needs the permission "Edit site users" for it. As in handlers, no operation accepts a password.

`linkedAccounts()` links the WhatsApp or Telegram of a user, who then talks with [the agent that answers the pool](agents.md#let-your-customers-reach-it-from-their-phone):

```typescript
const accounts = pool.user({ email: 'ada@example.com' }).linkedAccounts();
const code = await accounts.createCode({ channel: 'telegram' }).resolve();   // send code.unwrap().url to the user
const linked = await accounts.list().resolve();                              // [{ id, channel, linkedAt, lastMessageAt }]
await accounts.unlink({ id: linked.unwrap()[0].id }).resolve();
```

The operations, their answers, and the refusals are those of [cloud code](backend.md#link-the-whatsapp-or-telegram-of-a-user). A member of your account needs the permission "Link WhatsApp and Telegram accounts" to create a code and to unlink, and "View site users" to list.

`admin.site({ id }).taskErrors().find({ errorId })` finds the failure behind a cloud-code error id from the last 30 days:

```typescript
const found = await admin.site({ id: siteId }).taskErrors().find({ errorId }).resolve();
if (found.isOk() && found.unwrap().isSome()) {
  const { taskName, outcome, errorMessage, errorStack } = found.unwrap().value;
}
```

It resolves `ok(some(error))` when a failure line carries the id, `ok(none())` when none does (a line takes a few seconds to become searchable, so retry shortly after the failure), and `err(message)` for an unknown site, a search that ran out of time (`task-error/search-incomplete:`), or a refused caller. An invalid id throws `WaldeValidationError` when the chain is built. A `misconfigured` outcome carries `reason`, with `errorName` and `errorStack` empty and `durationMs` 0. Results are never cached.

The site environment chain sets what handlers read through `WaldeEnv` (see `backend.md`, "Configuration and secrets"):

```typescript
const env = admin.site({ id: siteId }).environment();
await env.variable('SHIPPING_BASE_URL').set({ value: 'https://api.shipping.example' }).resolve();
await env.secret('SHIPPING_API_TOKEN').set({ value: token }).resolve();
await env.ready({ timeoutMs: 60_000 }).resolve();
const current = (await env.get().resolve()).unwrap();
await env.variable('SHIPPING_REGION').delete().resolve();
```

Saved values reach every Cloud API Lambda of the site on their own; `ready` waits until they have. `propagate()` pushes the current values again, and `rotateKey()` rotates the key that encrypts the site's secrets. Secret values are never returned by a read.

## Cases

Every run of a [workflow](backend.md#workflows) belongs to a case. `cases()` starts runs and finds cases, and `case(...)` works on one, by its number or its id. For a look by hand, the CLI has the [`walde case` commands](cli.md#cases).

```typescript
const cases = admin.site({ id: siteId }).cases();
const started = (await cases.startExecution({ workflow: 'handle-request', state: { message: 'My order arrived broken' } }).resolve()).unwrap();

let cursor = '';
do {
  const page = (await cases.list({ status: ['escalated', 'pending'], category: 'orders/', cursor }).resolve()).unwrap();
  page.items.forEach((entry) => console.log(entry.reference, entry.title, entry.status));
  cursor = page.nextCursor;
} while (cursor !== '');

const one = admin.site({ id: siteId }).case({ reference: started.case.reference });
await one.take().resolve();
await one.comment({ text: 'Called the customer', kind: 'decision' }).resolve();
await one.resolveAs({ resolution: 'completed', note: 'Refunded' }).resolve();
```

| Chain | What it does |
|---|---|
| `cases()` | `startExecution(...)`, `list(filters)`, `categories()`, `people()`, `workflows()`, `blocked({ version })`, `releaseBlocked({ version, mode })`, `deleteCustomer({ requester })`, `customerDeletion({ id })` |
| `case(...)` to read | `get()`, `events(...)`, `request()`, `files()`, `openFile({ id })`, `downloadFile({ id, destPath })`, `getLatestState()` |
| `case(...).execution()` | The latest run, or another by `{ id }`: `get()`, `attempts()`, `payload({ attemptId, part })`, `transitions()` |
| `case(...)` to change | `take()`, `assign({ user })`, `setStatus(...)`, `resolveAs(...)`, `reopen({ reason })`, `setTitle(...)`, `setCategory(...)`, `setTag(...)`, `removeTag(...)`, `edit([...])` |
| `case(...)` to delete it | `delete()` |
| `case(...)` to steer its run | `pauseExecution({ reason })`, `resumeExecution()`, `cancelExecution()`, `restoreExecution({ attemptId, latestSeq })`, `moveExecution({ latestSeq, resume })` |
| `case(...)` to add | `comment(...)`, `retractComment(...)`, `attachFile({ path })`, `startExecution(...)` for another run |

- **Lists.** The filters are `status`, `category`, `tags`, `workflow`, `assignee` (`'me'` or a user), and `requester`, and all that you give must match. A category that ends in `/` finds everything below it. A page can be short or empty and still have a `nextCursor`, so go on until it is `''`.
- **Following a case.** `events()` answers a `followCursor`. Send it back as `cursor` every few seconds, and drop the events whose id you have, because the last minute is repeated.
- **Files.** `downloadFile` saves a file at a path of your choice and never over an existing file. Do not build the path from the name of the file, because a stranger can have chosen it.
- **Starting safely.** Each `startExecution` makes a new `requestId`. Pass your own when the script can run again for the same request, and the second start answers the first run with `repeated: true`.
- **Steering a run.** `get()` of an execution answers `operations`: which of `pause`, `resume`, `cancel`, `restore`, and `move` the run takes now. A pause lets the step in progress finish and holds the run at the next one. A cancel ends the run at once and resolves the case as `cancelled`; to choose another outcome, call `resolveAs` instead, which cancels the run too. A restore takes the latest run back to before the step of an attempt, and this step and all later ones run again. Orders, messages, and other effects are not undone, and the steps get a new `event.id`. After a cancel or a restore, a container can work on for up to two minutes, and a function until it returns, also beside the restored step.
- **Acting on what a person saw.** `get()` of an execution also answers `latestSeq`, the number of the run's last event. Pass the one that you showed to a person to `restoreExecution`: when the run has changed since, or the request arrives a second time, nothing happens and the reason is `busy`. Read the run again and ask again, because the same number is refused each time. Without `latestSeq`, a repeated request can restore the run twice, with a second order or payment. `resolveAs` takes `activeExecutionId`, the id of the run that was active when you showed the case, or `null` when none was. When another run is active by then, it is not cancelled, and the reason is `execution-active`.
- **Moving a run.** `moveExecution` takes a paused run to the current version of its workflow, and `resume` says whether it goes on there. Pass the `latestSeq` that `execution().get()` answered when you looked at the run: if the run has changed since, the answer is `busy`, and you look again before you decide. A step whose retry was ahead, or a list with finished items, starts again from the beginning, so its effects can happen twice.
- **Deleting.** `delete()` takes a resolved case and answers its `id` and `reference`. Nobody finds the case from then on, and nothing brings it back. Its runs, comments, and files are removed within about two hours. On any other case it answers `not-resolved`.
- **Deleting a customer's data.** `cases().deleteCustomer({ requester })` deletes every case that one person has opened on the site, in any status, and cancels their active runs first. Nothing brings the cases back. It answers an `id` at once and goes on for about two hours; `cases().customerDeletion({ id })` answers `state`, `found`, and `deleted` for 12 months after the end, without saying whose cases they were.
  - `requester` is a user, or `{ external: '<identifier>' }` with the exact identifier that the start gave: `Anna@example.com` and `anna@example.com` are two people. Look first with `list({ requester })`.
  - It finds a case by who opened it and by nothing else. A person can also be named in the case of somebody else, in a comment, a file, or a tag: search for those cases and delete them one by one. Chats with an agent belong to no case and are not deleted.
- **Who may.** A member reads cases, comments, and takes back their own comments. Everything else needs a root user.

A refusal is a `WaldeCaseError` with a `reason`, such as `already-resolved` or `execution-active`. Read the case again after one of these, because somebody else changed it. Only `busy` is worth an immediate second try, and not after a `restoreExecution` or a `moveExecution` with `latestSeq`. An operation on a run answers a `WaldeWorkflowError`: `run-ended`, `already-paused`, `not-paused`, `run-active` when a restore needs a pause or a cancel first, `not-latest` when the case has a newer run, `version-deleted` when the code of that version is gone, or `busy` when the run has changed since the `latestSeq` that you passed, or others keep changing it. A move can also answer `step-in-progress`, `already-current`, `retired`, `upgrade-failed` when the state does not fit the newer version, `upgrade-unavailable` when your `upgrade` could not be reached, which is worth another try, or `definition-unreadable`. The versions answer `version-not-found`, `version-not-run-by-steps`, `version-already-blocked`, `version-not-blocked`, `invalid-reason`, and `version-blocked` for a `resume` while the block stands. `startExecution` can also answer one: `not-found`, `retired`, `outdated-sdk` when the project must update `@walde.ai/sdk` and push again, `invalid-state` with the `issues` of the state, `state-too-large`, `request-reused`, or `too-many-starts`, which passes after a minute.

## Usage

`admin.usage().summary()` resolves to the current billing period's credits (`includedMicroCredits`, `purchasedMicroCredits`, `usedMicroCredits`, the period bounds, the plan's allowances, and `planName`, the live plan's name or `""` without one), and `admin.usage().breakdown({ fromDt: '2026-11-01', toDt: '2026-11-21' })` to the cost of a day range per agent and per project. Each item of a project names its `category`, such as `storage`, `apiCompute`, or `containerCompute` for the containers of its jobs and pools, whose quantities are `vcpuMinutes`, `memoryGigabyteMinutes`, and `diskGigabyteMinutes`. The breakdown's `workflows` lists what each workflow of a project cost (`projectId`, `projectName`, `workflow`, `microCredits`), the most expensive first, at full price; the agents and the projects count the same usage, so do not add it to `totalMicroCredits`.

Figures are integers in micro-credits (one credit is 1,000,000) and instants are epoch milliseconds. The range must be `YYYY-MM-DD` dates within the last thirty-five days and not later than today (UTC); a refused range resolves to an error whose message starts with its reason, such as `usage/range-future`.

`admin.usage().runs({ fromDt: '2026-12-28', toDt: '2026-12-28' })` resolves to one page of what each run of an agent used on each day, and `admin.usage().run('01KDR6M8Q4T0V6X2Y9ZABCDEFG')` to all that one run used. `projectId`, `agentSlug`, `limit` and `cursor` can be added to `runs`, and `nextCursor` is empty at the end. The members, the limits and the day on which figures are final are those of [the read in cloud code](backend.md#reading-the-usage-of-agent-runs). It reaches 34 days before today, one less than the breakdown. A refused read resolves to an error whose message starts with its code, such as `usage/run-not-found` or `usage/range-beyond-horizon`.

## GitHub

`admin.github()` and `admin.project({ id }).github()` drive the GitHub integration, as `walde github` and the hub's Settings › GitHub page do. A refusal resolves to `WaldeGithubError` whose `reason` names it (`already-connected`, `branch-exists`, `repository-exists`, `no-access`, `authorization-required`, ...). Scope tokens are always refused.

```typescript
const github = admin.github();
const { url } = (await github.installUrl({ returnTo: 'cli' }).resolve()).unwrap();   // send the user here once
const [installation] = (await github.installations().list().resolve()).unwrap();
const repos = (await github.installation({ installationId: installation.installationId })
  .repositories().list({ query: 'site' }).resolve()).unwrap();             // at most 100

const project = admin.project({ id: projectId }).github();
const connection = (await project.connect({
  installationId: installation.installationId,
  repository: { create: { name: 'borvano-site', private: true } },        // or { existing: 'acme/site' }
  branch: 'walde',
}).resolve()).unwrap();                                                    // state 'syncing'
(await project.get().resolve()).unwrap();      // state, repository, branch, lastSync, conflict; null when not connected
await project.sync().resolve();                // sync now
await project.replaceBranch().resolve();       // the GitHub branch becomes main
await project.disconnect().resolve();          // nothing is deleted on GitHub
```

Creating a repository on a personal account needs the user's authorization: `github.authorizeUrl({ returnTo })`, then `github.authorization().get()` answers `{ login, expiresAt }` or `null`.

## Billing

`admin.billing()` manages the signed-in tenant's plan, credits, card, and invoices, as `walde billing` and the hub's Billing page do. Only account owners (root users) may use it: anyone else, and every scope token, gets a `WaldeBillingError` with `reason` `forbidden`. A card is entered only in the hub, through Stripe's card field, so a script pays with the card already saved there.

```typescript
import { mintBillingRequestId } from '@walde.ai/sdk';

const billing = admin.billing();
const status = (await billing.status().resolve()).unwrap();
// status.plan (null without one), status.scheduledChange, status.renewal, status.paymentMethod, status.details
const catalog = (await billing.catalog().resolve()).unwrap();
// catalog.plans, catalog.credit (amountEurcent, maxQuantity), catalog.countries, catalog.termsUrl

const quote = (await billing.quote({ kind: 'credits', productId: '', priceId: '', quantity: 5 }).resolve()).unwrap();
const bought = await billing.credits().buy({
  quantity: 5, paymentMethod: { kind: 'saved' },
  expectedTotalEurcent: quote.totalEurcent, termsAccepted: false, requestId: mintBillingRequestId(),
}).resolve();
if (bought.isErr()) {
  console.error(bought.unwrapErr().message); // Card declined: insufficient funds. Nothing was charged.
} else if (bought.unwrap().status === 'requires-action') {
  await billing.payment({ paymentId: bought.unwrap().paymentId }).abandon().resolve(); // the bank must confirm: pay in the hub
}

await billing.plan().change({ productId: 'lite', priceId: 'monthly', expectedTotalEurcent: 0,
  termsAccepted: false, requestId: mintBillingRequestId() }).resolve();   // ok({ change: 'downgrade', payment: null })
await billing.plan().keep().resolve();                                     // undoes the scheduled downgrade
const page = (await billing.invoices().list({ limit: 24, before: '' }).resolve()).unwrap();
const pdf = (await billing.invoice({ invoiceId: page.invoices[0].invoiceId }).pdfUrl().resolve()).unwrap();
```

Every amount is an integer in euro cents (`totalEurcent`), net of VAT for prices and including it for totals; instants are epoch milliseconds. A charge (`plan().subscribe()`, an upgrade through `plan().change()`, `credits().buy()`) sends the total of the quote it showed as `expectedTotalEurcent`: when the total changed in between, nothing is charged and the error's `reason` is `total-changed`, so quote again. `requestId` is a ULID minted once per purchase and reused on a retry, so a repeated call charges once. `termsAccepted: true` is required for a consumer account. A charge answers `{ paymentId, status }`: `succeeded`, or `requires-action` when the bank asks to confirm, which only the hub can complete; abandon it so nothing stays open.

`plan().change()` upgrades at once to a plan that includes more (the rest of the period is prorated and paid now with the saved card) and schedules any other plan for the renewal; `plan().cancel()` ends the plan at the renewal, and `plan().keep()` undoes a scheduled cancellation or downgrade. Credits sell in whole credits from 1 to `catalog.credit.maxQuantity`. `details().set(body)` saves the billing details and `details().checkTaxId({ country, taxId })` answers `verified`, `unverified`, `unavailable`, or `pending`. `invoices().list({ limit, before })` answers the paid invoices newest first (`limit` 1 to 50, pass `next` as `before` for the next page, `""` on the last), and `invoice({ invoiceId }).pdfUrl()` the document's current address.

`autoTopUp()` buys credits with the saved card when the balance falls below a threshold, at most up to a monthly limit:

```typescript
const auto = (await billing.autoTopUp().get().resolve()).unwrap();
// auto.settings (thresholdMicroCredits, amountCredits, monthlyLimitEurcent), auto.minimumThresholdMicroCredits,
// auto.state.status: 'off' | 'on' | 'failed' | 'waiting' | 'capped'
await billing.autoTopUp().set({ enabled: true, thresholdMicroCredits: 1_000_000, amountCredits: 5, monthlyLimitEurcent: 61_500 }).resolve();
```

The threshold is at least `minimumThresholdMicroCredits`, the amount whole credits from 1 to 100, and the monthly limit at least one top-up's total and at most 10,000.00 EUR; a refusal's `reason` is `auto-top-up-threshold`, `auto-top-up-amount`, `auto-top-up-limit`, or `card-required` without a saved card. `enabled: false` turns it off and keeps the figures. A `waiting` top-up needs the bank's confirmation, which only the hub completes.

A refusal is a `WaldeBillingError`: `reason` is one of `WALDE_BILLING_ERROR_REASONS` (such as `card-declined`, `card-required`, `details-missing`, `plan-managed`, `quantity`) and the message the sentence to show. A platform without billing resolves to `WaldeConfigurationError` (`This platform version has no billing.`).
