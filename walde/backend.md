# Backend: Cloud API handlers and stores

Serverless functions and native document stores the Walde way, plus the map of everything a Walde backend can be. In the workspace you author two backend primitives: Cloud API handlers, which receive validated input, compute a response, and optionally relay a notification, and native document stores, which persist structured documents per site. When a feature needs more than handlers and stores can do, the capability scope below states where that work comes from.

## The backend capability scope

Be explicit about which side of this scope a feature falls on when you plan or scope backend work, because the two sides are built differently.

The native surface covers everything the workspace builds and `walde push` deploys: the static frontend, CMS content and assets, Cloud API handlers with the notification relay, third-party HTTP API calls using declared environment variables and secrets, and native document stores. Build these directly and feature-complete; no one else is involved.

Beyond the native surface, Walde supports payments, independent running containers and scheduled jobs (crons), an events system, AI agents running as part of the product, and storage shapes a document store does not provide — a relational database or a search engine. The workspace does not build these: the Walde team delivers them. When a feature you are scoping needs one, say so before building. State that it will need human work, propose an alternative on the native surface when one exists (data shaped as content or kept in a store, a notification relay or third-party HTTP API call in place of an integration), and ask whether the user wants to go ahead. Scope and build the native parts while that answer is pending.

## One task per file

Walde models backend work around `WaldeTask`, an executable unit with an input schema, triggers, `permissions` (grants on stores and user pools), environment declarations, and a `handler`. `WaldeApi` extends `WaldeTask` as the HTTP-oriented specialization served at `/_walde/api/<kebab-name>`.

Each task is a file under `dev/cloud/src/tasks` (legacy workspaces using `dev/cloud/src/apis` continue to work), exporting a named class whose name is the exact PascalCase form of the file stem:

```typescript
import { WaldeApi } from '@walde.ai/sdk';
import { MyApiInputSchema } from '../contracts/my-api';
import type { MyApiInput, MyApiOutput } from '../contracts/my-api';

export class MyApi extends WaldeApi<MyApiInput, MyApiOutput> {
  readonly inputSchema = MyApiInputSchema;

  async handler(input: MyApiInput): Promise<MyApiOutput> {
    this.context.logger.info('handling request', {
      path: this.context.event.source.path,
    });
    return { greeting: `Hello, ${input.name}!` };
  }
}
```

Use `walde task create --name MyApi --kind api` (or the legacy alias `walde api create --name MyApi`) to scaffold the contracts file, the task file, and the registry entry; it derives the kebab-case file name (`my-api.ts`) and the camelCase registry key (`myApi`) from the class name. An API task cannot be named `Ping` or `Sping`: API Gateway answers `/ping` and `/sping` itself as its health check, so the task would never run. `walde task create`, `walde dev`, and `walde push` refuse those names; pick another, such as `PingStatus`. Inside `handler`, `this.context` exposes read-only `execution` (`id`, `taskName`, `taskKind`), `event` (trigger cause metadata), `logger` (structured JSON logging), and `cloud` (notifications and outbound events). Stores and user pools are reached through `this.cloud()`, typed from the handler's `permissions`, as the sections below describe.

Tasks run on Node.js 22, so a task may import the Node.js built-ins (`node:crypto`, `node:fs`, `Buffer`, `process`). The cloud package `walde init` scaffolds declares `@types/node`, which the type-check of `walde push` and `walde dev` needs to resolve them. In a workspace whose `dev/cloud/package.json` lacks it, the push fails with `TS2307: Cannot find module 'node:crypto'` and a hint; run `npm install --save-dev @types/node@22` in `dev/cloud`.

## Schema-first contracts

Contracts live in `dev/cloud/src/contracts`. Declare the schema first and infer the types from it, so the validated shape and the static types can never drift:

```typescript
import { z } from 'zod';

export const MyApiInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
});

export type MyApiInput = z.infer<typeof MyApiInputSchema>;
```

Use `z.strictObject` (the scaffolded default) so a body carrying any key the schema does not declare is rejected in full, naming the unexpected key. An API that takes no input declares `WaldeInput.none()` (zero-dependency helper from `@walde.ai/sdk`) or `z.undefined()`; its input type is `undefined` and the frontend then issues a GET.

## Platform-owned input validation

The platform validates every request against the declared `inputSchema` before your code runs. Malformed input receives an HTTP 400 with an empty `payload` and a `metadata.error` string beginning with the stable `Invalid input:` prefix, followed by the per-field issues. The issues read `<field path> (<issue message>)`, separated by semicolons, at most ten. Rely on the prefix and the status, never on the issue prose. An absent or empty body is validated as `undefined`, so it fails unless the schema accepts `undefined`. Because structural validation is handled for you, the handler implements only semantic rules. The handler receives the schema's parsed output: transforms applied, defaults filled, unknown keys rejected. The platform validates input only: an output schema in the contracts file documents the response but is not enforced.

To unit-test a task without deploying it, `@walde.ai/sdk/node` exports `createTaskContext`, `RecordingTaskLogger`, and `invokeTask`, which run the task through the same runtime the deployed Lambda uses.

## The registry and the frontend call chain

`dev/ui/types/walde-cloud-api/index.d.ts` maps every API task to its input and output types so the frontend chain is type-checked end to end through `typeRoots`. The CLI manages the file through `walde task create` (and `walde api create`); add entries by running the command, not by hand:

```typescript
// dev/ui/types/walde-cloud-api/index.d.ts — managed by the walde CLI
import type {} from '@walde.ai/sdk';
import type { MyApiInput, MyApiOutput } from '../../cloud/src/contracts/my-api';

declare module '@walde.ai/sdk' {
  interface WaldeApiRegistry {
    myApi: { input: MyApiInput; output: MyApiOutput };
  }
}
```

The frontend then calls the handler through the SDK:

```typescript
const result = await walde.cloud().api().myApi({ name: 'World' }).resolve();

if (result.isErr()) {
  console.error(result.unwrapErr());
}
```

The method name maps to the endpoint `/_walde/api/<kebab-name>`. The call is a GET when the registered input type is `undefined` and the method is called without arguments; any other input makes it a POST with the input as the raw JSON body. The response uses the standard envelope: success returns `{ payload, metadata: {} }` and the chain resolves to `ok(payload)`; an error status returns `{ payload: {}, metadata: { error } }` and the chain resolves to `err(message)`. Until an API is created, `walde.cloud().api()` returns an empty object with no methods.

When a handler throws, the deployed endpoint answers `500` with `Internal error (error id <id>)` in `metadata.error` and the same id in `metadata.errorId`. The thrown message stays in the function's log under that id and never reaches the caller, so a library error carrying a connection string or an internal host is not exposed. Show the error id to the user or log it in the frontend, so a failure can be traced: `walde cloud error <errorId>` (see `cli.md`) or `admin.site({ id }).taskErrors().find({ errorId })` (see `admin.md`) returns the task, the message, and the stack for an id from the last 30 days. If the id is not found, send it to Walde support, who can search further back. Only `walde dev` returns the thrown message, for local debugging. To show a caller a refusal of its own, throw `WaldeForbiddenError` (a `403` with its message) or let `inputSchema` refuse the input (a `400`); never rely on a thrown message reaching the frontend.

## The notification relay

A task may send a notification to the site's administrators through `this.context.cloud` (or `MakeWaldeCloud()`). The deploy path injects the required configuration into every task Lambda, so the no-argument form works as-is:

```typescript
import { WaldeApi, NotificationTarget } from '@walde.ai/sdk';

async handler(input: ContactInput): Promise<{ received: boolean }> {
  const result = await this.context.cloud
    .notification({
      title: `New contact form message from ${input.name}`,
      body: `From: ${input.name} <${input.email}>\n\n${input.message}`,
    })
    .to([NotificationTarget.Admin])
    .push()
    .resolve();
  if (result.isErr()) {
    throw new Error(String(result.error));
  }
  return { received: true };
}
```

Format the notification `title` and `body` from the validated input, push it to the admin target, and throw on an error result so the runtime returns a failure envelope. A notification-relay handler performs no other I/O beyond emitting the event. Alongside notifications, handlers can persist documents in native stores, covered next; anything beyond those two surfaces falls outside the native scope above.

The same no-argument pattern works under `walde dev`. The local API server injects a stand-in configuration, so the push succeeds and the notification logs to the `[api]` console stream with its `op`, `target`, `title`, and `body`. Check that console output to verify what production would email; nothing leaves the machine.

## Stores: the native document store

A store is a native document store backed by DynamoDB that your project declares in code under `dev/cloud/src/stores` and accesses from Cloud API handlers. When you run `walde push`, the platform creates one DynamoDB table per store per site automatically, with no manual provisioning. Each stage of a project owns its own independent table, and data never moves between stages.

Use a store for data visitors or site processes generate that the site owner does not edit in the CMS: form submissions, registrations, orders, or application state. Editable text and structured content remain in the CMS, media remain assets, and layouts stay in the repository. A store exposes key-based document operations and scans; it is not a relational database and not a search engine. A store can also keep several documents per partition under a sort key, answer queries on secondary indexes, and commit writes across stores atomically in a transaction.

### Declaring a store

Scaffold every store from the workspace root with `walde store create`:

```bash
walde store create --name Leads
```

`Leads` and `LeadsStore` both create `dev/cloud/src/stores/leads.ts` exporting `LeadsStore` and never overwrite an existing file. The file stem is the store name: one to sixty lowercase letters, digits, or dashes, never starting or ending with a dash. The file must export one named class extending `WaldeStore`, named as the PascalCase form of the file stem followed by `Store`, never as a default export. The file may also export schema version classes, constants, and types.

An empty subclass is a valid store with safe defaults: termination protection enabled, `id` as the partition key, no sort key, no index, and any document shape accepted. Override any of the five `static readonly` settings you need:

```typescript
import { WaldeStore } from '@walde.ai/sdk';

export class LeadsStore extends WaldeStore {
  static readonly partitionKey = 'email';
  static readonly terminationProtection = WaldeStore.TERMINATION_PROTECTION_ENABLED;
}
```

The five settings and their defaults are:

- `partitionKey` (default `'id'`): the string document attribute that keys the table (one to sixty-four letters, digits, or underscores, starting with a letter or underscore). A partition key never changes on an existing store; declare a new store to migrate. When a store declares schemas, `partitionKey` cannot be `'schemaVersion'`.
- `sortKey` (default `WaldeStore.NO_SORT_KEY`): a second string key attribute, under the same naming rule and different from the partition key. With a sort key, one partition holds many documents ordered by the sort key's UTF-8 bytes, and every key carries both attributes. Like the partition key, it never changes on an existing store.
- `indexes` (default none): up to 5 secondary indexes, declared as `{ byStatus: WaldeStore.index({ partitionKey: 'status', sortKey: 'issuedAt' }) }`. Index names match `/^[a-z][a-zA-Z0-9]{0,31}$/`; an index's `sortKey` may be `WaldeStore.NO_SORT_KEY`. Each index projects every attribute. A push adds or removes at most one index, and refuses another index change while one is still building.
- `terminationProtection` (default `WaldeStore.TERMINATION_PROTECTION_ENABLED`): keeps AWS and the platform from deleting the table until you explicitly disable it with `WaldeStore.TERMINATION_PROTECTION_DISABLED`.
- `schema` (default `WaldeStore.ANY`): accepts any plain-object document by default, or enforces typed schema versions through `WaldeStore.versions(...)`.

### Handler permissions

A Cloud API handler declares every resource it touches in one instance member beside `inputSchema`, `readonly permissions`, an array of grants. Each resource class builds its own grant through a static `grant()` chain, and the handler reaches granted resources through `this.cloud()`, whose type is computed from `permissions`. An operation that no grant covers is a compile error that `walde push` and `walde dev` refuse before anything deploys.

### Granting and using a store in a handler

A store grant offers two capabilities: `.read()` (covering `get`, `scan`, `query`, `index(...).query`, and a transaction `check`) and `.write()` (covering `put`, `create`, `update`, `delete`, and their transaction forms). Import `WaldeApi` and your store class from `@walde.ai/sdk` and `../stores/<name>` — a handler imports nothing from `@walde.ai/sdk/node` to reach a store. Declare the grant in `readonly permissions` and reach the store through `this.cloud().store(LeadsStore)`:

```typescript
import { WaldeApi } from '@walde.ai/sdk';
import { LeadFormInputSchema } from '../contracts/lead-form';
import { LeadsStore } from '../stores/leads';
import type { LeadFormInput, LeadFormOutput } from '../contracts/lead-form';

export class LeadForm extends WaldeApi<LeadFormInput, LeadFormOutput> {
  readonly inputSchema = LeadFormInputSchema;
  readonly permissions = [LeadsStore.grant().read().write()];

  async handler(input: LeadFormInput): Promise<LeadFormOutput> {
    const store = this.cloud().store(LeadsStore);

    const saved = await store
      .put({
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        subscribedAt: '2026-12-05T10:00:00.000Z',
      })
      .resolve();
    if (saved.isErr()) {
      throw new Error(String(saved.error));
    }

    const found = await store.get({ email: input.email }).resolve();
    const firstPage = (await store.scan().limit(50).resolve()).unwrap();
    const secondPage = await store.scan().limit(50).cursor(firstPage.nextCursor).resolve();
    const removed = await store.delete({ email: input.email }).resolve();
    void found;
    void secondPage;
    void removed;
    return { saved: true };
  }
}
```

Two grants of the same store in one handler merge into the union of their capabilities, both in the types and at runtime, so shared grant arrays compose cleanly with a spread (`[...ContentTeam, LeadsStore.grant().write()]`). Each handler's deployed Lambda receives DynamoDB IAM access strictly for the stores and capabilities its grants name. If code bypasses the compiler (for example via `as any`), the runtime guard refuses an ungranted operation with `WaldeStoreAccessError` before any request reaches the table, both in the deployed Lambda and under `walde dev`.

Helpers outside the handler class receive `this.cloud()` as a parameter typed `WaldeCloud` with the grants they require, named either through a grant constant or through `WaldeStoreGrant`:

```typescript
import type { WaldeCloud, WaldeStoreGrant } from '@walde.ai/sdk';
import { LeadsStore } from '../stores/leads';

const LeadsRead = LeadsStore.grant().read();

export function latestLeads(cloud: WaldeCloud<[typeof LeadsRead]>) {
  return cloud.store(LeadsStore).scan().limit(10).resolve();
}

export function countLeads(cloud: WaldeCloud<[WaldeStoreGrant<typeof LeadsStore, 'read'>]>) {
  return cloud.store(LeadsStore).scan().resolve();
}
```

Each operation returns a future ending in `.resolve()` that yields a `Result` whose error side is a `WaldeError`. Inspect every `Result` and throw on an error outcome so the handler returns a failure envelope. Keys must be objects carrying the store's `partitionKey` as a non-empty string of at most 1,024 UTF-8 bytes; an invalid key throws `WaldeValidationError` when the future is created.

- `put(document)` writes a plain-object document and replaces any existing document with the same key. The document must carry the partition key and your handler generates it (the SDK ships no key generator). Documents larger than 400 KB resolve to `WaldeValidationError`.
- `get(key)` resolves to an `Option` of the current document type (`none` when absent).
- `delete(key)` is idempotent and succeeds even when the key does not exist.
- `scan()` resolves to one page `{ items, nextCursor }`. Chain `.limit(n)` to cap the item count (a page also stops at 1 MB of items) and `.cursor(c)` to resume after a previous page. `nextCursor` is `''` on the last page. Scan order is unspecified and differs between deployed handlers and `walde dev`, so never rely on it.
- `create(document)` writes only when no document has that key, resolving to `{ outcome: 'created' }` or `{ outcome: 'exists' }`.
- `update(key)` changes attributes in place, as described below, and `query(partition)` reads one partition in sort key order.

Numbers beyond 2^53 come back as `bigint`, and a `bigint` you write keeps its precision.

### Sort keys, indexes, and queries

`query` reads one partition, strongly consistent and ordered by the sort key. `index(name).query(...)` reads an index by the index's own partition key; an index is eventually consistent, and while a new index is still building a query on it resolves to `WaldeStoreIndexNotReadyError`, so retry later. Both return the same page shape as `scan`:

```typescript
export class InvoicesStore extends WaldeStore {
  static readonly partitionKey = 'customerId';
  static readonly sortKey = 'invoiceId';
  static readonly indexes = { byStatus: WaldeStore.index({ partitionKey: 'status', sortKey: 'issuedAt' }) };
}

const invoices = this.cloud().store(InvoicesStore);
const recent = await invoices.query({ customerId: 'cus_rossi' })
  .sortKey(WaldeStore.beginsWith('2026-'))
  .descending()
  .limit(50)
  .resolve();
const open = await invoices.index('byStatus').query({ status: 'issued' })
  .sortKey(WaldeStore.between('2026-12-01', '2026-12-31'))
  .resolve();
```

A sort key range is one of `WaldeStore.eq`, `gt`, `gte`, `lt`, `lte`, `between`, or `beginsWith`. `.limit(n)` takes 1 to 1,000, and `.cursor(c)` resumes from a previous page's `nextCursor`. Key and index attributes are strings, so zero-pad numbers and use ISO dates to sort them.

### Conditional updates

`update(key)` chains `.set({...})` to replace attributes, `.add({...})` to add to numbers atomically (a missing attribute counts as 0), and `.when(condition)` to apply only when the stored document matches. It resolves to `{ outcome: 'updated' }` or `{ outcome: 'condition-failed' }`, and creates a missing document unless the condition requires one:

```typescript
const paid = await invoices.update({ customerId: 'cus_rossi', invoiceId: '2026-0042' })
  .add({ paid: 12200 })
  .set({ status: 'paid' })
  .when(WaldeStore.where('status').eq('issued').and(WaldeStore.where('paid').lt(12200)))
  .resolve();
```

`WaldeStore.where(attribute)` offers `exists()`, `notExists()`, `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, and `beginsWith`, combined with `.and(...)`. An update never changes a key attribute or `schemaVersion`. On a versioned store each set or added value is validated against the current version's schema, so use `z.object` or `z.strictObject` schemas for stores you update.

### Transactions

`this.cloud().transaction(tx => [...])` commits up to 100 operations across the handler's stores all together or not at all. `tx.store(StoreClass)` offers `create`, `put`, `update`, `delete`, and `check(key).when(condition)`, each under the same grant as the plain operation (`check` needs `read`):

```typescript
const outcome = (await this.cloud().transaction((tx) => [
  tx.store(InvoicesStore).update({ customerId: 'cus_rossi', invoiceId: '2026-0042' })
    .set({ status: 'paid' })
    .when(WaldeStore.where('status').eq('issued')),
  tx.store(PaymentsStore).create({ paymentId: 'pay_981', invoiceId: '2026-0042', amount: 12200 }),
]).resolve()).unwrap();
if (outcome.outcome === 'cancelled') {
  // outcome.reasons[i] is 'none', 'condition-failed', 'exists', or 'conflict' for operation i
}
```

A transaction may touch each document once and carry at most 4 MB of documents. The SDK retries a conflict with a concurrent transaction up to 8 times with a short random backoff, then resolves to `WaldeStoreContentionError`.

### Schema versions

To validate documents and evolve their shape safely over time, declare version classes extending `WaldeStoreVersion` in the store file and pass them to `WaldeStore.versions(...)`, listed latest first:

```typescript
import { WaldeStore, WaldeStoreVersion } from '@walde.ai/sdk';
import type { StoreDocument } from '@walde.ai/sdk';
import { z } from 'zod';

export class Lead20261205 extends WaldeStoreVersion {
  static readonly schemaVersion = '2026-12-05';
  static readonly schema = z.strictObject({
    email: z.string().email(),
    firstName: z.string(),
    lastName: z.string(),
    subscribedAt: z.string(),
  });
}

export class Lead20261101 extends WaldeStoreVersion {
  static readonly schemaVersion = '2026-11-01';
  static readonly schema = z.strictObject({ email: z.string().email(), name: z.string() });

  static upgrade(lead: StoreDocument<typeof Lead20261101>) {
    return { email: lead.email, firstName: lead.name, lastName: '', subscribedAt: '' };
  }
}

export class LeadsStore extends WaldeStore {
  static readonly partitionKey = 'email';
  static readonly schema = WaldeStore.versions(Lead20261205, Lead20261101);
}
```

Each version class declares `static readonly schemaVersion` (a non-empty string of at most 64 characters; an ISO date is the convention) and `static readonly schema` (a zod schema). The SDK owns the `schemaVersion` attribute on stored items, stamping it on `put` and stripping it before validation on read, so no schema declares it. The current version, listed first, has no `upgrade`; every older version declares a static `upgrade` turning one of its documents into a document of the version directly above it. Adding a version adds one class at the top and adds `upgrade` to the former current version while leaving earlier classes untouched.

Reads always resolve to the current document type (`StoreDocument<typeof LeadsStore>`), upgrading older documents step by step without any version checks in the handler. Documents stored before the store declared schemas are tried oldest version first. A document whose schema version is no longer declared, or that no version accepts, resolves to `WaldeStoreSchemaError` naming the store and the key.

At push time, the SDK exports the current version's schema to JSON Schema draft 2020-12 so writes from the hub, CLI, and admin SDK validate against the same shape as your handlers. If a schema uses constructs JSON Schema cannot express (such as `.transform()` or `z.date()`), the push warns and leaves those fields open on admin writes while handlers still run full zod parsing. Custom refinements (`.refine()`, `.superRefine()`) never appear in JSON Schema exports and are not enforced by the platform on admin writes; handlers still enforce them.

### Browsing and editing from the admin SDK

Developers and scripts can inspect and modify store documents through the admin SDK (`@walde.ai/sdk/node` or `@walde.ai/sdk/browser-admin`):

```typescript
const stores = await admin.site({ id: siteId }).stores().list().resolve();
const page = await admin.site({ id: siteId }).stores().store({ name: 'leads' }).scan().search('hopper').limit(50).resolve();
const found = await admin.site({ id: siteId }).stores().store({ name: 'leads' }).item({ email: 'ada@example.com' }).get().resolve();
await admin.site({ id: siteId }).stores().store({ name: 'leads' }).put({
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  subscribedAt: '2026-12-05T10:00:00.000Z',
}).resolve();
await admin.site({ id: siteId }).stores().store({ name: 'leads' }).item({ email: 'ada@example.com' }).delete().resolve();
```

On a store with a sort key, `item(...)` takes both attributes (`item({ customerId: 'cus_rossi', invoiceId: '2026-0042' })`), and `list()` reports each store's `sortKey` and its `indexes` with their `creating` or `active` status. Admin calls are permission-gated (`dev.store.*`) rather than restricted by handler grants, return stored documents without running `upgrade` functions, validate writes against the exported current JSON Schema, and stamp `schemaVersion`.

### Termination protection and two-step removal

Removing or renaming a store file removes its table on the next `walde push`. Because `terminationProtection` defaults to `WaldeStore.TERMINATION_PROTECTION_ENABLED`, any push that stops declaring a protected store fails without touching the site, and any site deletion request fails while a protected store exists.

Removing a protected store takes two pushes. First, set `static readonly terminationProtection = WaldeStore.TERMINATION_PROTECTION_DISABLED` on the store class and run `walde push` so the platform disables protection on the table. Second, remove the store file (or delete the site) and push again.

### Local development

Under `walde dev`, the local server loads every store from `dev/cloud/src/stores`, validates it with the same rules `walde push` enforces, logs one line per store (`Local store: leads (dev/cloud/.walde/stores/leads)`), and stores each document as a JSON file under `dev/cloud/.walde/stores/<store-name>/` (named `<partition>+<sort>.json` on a store with a sort key). Queries, indexes, conditions, and transactions behave as deployed, and an index is ready at once. Local data survives restarts and stays off AWS.

Never commit `dev/cloud/.walde/`. Workspaces created by `walde init` already include `.walde/` in `.gitignore`, and `walde dev` prints a warning if a repository's `.gitignore` does not ignore it. To reset a store locally, delete its folder under `dev/cloud/.walde/stores/`.

## Ledgers and charts of accounts

A chart of accounts holds the accounts an accounting application posts against, kept per book: a book is a string you choose, typically one per company, so two companies never share an account. A site declares any number of charts, one file each under `dev/cloud/src/charts/`, named by the file; `walde chart create <name>` scaffolds one. Accounts are created at run time by handlers, by `walde account`, and by the admin SDK; a deploy never writes them.

### Declaring charts

The class is the PascalCase form of the file name. A chart has two settings: `terminationProtection` (default on, as a store's) and `properties`, the shape of each account's free-form properties, which defaults to `WaldeChartOfAccounts.ANY` (any JSON object) and otherwise follows the store schema pattern exactly: version classes, latest first, with `upgrade` functions.

```typescript
// dev/cloud/src/charts/italian-gaap.ts
import { WaldeChartOfAccounts, WaldeStoreVersion } from '@walde.ai/sdk';
import { z } from 'zod';

export class AccountProperties20261219 extends WaldeStoreVersion {
  static readonly schemaVersion = '2026-12-19';
  static readonly schema = z.object({
    taxCode: z.string().optional(),
    reporting: z.object({
      statement: z.enum(['balance-sheet', 'income-statement']),
      line: z.string(),
      tags: z.array(z.string()),
    }).optional(),
    bank: z.object({ iban: z.string(), bic: z.string() }).nullable().optional(),
  });
}

export class ItalianGaap extends WaldeChartOfAccounts {
  static readonly properties = WaldeChartOfAccounts.versions(AccountProperties20261219);
}
```

```typescript
// dev/cloud/src/charts/us-gaap.ts
import { WaldeChartOfAccounts } from '@walde.ai/sdk';

export class UsGaap extends WaldeChartOfAccounts {}   // properties: any JSON object
```

### Granting and setting up accounts

A chart grant offers `.read()` (`get` and `list`) and `.manage()` (`create`, `rename`, `properties().set()` and `.patch()`, `deactivate`, `reactivate`). Which site user may touch which book is your handler's logic.

```typescript
import { WaldeApi, WaldeAuth } from '@walde.ai/sdk';
import { ItalianGaap } from '../charts/italian-gaap';
import { Members } from '../user-pools/members';
import { OpenCompanyInputSchema } from '../contracts/open-company';
import type { OpenCompanyInput } from '../contracts/open-company';

export class OpenCompany extends WaldeApi {
  readonly inputSchema = OpenCompanyInputSchema;
  readonly auth = WaldeAuth.pool(Members).group('accountants');
  readonly permissions = [ItalianGaap.grant().read().manage()];

  async handler(input: OpenCompanyInput) {
    const accounts = this.cloud().chart(ItalianGaap).book(input.companyId);
    await accounts.create({ code: '1500', name: 'Equipment', type: 'asset', normalBalance: 'debit', currency: 'EUR',
      properties: { taxCode: 'B.II.2', reporting: { statement: 'balance-sheet', line: 'Tangible assets', tags: ['fixed'] }, bank: null } }).resolve();
    await accounts.create({ code: '1590', name: 'Accumulated depreciation, equipment', type: 'asset',
      normalBalance: 'credit', currency: 'EUR', properties: {} }).resolve();   // a contra account
    return (await accounts.list().limit(50).resolve()).unwrap().items;
  }
}
```

Each account has a `code` (1 to 64 characters of letters, digits, `.`, `_`, `:` and `-`, unique in the book), a `name` (1 to 256 characters), a `type` (`asset`, `liability`, `equity`, `income`, `expense`), a `normalBalance` (`debit` or `credit`, always explicit so contra accounts are expressible), a `currency` (an ISO 4217 code or a custom unit such as `POINTS`, matching `[A-Z][A-Z0-9]{2,11}`), a `status` (`active` or `deactivated`), and `properties` of at most 256 KB as JSON. Code, type, normal balance, and currency never change. `create` is idempotent by code: the same values answer `outcome: 'existing'`, other values fail with `account-conflict`, naming the fields that differ. `account(code).get()` answers an `Option`, and `list()` pages accounts in code order with `limit` (1 to 100) and `cursor`.

### Properties: set versus patch

`account(code).properties().set(value)` replaces the whole object. `.patch(patch)` applies a JSON Merge Patch (RFC 7396): nested objects merge, a `null` member deletes that member, and any other value, arrays included, replaces it. The result is validated against the current version before it is stored, and a patch that keeps losing to concurrent writes fails with `contention`. Because `null` deletes in a patch, store a literal `null` with `set`. Reads run the `upgrade` chain, as store reads do.

```typescript
const rent = this.cloud().chart(ItalianGaap).book('acme-srl').account('6100');
await rent.properties().patch({ reporting: { tags: ['opex'] }, bank: null }).resolve();   // edits tags, deletes bank
await rent.rename({ name: 'Office rent' }).resolve();
```

### Deactivation and errors

Accounts are never deleted. `deactivate()` keeps an account's history and makes ledgers refuse new postings to it; `reactivate()` undoes it, and both are idempotent. Every mutation answers the updated account. Refusals resolve to `WaldeChartError` with a `reason`: `invalid-account`, `account-conflict`, `account-not-found` (a mutation on a missing code), `properties-too-large`, `properties-schema-mismatch` (up to ten issues), or `contention`. An operation without its grant resolves to `WaldeChartAccessError`. The admin SDK offers the same operations through `admin.site({ id }).chart({ name }).book({ id })` (see `admin.md`), gated by the `dev.chart.read` and `dev.chart.manage` permissions instead of handler grants; it returns properties as stored, without running `upgrade`.

Removing a protected chart takes two pushes, as for a store. Under `walde dev`, accounts live under `dev/cloud/.walde/stores/.chart/<chart-name>/`.

### Declaring ledgers

A ledger is a double-entry journal that posts against one chart. Declare one file per ledger under `dev/cloud/src/ledgers/`; `walde ledger create <name> --chart <chart>` scaffolds one. Several ledgers can share a chart, and a site can keep ledgers over different charts. A ledger's chart never changes once deployed, and a chart cannot be removed while a ledger uses it.

```typescript
// dev/cloud/src/ledgers/sales.ts
import { WaldeLedger } from '@walde.ai/sdk';
import { ItalianGaap } from '../charts/italian-gaap';

export class Sales extends WaldeLedger {
  static readonly chart = ItalianGaap;               // required
}

// dev/cloud/src/ledgers/us-payroll.ts
export class UsPayroll extends WaldeLedger {
  static readonly chart = UsGaap;                    // import { UsGaap } from '../charts/us-gaap'
  static readonly terminationProtection = WaldeLedger.TERMINATION_PROTECTION_DISABLED;
}
```

### Posting entries

A ledger grant offers `.read()` (entries, balances, trial balance, lines, books) and `.post()` (`post` and `reverse`); a post grant needs no chart grant. Books are the chart's books: a post to `book('acme-srl')` checks each line's account in that book of the chart, in the same transaction.

```typescript
export class IssueInvoice extends WaldeApi {
  readonly inputSchema = IssueInvoiceInputSchema;
  readonly permissions = [Sales.grant().read().post()];

  async handler(input: IssueInvoiceInput) {
    const book = this.cloud().ledger(Sales).book(input.companyId);
    const posted = await book.entries().post({
      id: `invoice-${input.invoiceId}`,              // the idempotency key
      date: '2026-12-17',                            // stored as given; listings order by recording time
      description: `Invoice ${input.invoiceId}`,
      lines: [
        { account: '1200', currency: 'EUR', debit: 122000n },   // minor units, bigint
        { account: '4000', currency: 'EUR', credit: 100000n },
        { account: '2200', currency: 'EUR', credit: 22000n, memo: 'VAT 22%' },
      ],
      metadata: { invoiceId: input.invoiceId },      // any JSON object, at most 16 KB
    }).resolve();
    if (posted.isErr()) {
      throw posted.error;                            // WaldeLedgerError, see below
    }
    return { outcome: posted.value.outcome };        // 'posted', or 'duplicate' for a repeat of the same entry
  }
}
```

An entry has 2 to 10 lines, each with exactly one of `debit` or `credit`, and its lines balance per currency, with no conversion. Each line's account must be `active` in the chart with the line's currency. Posting the same `id` again with the same content answers `duplicate` and writes nothing, so retries are safe; other content fails with `idempotency-conflict`. Entries are immutable: correct one by reversing it.

```typescript
await book.entries().reverse('invoice-42', { date: '2026-12-18', description: 'Credit note' }).resolve();
```

A reversal posts `reversal:<id>` with every line flipped, at most once per entry, and works even after the entry's accounts are deactivated. The original then reads `reversedBy: 'reversal:<id>'`.

### Balances and reads

```typescript
const receivables = (await book.balance({ account: '1200' }).resolve()).unwrap();
// { account, currency, type, normalBalance, debits, credits, net, balance, updatedAt }, amounts in bigint
const some = (await book.balances({ accounts: ['1200', '4000'] }).resolve()).unwrap();   // up to 100
const trial = (await book.trialBalance().resolve()).unwrap();   // groups by type, totals per currency
const page = (await book.entries().list().from('2026-12-01T00:00:00.000Z').limit(50).resolve()).unwrap();
const history = (await book.lines({ account: '1200' }).cursor(page.nextCursor).resolve()).unwrap();
const books = (await this.cloud().ledger(Sales).books().list().resolve()).unwrap();
```

`net` is debits minus credits; `balance` is positive on the account's normal side, so revenue and payables read positive. An account of the chart never posted reads zeros. `trialBalance()` is a consistent snapshot for books of up to 100 posted accounts; listings page by recording time with `from`, `to`, `limit` (1 to 100), and `cursor`. Reads of a book never posted fail with `book-not-found`.

Refusals resolve to `WaldeLedgerError` with a `reason`: `invalid-entry`, `line-count`, `unbalanced`, `metadata-too-large`, `unknown-account`, `account-deactivated`, `currency-mismatch`, `idempotency-conflict`, `already-reversed`, `not-reversible`, `entry-not-found`, `book-not-found`, `contention`, or `snapshot-unavailable`. An operation without its grant resolves to `WaldeLedgerAccessError`.

### Throughput

Every post to a book updates that book's balances, so one book sustains about 250 two-line posts per second, fewer for entries touching many accounts, and one account posted by every entry (a cash or clearing account) sustains less. When concurrent posts keep colliding, the post fails with `contention`: retry it with the same `id`. A flow that needs more should spread posts over several books, for example one per company or per month. Removing a protected ledger takes two pushes, as for a store. Under `walde dev`, ledgers live under `dev/cloud/.walde/stores/.ledger/`.

## User pools

A user pool is a Cognito-backed directory declared under `dev/cloud/src/user-pools/<name>.ts` and deployed automatically by `walde push`. Each stage owns its own isolated Cognito user pool on the Lite plan, its web app client, its groups, its custom attributes, and the public manifest served at `/_walde/manifests/user-pools.json`. Every pool signs users in with their email address and a password over SRP; email is required and immutable, and the Cognito username equals the email lowercased via `userPoolUsername`. A project declares at most ten pools.

### Declaring a user pool

Scaffold every pool from the workspace root with `walde user-pool create`:

```bash
walde user-pool create --name Users
```

`Users` and `UsersUserPool` both create `dev/cloud/src/user-pools/users.ts` exporting `UsersUserPool` without overwriting an existing file. Pass `--default` when marking a new pool as the default. The file stem is the pool name (one to sixty lowercase letters, digits, or dashes, never starting or ending with a dash) and must export one named class extending `WaldeUserPool`, never as a default export.

An empty subclass is a valid pool with safe defaults: invite-only (`SELF_SIGN_UP_DISABLED`), no groups, no custom attributes, an 8-character password policy requiring uppercase, lowercase, and numbers, MFA off, and termination protection enabled. Override the `static readonly` settings you need:

```typescript
import { WaldeUserPool, WaldeUserGroup, WaldeUserAttribute } from '@walde.ai/sdk';

export class UsersUserPool extends WaldeUserPool {
  static readonly selfSignUp = WaldeUserPool.SELF_SIGN_UP_ENABLED;
  static readonly groups = {
    admin: WaldeUserGroup.group(),
    editor: WaldeUserGroup.group(),
    legacy: WaldeUserGroup.group().unprotected(),
  };
  static readonly attributes = {
    companyName: WaldeUserAttribute.string().optional(),
    plan: WaldeUserAttribute.string().optional(),
  };
  static readonly mfa = WaldeUserPool.MFA_OPTIONAL;
}
```

The nine settings are `selfSignUp`, `groups` (at most 100 entries built with `WaldeUserGroup.group()`, protected by default unless `.unprotected()` is chained), `attributes` (at most 50 entries built with `WaldeUserAttribute.string()`, `.number()`, or `.boolean()`, each supporting `.optional()`), `passwordPolicy` (all five members required, `minimumLength` from 8 to 99), `mfa` (`MFA_OFF`, `MFA_OPTIONAL`, or `MFA_REQUIRED`, backed by TOTP), `default` (a boolean), `terminationProtection` (`TERMINATION_PROTECTION_ENABLED` or `TERMINATION_PROTECTION_DISABLED`), `identityProviders` (none by default; see Google sign-in below), and `oauthCallbackPath` (the page Google sign-in returns to, `/auth/callback` by default; it starts with `/`, has no `?` or `#`, and stays outside `/_walde/`).

Custom attributes are admin-only and permanent in Cognito. A pool with `selfSignUp` enabled cannot declare a required custom attribute, adding an attribute to an existing pool requires `.optional()`, and `walde push` refuses to remove or retype a deployed attribute.

### Default pool, generated registries, and two-step removal

With one pool declared, that pool is the default automatically. With two or more pools, exactly one pool must set `static readonly default = true`, or `walde dev` and `walde push` stop before deploying. `walde user-pool create`, `walde dev`, and `walde push` keep two committed type registries in sync: `dev/cloud/src/walde-user-pool-registry.ts` and the auto-managed user pools block of `dev/ui/types/walde-cloud-api/index.d.ts`.

Removing a protected pool or protected group takes two pushes. First set `terminationProtection` to `WaldeUserPool.TERMINATION_PROTECTION_DISABLED` (or chain `.unprotected()` on the group) and push; then remove the pool file (or the group key) and push again. Under `walde dev`, local pool files live under `dev/cloud/.walde/user-pools/<name>/`, and `GET /_walde/manifests/user-pools.json` serves the local manifest.

### Google sign-in and presets

The quickest way to add sign-in with Google and with email and password is the auth preset:

```console
$ walde preset add auth
Created dev/cloud/src/presets/auth.ts (preset "auth", user pool "users").

Before you push, create an OAuth client in Google Cloud (type "Web application") and set:
  walde env set variable GOOGLE_CLIENT_ID <client id>
  walde env set secret GOOGLE_CLIENT_SECRET
Authorized redirect URI to add to the Google OAuth client:
  https://w-k3v9q2m7xw1p0zr8t4yb-5d1e0c7a.auth.eu-central-1.amazoncognito.com/oauth2/idpresponse
```

The file is one line, `export class Auth extends WaldeAuthPreset {}` imported from `@walde.ai/sdk/node`. It declares a pool named `users` with self sign-up on, Google sign-in reading the site variable `GOOGLE_CLIENT_ID` and the site secret `GOOGLE_CLIENT_SECRET`, and `oauthCallbackPath` `/auth/callback`, plus the API `auth-me`, which answers the signed-in user as `{ id, email, emailVerified, name, groups, linkedProviders, createdAt }`. Create the OAuth client, set both entries, register the printed redirect URI, then push; a push with either entry unset is refused. When no site is linked yet, the command prints `Run walde preset info auth after linking a site to see the redirect URI.`, and `walde preset info auth` prints the same lines later.

Customize the pool with the `WaldeUserPool` settings as static members of the preset, plus `poolName` (the pool's name, `users` by default):

```typescript
import { WaldeAuthPreset } from '@walde.ai/sdk/node';
import { WaldeUserGroup, WaldeIdentityProvider } from '@walde.ai/sdk';

export class Auth extends WaldeAuthPreset {
  static readonly poolName = 'members';
  static readonly groups = { admin: WaldeUserGroup.group() };
  static readonly identityProviders = [
    WaldeIdentityProvider.google({ clientIdVariable: 'MEMBERS_GOOGLE_ID', clientSecretSecret: 'MEMBERS_GOOGLE_SECRET' }),
  ];
}
```

Or hand a pool you declared under `user-pools/` over with `static readonly pool = MembersUserPool;`, which then carries every setting: the push refuses `pool` beside any other member, and any member the preset does not accept. `Auth.userPool()` is the preset's pool class, typed with your groups and attributes, for grants and `WaldeAuth.pool(...)` in your own APIs. A pool file named like the preset's pool (`user-pools/users.ts` beside the default preset) is refused, naming both files.

Google sign-in also works on a pool you declare yourself: set `selfSignUp` to `WaldeUserPool.SELF_SIGN_UP_ENABLED` (required with a provider) and `static readonly identityProviders = [WaldeIdentityProvider.google({ clientIdVariable, clientSecretSecret })]`. The push reports the provider's variable and secret among the required environment entries while they have no value.

### User administration

A Cloud API handler administers users through `this.cloud().userPool(UsersUserPool)` after granting the exact capabilities it needs in `readonly permissions`. Each capability unlocks only its operations and its Cognito IAM actions on that pool's ARN:

- `.read()`: `user(...).get()`, `users()`, and `group(name).users()` (also required alongside mutations when addressing a user by `{ id }`).
- `.invite()`: `user({ email }).create()` (chaining `.groups(...)` also requires `.manageGroups()`, and `.profile({ attributes })` must supply every required custom attribute).
- `.updateProfile()`: `user(...).profile({ name, attributes }).update()` (the only way to write custom attributes after invite; `email` never changes).
- `.manageGroups()`: `user(...).group(name).add()` and `.remove()`.
- `.suspend()`: `user(...).disable()` and `.enable()`.
- `.revokeSessions()`: `user(...).signOut()`.
- `.resetPassword()`: `user(...).resetPassword()`.
- `.delete()`: `user(...).delete()`.

```typescript
import { WaldeApi, WaldeAuth } from '@walde.ai/sdk';
import { UsersUserPool } from '../user-pools/users';
import { InviteEditorInputSchema } from '../contracts/invite-editor';
import type { InviteEditorInput, InviteEditorOutput } from '../contracts/invite-editor';

export class InviteEditor extends WaldeApi<InviteEditorInput, InviteEditorOutput> {
  readonly inputSchema = InviteEditorInputSchema;
  readonly auth = WaldeAuth.groups('admin');
  readonly permissions = [UsersUserPool.grant().invite().manageGroups()];

  async handler(input: InviteEditorInput): Promise<InviteEditorOutput> {
    const invited = await this.cloud()
      .userPool(UsersUserPool)
      .user({ email: input.email })
      .profile({ name: input.name, attributes: { companyName: input.companyName } })
      .groups('editor')
      .create()
      .resolve();
    if (invited.isErr()) {
      throw new Error(invited.error.message);
    }
    return { userId: invited.unwrap().id };
  }
}
```

Selectors are `{ email }` or `{ id }` (there is no `{ username }` selector). Calling an operation not covered by `readonly permissions` fails at compile time with TS2684, and bypassing the compiler fails at runtime with `WaldeUserPoolAccessError` before any request leaves the process. Domain outcomes resolve to `WaldeUserPoolUserError` (`user-not-found`, `user-exists`, `group-not-found`), and engine or IAM failures resolve to `WaldeUserPoolEngineError`. Helpers outside the handler type their client with `WaldeCloud<[typeof UsersInvite]>` or `WaldeCloud<[WaldeUserPoolGrant<typeof UsersUserPool, 'invite'>]>`.

No backend operation or CLI command accepts a password: `create()` generates a temporary password (emailed in AWS, printed to the `[api]` stream under `walde dev` or stdout under `walde user create --local`) and `resetPassword()` triggers a reset code.

## Securing Cloud APIs

Authentication on Cloud APIs is enabled automatically once a project declares any user pool under `dev/cloud/src/user-pools/`:

- With no user pool declared, a handler without `auth` stays public.
- With one user pool declared, a handler without `auth` requires a signed-in user of that pool.
- With two or more user pools declared, a handler without `auth` requires a signed-in user of the pool marked `static readonly default = true`.

Declare `readonly auth` using `WaldeAuth` from `@walde.ai/sdk` to open a handler, make authentication optional, or restrict callers by group, user, or pool:

```typescript
import { WaldeApi, WaldeAuth, WaldeForbiddenError } from '@walde.ai/sdk';
import { CustomersUserPool } from '../user-pools/customers';
import { StaffUserPool } from '../user-pools/staff';

readonly auth = WaldeAuth.public();                                // open; this.user() is never
readonly auth = WaldeAuth.optional();                              // anonymous or default-pool user
readonly auth = WaldeAuth.groups('admin', 'editor');               // default pool, in admin OR editor
readonly auth = WaldeAuth.allGroups('editor', 'publisher');        // default pool, in editor AND publisher
readonly auth = WaldeAuth.users('alice@acme.com', 'bob@acme.com'); // default pool, named users
readonly auth = WaldeAuth.pool(StaffUserPool);                     // any signed-in user of StaffUserPool
readonly auth = WaldeAuth.pool(StaffUserPool).groups('support');   // optional/groups/allGroups/users on named pool
readonly auth = WaldeAuth.anyOf(
  WaldeAuth.pool(CustomersUserPool),
  WaldeAuth.pool(StaffUserPool).groups('support'),
);
```

Inside `handler`, read the verified caller synchronously through `this.user()` — never Cognito claim names:

- Default (on a project with pools) or any required rule: `this.user()` returns `WaldeUser` directly (`id`, `email`, `emailVerified`, `username`, `name` as `Option<string>`, `groups`, `inGroup(name)`, `pool`, `isFrom(PoolClass)`, and `attributes` parsed to their declared types). For multi-pool `anyOf`, `this.user().isFrom(StaffUserPool)` narrows the union to that pool's groups and attributes.
- `WaldeAuth.optional()` or `WaldeAuth.pool(P).optional()`: `this.user()` returns `Option<WaldeUser>`. Requests with an invalid or expired token still receive HTTP 401.
- `WaldeAuth.public()` (or no `auth` when no pool exists): `this.user()` has type `never` and fails at compile time.

For per-record ownership checks or stage-specific allowlists, throw `WaldeForbiddenError` from `@walde.ai/sdk`; the runtime answers HTTP 403 with `Forbidden: <message>`. Missing or invalid tokens answer HTTP 401 with `Unauthorized: a valid session is required to call this API.`, and failed rule checks answer HTTP 403 with `Forbidden: the signed-in user is not allowed to call this API.`. Every Cloud API response carries `Cache-Control: no-store`.

Both `walde dev` startup and `walde push` (and `walde cloud api push`) print `Auth summary (<defaultPool>):` grouping every handler into Public, Authenticated, and Restricted so accidental exposure is visible before or immediately on deploy. On the frontend, `walde.cloud().api().<name>(...)` reads `/_walde/manifests/user-pools.json`, refreshes expiring tokens, and attaches `Authorization: Bearer <token>` automatically on both `GET` and `POST` calls with no token code in UI components.

## Configuration and secrets

A Cloud API handler declares the variables and secrets it reads on an `environment` instance member beside `inputSchema` and `permissions`, using `WaldeEnv.variable()` and `WaldeEnv.secret()` from `@walde.ai/sdk`:

```typescript
import { WaldeApi, WaldeEnv } from '@walde.ai/sdk';
import { z } from 'zod';
import { TrackOrderInputSchema } from '../contracts/track-order';
import type { TrackOrderInput, TrackOrderOutput } from '../contracts/track-order';

export class TrackOrder extends WaldeApi<TrackOrderInput, TrackOrderOutput> {
  readonly inputSchema = TrackOrderInputSchema;
  readonly environment = {
    SHIPPING_BASE_URL: WaldeEnv.variable({ schema: z.string().url() }),
    SHIPPING_API_TOKEN: WaldeEnv.secret(),
    SHIPPING_REGION: WaldeEnv.variable().optional(),
    MAX_RETRIES: WaldeEnv.variable({ schema: z.coerce.number() }).optional(),
  };

  async handler(input: TrackOrderInput): Promise<TrackOrderOutput> {
    const { SHIPPING_BASE_URL, SHIPPING_API_TOKEN } = this.env();
    const region = this.env.SHIPPING_REGION.isSome() ? this.env.SHIPPING_REGION.value : 'eu';
    const retries = this.env.MAX_RETRIES.isSome() ? this.env.MAX_RETRIES.value : 3;
    const response = await fetch(`${SHIPPING_BASE_URL}/shipments/${input.orderId}`, {
      headers: { Authorization: `Bearer ${SHIPPING_API_TOKEN}` },
    });
    const body = (await response.json()) as { status: string };
    return { status: body.status, region, retries };
  }
}
```

Names must match `^[A-Z][A-Z0-9_]{1,63}$` and cannot start with `WALDE_`, `AWS_`, or `LAMBDA_`. Inside `handler`, read values synchronously via `this.env.NAME` or take a frozen record of all declared entries via `this.env()`. Required entries resolve to their typed values; optional entries resolve to an `Option`. Never read configuration from `process.env` — secrets are stored encrypted and never placed in `process.env`, and `walde dev` never writes local values to `process.env`. Handlers that share a name must declare the same kind and should share one declaration exported from a module under `dev/cloud/src/`.

After pushing your code, supply values per stage in the hub under Settings › Environment or with `walde env`:

```bash
walde env list
walde env set SHIPPING_BASE_URL https://api.shipping.example
walde env set SHIPPING_API_TOKEN
walde env set SHIPPING_API_TOKEN --from-stdin < token.txt
walde env delete SHIPPING_REGION --confirm
walde env propagate --wait 60
walde env rotate-key --confirm --wait 60
```

Secrets cannot be passed as positional command-line arguments; `walde env set` opens a hidden prompt or reads from `--from-stdin`. Saved values are propagated automatically to every Cloud API Lambda of the stage (subject to AWS Lambda's 4 KB aggregate environment limit, with a 4,000-byte save ceiling).

For local development, place values in `dev/cloud/.env.local` (one `NAME=value` per line, `#` comments and matching quotes stripped, no variable expansion). `walde init` adds `dev/cloud/.env.local` to `.gitignore`, and `walde dev` loads it without touching `process.env` and warns if the file is not git-ignored, readable by group/others, or tracked by git.
