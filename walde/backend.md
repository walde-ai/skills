# Backend: Cloud API handlers and stores

Serverless functions and native document stores the Walde way, plus the map of everything a Walde backend can be. In the workspace you author five backend primitives: Cloud API handlers, which receive validated input, compute a response, and optionally relay a notification or publish an event; scheduled and event-driven tasks, which run when a schedule says so or when an event is published; native document stores, which persist structured documents per site; file stores, which keep the files your handlers store and your visitors upload, and serve them privately or from the site's origin; and feeds, which carry messages from your handlers to the pages that are open. When a feature needs more than handlers, tasks and stores can do, the capability scope below states where that work comes from.

## The backend capability scope

Be explicit about which side of this scope a feature falls on when you plan or scope backend work, because the two sides are built differently.

The native surface covers everything the workspace builds and `walde push` deploys: the static frontend, CMS content and assets, Cloud API handlers with the notification relay, third-party HTTP API calls using declared environment variables and secrets, scheduled tasks, application events and the event-driven tasks that subscribe to them, native document stores, file stores for the files a handler stores, a visitor uploads from the browser, and a page shows from a public store or receives through a download address, and feeds, which change a page while a visitor has it open. Build these directly and feature-complete; no one else is involved.

Beyond the native surface, Walde supports payments, independent running containers, AI agents running as part of the product, storage shapes a document store does not provide — a relational database or a search engine. The workspace does not build these: the Walde team delivers them. When a feature you are scoping needs one, say so before building. State that it will need human work, propose an alternative on the native surface when one exists (data shaped as content or kept in a store, a notification relay or third-party HTTP API call in place of an integration), and ask whether the user wants to go ahead. Scope and build the native parts while that answer is pending.

## One task per file

Walde models backend work around `WaldeTask`, an executable unit with an input schema, triggers, `permissions` (grants on stores and user pools), environment declarations, and a `handler`. `WaldeApi` extends `WaldeTask` as the HTTP-oriented specialization served at `/_walde/api/<kebab-name>`; a plain `WaldeTask` is reached only through its triggers: a schedule, or an application event (see Scheduled tasks and Event-driven tasks below).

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

Use `walde task create --name MyApi --kind api` (or the legacy alias `walde api create --name MyApi`) to scaffold the contracts file, the task file, and the registry entry; it derives the kebab-case file name (`my-api.ts`) and the camelCase registry key (`myApi`) from the class name. An API answers at `/_walde/api/<kebab-name>` unless it declares a `path` (see [Endpoints for outside callers](#endpoints-for-outside-callers)). An API task cannot be named `Ping` or `Sping`: API Gateway answers `/ping` and `/sping` itself as its health check, so the task would never run. `walde task create`, `walde dev`, and `walde push` refuse those names; pick another, such as `PingStatus`. Inside `handler`, `this.context` exposes read-only `execution` (`id`, `taskName`, `taskKind`), `event` (trigger cause metadata), `logger` (structured JSON logging), and `cloud` (notifications and outbound events). Stores and user pools are reached through `this.cloud()`, typed from the handler's `permissions`, as the sections below describe.

Tasks run on Node.js 22, so a task may import the Node.js built-ins (`node:crypto`, `node:fs`, `Buffer`, `process`). The cloud package `walde init` scaffolds declares `@types/node`, which the type-check of `walde push` and `walde dev` needs to resolve them. In a workspace whose `dev/cloud/package.json` lacks it, the push fails with `TS2307: Cannot find module 'node:crypto'` and a hint; run `npm install --save-dev @types/node@22` in `dev/cloud`.

## Memory and timeout

A task runs with 512 MB of memory and stops after 30 seconds. A task that needs more, or that should fail sooner, declares its `runtime`:

```typescript
import { WaldeInput, WaldeRuntime, WaldeSchedule, WaldeTask, WaldeTrigger } from '@walde.ai/sdk';

export class ImportPrices extends WaldeTask {
  readonly inputSchema = WaldeInput.none();
  readonly runtime = WaldeRuntime.dedicated({ memory: 2048, timeout: '10m' });
  readonly triggers = [WaldeTrigger.schedule('nightly', WaldeSchedule.daily().at('02:00').inTimeZone('Europe/Rome'))];

  async handler(): Promise<void> {
    // long work
  }
}
```

| Option | Values | Default |
|---|---|---|
| `memory` | A whole number of megabytes from 256 to 3008. More memory also gives the task more CPU | 512 |
| `timeout` | A whole number followed by `s`, `m`, or `h`, from `'1s'` to `'15m'`; one unit only, so write `'90s'`, not `'1m 30s'` | `'30s'` |

- **HTTP tasks answer within 30 seconds.** A `WaldeApi` may raise its memory or shorten its timeout, but `walde push` refuses a timeout above `'30s'`. Move longer work to a task started by an event: the API emits the event and answers at once.
- **Memory is part of the price.** Compute is billed as duration multiplied by memory, so a task with 2048 MB costs four times as much per second as one with 512. Raise it for work that runs out of memory or gets faster with more CPU.
- **A longer timeout delays retries.** A run that times out is delivered again only after the task's timeout plus two and a half minutes, five times at most. Keep the timeout close to what the work needs.
- **Update every CLI that pushes the project.** A CLI released before this option pushes the task with the defaults, whatever the file declares, so update it on each machine and in CI before you declare a runtime.

Changing either value takes effect with the next `walde push`, also when the code is the same. Two tasks can share one value: export it from a module and assign it in both. With `dedicated` each still gets a Lambda of its own.

## Sharing a Lambda between Cloud APIs

Every task gets a Lambda function of its own unless its runtime says otherwise. Many small APIs can share one, which means fewer cold starts for operations called one after the other. Export one runtime and use it in each API:

```typescript
// dev/cloud/src/runtimes/orders.ts
import { WaldeRuntime } from '@walde.ai/sdk';

export const OrdersRuntime = WaldeRuntime.grouped('orders', { memory: 1024 });
```

```typescript
// dev/cloud/src/apis/delete-order.ts
export class DeleteOrder extends WaldeApi<DeleteOrderInput, DeleteOrderOutput> {
  readonly inputSchema = DeleteOrderInputSchema;
  readonly runtime = OrdersRuntime;
  readonly auth = WaldeAuth.groups('admin');
  readonly permissions = [Orders.grant().write()];
  // ...
}
```

Use `grouped`. It puts together only the tasks that declare the same permissions and the same secrets, so each task keeps exactly the access it declared. With two APIs that read orders and two that write them, `dedicated` deploys four Lambdas and `grouped` two.

`WaldeRuntime.pooled('orders', { memory: 1024 })` puts every task that names it in one Lambda. **In a pool, every task's code can read the secrets of all tasks in the pool, and reach every store, pool, and file any of them may reach.** `this.cloud()` and `this.env` still answer only what the running task declares, but code that bypasses them is not stopped. Choose it only when all the tasks may see everything the others see.

What to know in both kinds:

- **Nothing changes for callers.** Each API keeps its path, its `auth` rule, its types, and its errors, and keeps answering while a push moves it to another Lambda.
- **Only HTTP tasks can share.** `walde push` and `walde dev` refuse a shared runtime on a task with a schedule or an event trigger.
- **Tasks share the process.** A variable at the top level of a common module keeps its value between calls of different tasks. Never keep a caller's data there.
- **Tasks share the plain variables.** The variables of every task in the Lambda are in its environment. Declare what each task reads anyway: a read a task does not declare finds no value, unless another task of the same Lambda declares it.
- **Log through `this.context.logger`.** Its lines carry the task's name and execution id. `console.log` lines carry neither, so in a shared log you cannot tell which task wrote them.
- **One memory size serves all.** The memory and the timeout apply to every task of the runtime, and a small task pays for the memory of the largest. A task that runs out of memory ends the process for the others too.
- **One name, one declaration.** Two tasks that declare the same name with other settings are refused; export one value and use it in both.

## Scheduled tasks

A scheduled task is a plain `WaldeTask` that runs when a schedule says so: a nightly digest, a periodic sync, a monthly cleanup, a one-off launch. You write the schedule as a sentence and never meet a cron expression unless the calendar rule needs one. `walde push` deploys one EventBridge Scheduler schedule per trigger, in the time zone you name.

Scaffold one with `walde task create --kind task --trigger schedule` and say when it runs, through `--every <duration>` (`15m`, `2h`, `1d`) or `--daily <HH:MM>` with `--time-zone <name>`; `--trigger-id <id>` names the trigger (`schedule` by default). The scaffold declares `WaldeInput.none()` and writes no contracts file and no registry entry, because the task has no HTTP contract. Other calendar forms, static inputs and `once` you write by hand:

```typescript
import { ScheduleTriggerSource, WaldeSchedule, WaldeTask, WaldeTrigger } from '@walde.ai/sdk';

export class RegionSync extends WaldeTask<PollInput, void, ScheduleTriggerSource<PollInput>> {
  readonly inputSchema = PollInputSchema; // z.strictObject({ region: z.literal('eu'), maxBatch: z.string() })
  readonly triggers = [
    WaldeTrigger.schedule('poll', WaldeSchedule.every(15).minutes().withInput({ region: 'eu', maxBatch: '100' })),
  ];

  async handler(input: PollInput): Promise<void> {
    const source = this.context.event.source;
    this.context.logger.info('poll', { triggerId: source.triggerId, at: source.scheduledTime, region: source.input.region, batch: input.maxBatch });
  }
}
```

| Declaration | Reads as |
|---|---|
| `WaldeSchedule.every(15).minutes()`, `.every(2).hours()`, `.every(1).days()` | every 15 minutes, every 2 hours, every 1 day |
| `WaldeSchedule.daily().at('08:00').inTimeZone('Europe/Rome')` | every day at 08:00 Europe/Rome |
| `WaldeSchedule.weekly().on('monday', 'friday').at('09:00').inTimeZone('Europe/Rome')` | every monday, friday at 09:00 Europe/Rome |
| `WaldeSchedule.monthly().onDay(1).at('00:00').inTimeZone('Europe/Rome')` | every month on day 1 at 00:00 Europe/Rome |
| `WaldeSchedule.monthly().onLastDay().at('23:59').inTimeZone('UTC')` | every month on the last day at 23:59 UTC |
| `WaldeSchedule.once('2026-12-31T23:00:00').inTimeZone('Europe/Rome')` | once at 2026-12-31T23:00:00 Europe/Rome |
| `WaldeSchedule.cron('0 9 ? * MON-FRI *').inTimeZone('Europe/Rome')` | the expression, in Europe/Rome |

A calendar schedule is a step until `inTimeZone` completes it, so the compiler refuses `WaldeSchedule.daily().at('08:00')` where a trigger is due. Every factory validates its argument when it runs and throws `WaldeValidationError` naming the value; a time zone is a name `Intl.DateTimeFormat` accepts, such as `Europe/Rome` or `UTC`. A trigger's id names its schedule on the platform, so it never changes for the same trigger, and two triggers of one task never share an id.

### What a schedule means at run time

An `every` schedule is an elapsed-time interval, not a calendar rule: it first runs when the deploy creates it and then once per interval counted from that moment, so `every(15).minutes()` never runs on a quarter hour, and `every(1).days()` is always 24 hours. A calendar schedule (`daily`, `weekly`, `monthly`, `cron`) and a `once` schedule name a wall-clock time in their zone, and each run starts within sixty seconds of it; `this.context.event.source.scheduledTime` carries the nominal instant.

Daylight-saving time follows the zone: a wall time the clocks skip is not run that day, a wall time they repeat runs once, at its second occurrence, and a zone without daylight-saving time never shifts.

### Ordering, retries and idempotency

The runs of one schedule happen one at a time and in order, so a slow run delays the next tick instead of overlapping it, and the schedules of one task run in parallel only across triggers. A failing run is delivered five times and then set aside in the task's dead-letter queue for fourteen days; a tick Scheduler cannot deliver is retried for a day. Make the handler idempotent, and use `scheduledTime` to decide what to do with stale work.

### Static inputs

A schedule can carry a static input that every run delivers as the task's input, with `.withInput({...})`. The task then names its source type with the input (`ScheduleTriggerSource<PollInput>` above), so `this.context.event.source.input` is typed and narrowed with the source, and the handler's argument is the same value. `walde push` refuses a static input the task's `inputSchema` does not accept, and a `once` schedule less than five minutes ahead.

### Local development

Under `walde dev` a schedule never fires by itself. The server lists every trigger at startup and runs one only when asked, with `walde task run <task> --trigger <triggerId>`: it delivers a tick through the same runtime a deployed schedule uses, prints the outcome, and exits 0 when the task succeeded and 1 otherwise. See the CLI file of this skill for the command.

## Event-driven tasks

An event-driven task is a plain `WaldeTask` that runs when another task of the same site publishes an application event: a lead is created, an order is paid, a quote is accepted. It is how work is decoupled: the publisher never names its subscribers, and a subscriber is added without touching the publisher. `walde push` deploys one queue and one subscription per task with event triggers on the site's own bus; nothing is provisioned by hand.

Define an event once, with the schema of its payload, in a contracts file that every publisher and subscriber imports. The publisher and every subscriber then share one type and one schema:

```typescript
// dev/cloud/src/contracts/lead-created.ts
import { WaldeEvent } from '@walde.ai/sdk';
import { z } from 'zod';

export const LeadCreatedPayloadSchema = z.strictObject({ leadId: z.string().min(1) });
export type LeadCreatedPayload = z.infer<typeof LeadCreatedPayloadSchema>;
export const LeadCreated = WaldeEvent.define({ name: 'lead.created', payload: LeadCreatedPayloadSchema });
```

An event name is lowercase letters and digits in dot-separated groups, at most 64 characters (`lead.created`, `order.paid.v2`). The prefixes `notification.` and `walde.` belong to the platform and are refused.

Scaffold a subscriber with `walde task create --kind task --trigger event --event lead.created`; `--trigger-id <id>` names the trigger (`on-lead-created` by default). The scaffold writes the definition file with an empty `z.strictObject({})` payload under a TODO, so define the payload there first; it refuses to overwrite a definition the workspace already holds, in which case import the existing constant and write the task by hand. The task takes its `inputSchema` and its input type from the definition, and names its source type with the payload so `this.context.event.source.input` is typed:

```typescript
// dev/cloud/src/tasks/sync-crm.ts
import { EventTriggerSource, WaldeTask, WaldeTrigger } from '@walde.ai/sdk';
import { LeadCreated, LeadCreatedPayloadSchema } from '../contracts/lead-created';
import type { LeadCreatedPayload } from '../contracts/lead-created';

export class SyncCrm extends WaldeTask<LeadCreatedPayload, void, EventTriggerSource<LeadCreatedPayload>> {
  readonly inputSchema = LeadCreatedPayloadSchema;
  readonly triggers = [WaldeTrigger.event('on-lead', LeadCreated)];

  async handler(input: LeadCreatedPayload): Promise<void> {
    const source = this.context.event.source;
    await crm.upsert(source.input.leadId, { runId: this.context.event.id, publishedAt: source.publishedAt });
  }
}
```

Publish from any handler, an API's included, with one line. The payload is validated against the event's schema when the future is created — a bad payload throws `WaldeValidationError` naming the event — and validated again when each subscriber receives it:

```typescript
const published = await this.context.cloud.events().emit(LeadCreated, { leadId: input.email }).resolve();
if (published.isErr()) {
  throw new Error(published.error.message);
}
```

The result says only that the bus accepted the event; it never says what a subscriber did.

### What an event means at run time

Delivery is at least once and in no particular order: make a handler idempotent with `this.context.event.id`, which is the publication's id and the same on every redelivery. `source.publisher` names what published the event and `source.publishedAt` when. A payload a subscriber's `inputSchema` refuses goes straight to that task's dead-letter queue. All the event triggers of one task run at most ten at a time together.

An event's name is the identity of its schema. Inside a name the payload may grow with optional fields, because every subscriber deploys with the publisher; a change a subscriber deployed from an earlier push would refuse takes a new name, by convention with a version suffix (`lead.created.v2`), published beside the old one while subscribers move.

A task may hold several triggers, each under its own id: a schedule and events, or several events. Name the source types with their inputs and narrow on `source.kind`:

```typescript
type SyncCrmSources = ScheduleTriggerSource<PollInput> | EventTriggerSource<LeadCreatedPayload>;

export class SyncCrm extends WaldeTask<PollInput | LeadCreatedPayload, void, SyncCrmSources> {
  readonly inputSchema = z.union([PollInputSchema, LeadCreatedPayloadSchema]);
  readonly triggers = [
    WaldeTrigger.schedule('poll', WaldeSchedule.every(15).minutes().withInput({ reason: 'timer' })),
    WaldeTrigger.event('on-lead', LeadCreated),
  ];

  async handler(input: PollInput | LeadCreatedPayload): Promise<void> {
    const source = this.context.event.source;
    if (source.kind === 'schedule') {
      await crm.resyncAll({ runId: this.context.event.id, for: source.scheduledTime });
      return;
    }
    await crm.upsert(source.input.leadId, { runId: this.context.event.id });
  }
}
```

Two triggers of one task never subscribe to the same event name, and a trigger's id never changes its event.

### Local development

Under `walde dev` publishing delivers to the subscribed tasks in process, through the same runtime a deployed queue uses. The server lists each event trigger at startup and logs the relay:

```text
Local trigger: sync-crm/on-lead  event  lead.created  (emit: walde event emit lead.created --data '{…}')
Local events: this.context.cloud.events().emit(...) and walde event emit deliver to the subscribed tasks of this process.
[event] lead.created 94d1b0f2-1c1e-4a3a-9d0b-2f3f6c7c8e9a published by submit-lead
[event] lead.created -> sync-crm/on-lead succeeded (8 ms)
```

`walde event emit <name> --data '<json>'` publishes from the terminal and prints one line per subscriber with its outcome. See the CLI file of this skill for the command.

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

One kind of API is the exception: with `WaldeInput.rawRequest()` nothing is parsed or validated, and the handler receives the request as it arrived (see Webhooks from other services).

To unit-test a task without deploying it, `@walde.ai/sdk/node` exports `createTaskContext`, `RecordingTaskLogger`, and `invokeTask`, which run the task through the same runtime the deployed Lambda uses.

## The registry and the frontend call chain

`dev/ui/types/walde-cloud-api/index.d.ts` maps every API task to its input and output types so the frontend chain is type-checked end to end through `typeRoots`. The CLI manages the file through `walde task create` (and `walde api create`); add entries by running the command, not by hand:

```typescript
// dev/ui/types/walde-cloud-api/index.d.ts — managed by the walde CLI
import type {} from '@walde.ai/sdk';
import type { MyApiInput, MyApiOutput } from '../../../cloud/src/contracts/my-api';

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

The method name maps to the API's name, and the call goes to the API's URL: `/_walde/api/<kebab-name>`, or the `path` the API declares, which the SDK reads from the site's public manifest. The method stays the same when the path changes. The call is a GET when the registered input type is `undefined` and the method is called without arguments; any other input makes it a POST with the input as the raw JSON body. The response uses the standard envelope: success returns `{ payload, metadata: {} }` and the chain resolves to `ok(payload)`; an error status returns `{ payload: {}, metadata: { error } }` and the chain resolves to `err(message)`. Until an API is created, `walde.cloud().api()` returns an empty object with no methods.

A call never mutates its input, so the method accepts the registered input deeply `readonly`: pass a `readonly T[]` (from a Vue store, say), or one nested inside an object, as it is, without copying or casting. The resolved output keeps the registered type.

When a handler throws, the deployed endpoint answers `500` with `Internal error (error id <id>)` in `metadata.error`, the same id in `metadata.errorId`, and `internal` in `metadata.code`. When the task cannot run as deployed, most often because a required environment entry has no value on that stage, it answers `Task misconfigured (error id <id>)` with the code `misconfigured` and never runs the handler; the response names no entry, and `walde deploy status` or `walde env list` lists the entries to set. Read `error.code` from `resolveDetailed()` to show "not configured yet" instead of a generic failure. The thrown message stays in the function's log under that id and never reaches the caller, so a library error carrying a connection string or an internal host is not exposed. Read the id from the call's `resolveDetailed()`, which answers the same failure as `resolve()` but as a `WaldeCloudApiError` with `message`, `errorId` (unset when the failure has none), `statusCode`, and the whole `metadata`; `resolve()` keeps answering the message string. Show the error id to the user or log it in the frontend, so a failure can be traced: `walde cloud error <errorId>` (see `cli.md`) or `admin.site({ id }).taskErrors().find({ errorId })` (see `admin.md`) returns the task, the message, and the stack for an id from the last 30 days. If the id is not found, send it to Walde support, who can search further back. Only `walde dev` returns the thrown message, for local debugging. To show a caller a refusal of its own, throw `WaldeForbiddenError` (a `403` with its message) or let `inputSchema` refuse the input (a `400`); never rely on a thrown message reaching the frontend.

An API that takes the raw request has no method on `walde.cloud().api()`: it is called by other services, not by your frontend. Its registry entry stays as the CLI wrote it.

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

A client typed with more grants, or with more capabilities on a resource, is assignable to a helper's narrower `WaldeCloud`, whatever the order of the grant list: a composition root typed `WaldeCloud<[typeof LeadsRead, typeof ArticlesWrite]>` passes straight to `latestLeads`, with no cast. A client missing a grant or capability the helper names does not compile.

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

## File stores

A file store keeps the files your handlers generate or receive as data, such as contracts and PDFs, generated reports, and exports, and the files your visitors upload, such as avatars and attachments. Scaffold one with `walde files create --name Contracts`, or `walde files create --name Avatars --public --accept image/png --accept image/jpeg` for a public store; the command writes one file per store under `dev/cloud/src/files/`, named by the file (one to sixty lowercase letters, digits, or dashes). The file exports exactly one class by name, named the PascalCase form of the file stem with no suffix, never as a default export. An empty subclass is a valid private store that accepts any content type up to 10 MiB and is protected against removal:

```typescript
// dev/cloud/src/files/contracts.ts
import { WaldeFiles } from '@walde.ai/sdk';

export class Contracts extends WaldeFiles {}

// dev/cloud/src/files/reports.ts
export class Reports extends WaldeFiles {
  static readonly accept = ['application/pdf'];        // default WaldeFiles.ANY_CONTENT_TYPE
  static readonly maxSizeBytes = 50 * 1024 * 1024;      // default 10 MiB, at most WaldeFiles.MAX_SIZE_BYTES (5 GiB)
}
```

| Setting | Default | Rule |
|---|---|---|
| `access` | `WaldeFiles.PRIVATE` | A private file is reachable only through a download target a handler mints. `WaldeFiles.PUBLIC` serves every file at `/_walde/files/<store>/<path>` on the site's origin. Fixed once deployed: a push that changes it is refused with `files/access-change`, so declare a new store instead. |
| `accept` | `WaldeFiles.ANY_CONTENT_TYPE` (private stores only) | At most 50 entries, each a lowercase `type/subtype` or `type/*`; a public store declares it, with exact members of the closed list below. A content type matches when, lowercased and cut at `;`, it equals an entry or shares the type of a `type/*` entry. |
| `maxSizeBytes` | `WaldeFiles.DEFAULT_MAX_SIZE_BYTES` | An integer from 1 to `WaldeFiles.MAX_SIZE_BYTES`. |
| `terminationProtection` | `WaldeFiles.TERMINATION_PROTECTION_ENABLED` | While on, a push that stops declaring the store and a site deletion are refused. |

A file store is not an asset. An asset is media that belongs to CMS content or the UI, uploaded through the hub or pushed for automation, and served publicly under `/_walde/assets/`. A file store holds files your backend and your visitors produce, private by default, and only a handler decides who may write or read one.

### Public file stores

A public store serves its files from the site's own origin, where a browser runs script, so it is safe by default:

```typescript
// dev/cloud/src/files/avatars.ts
export class Avatars extends WaldeFiles {
  static readonly access = WaldeFiles.PUBLIC;
  static readonly accept = ['image/png', 'image/jpeg', 'image/webp'];
  static readonly maxSizeBytes = 2 * 1024 * 1024;
}
```

- Every `accept` entry is an exact member of `WaldeFiles.PUBLIC_SAFE_CONTENT_TYPES`: the raster images (`image/jpeg`, `image/png`, `image/gif`, `image/webp`, `image/avif`, `image/bmp`, `image/x-icon`, `image/vnd.microsoft.icon`, `image/heic`, `image/heif`, `image/tiff`), video (`video/mp4`, `video/webm`, `video/ogg`, `video/quicktime`), audio (`audio/mpeg`, `audio/mp4`, `audio/ogg`, `audio/wav`, `audio/webm`, `audio/aac`, `audio/flac`), fonts (`font/woff`, `font/woff2`, `font/ttf`, `font/otf`), and five documents (`application/pdf`, `text/plain`, `text/csv`, `application/json`, `application/zip`). A pattern, `*/*`, or any other type fails the push, so `image/svg+xml`, `text/html`, and XML are never public.
- A document is served as a download; images, video, audio, and fonts render inline. Every answer carries `X-Content-Type-Options: nosniff`. To show a document inside the page, fetch it and render it from an object URL.
- A public file is cached at the edge for five minutes. Replacing a file at the same path shows within five minutes; when a change must show at once, write a new path and point the page at it.
- In the page, `walde.files('avatars').url('users/ada.png')` answers the file's address on the current site, naming the store by its file name; the page never imports the class. It does not compile on a private store. See the frontend file of this skill.

### Using a file store in a handler

Grant the store in `readonly permissions`: `.read()` covers `get`, `read`, `list`, and `downloadTarget`; `.write()` covers `put`, `delete`, and `uploadTarget`. An ungranted operation fails to compile, and at run time resolves to `WaldeFilesAccessError` before any request leaves the handler, in the deployed Lambda and under `walde dev`.

```typescript
// dev/cloud/src/tasks/save-contract.ts
import { WaldeApi } from '@walde.ai/sdk';
import { Contracts } from '../files/contracts';
import { SaveContractInputSchema } from '../contracts/save-contract';
import type { SaveContractInput } from '../contracts/save-contract';

export class SaveContract extends WaldeApi<SaveContractInput, { path: string }> {
  readonly inputSchema = SaveContractInputSchema;
  readonly permissions = [Contracts.grant().write()];

  async handler(input: SaveContractInput) {
    const pdf = await renderContract(input);           // your code: returns a Uint8Array
    const saved = await this.cloud()
      .files(Contracts)
      .put(`${input.companyId}/${input.id}.pdf`, { body: pdf, contentType: 'application/pdf' })
      .resolve();
    if (saved.isErr()) {
      throw saved.error;
    }
    return { path: saved.value.path };
  }
}
```

| Operation | Grant | Answers |
|---|---|---|
| `put(path, { body, contentType })` | `write` | The stored `WaldeFile`: `path`, `size`, `contentType`, `modifiedAt`. Replaces a file at the same path. `body` is a `Uint8Array` or a string, written as UTF-8; `contentType` is required and kept verbatim. |
| `get(path)` | `read` | An `Option` of the `WaldeFile`. |
| `read(path, { maxBytes })` | `read` | An `Option` of `{ contentType, size, body }`, `body` a `Uint8Array`. A file over `maxBytes` resolves to `too-large` before any byte loads. |
| `list(prefix)` | `read` | One page `{ items, nextCursor }` in key order, items carrying `path`, `size`, and `modifiedAt`; chain `.limit(n)` (1 to 1,000, default 1,000) and `.cursor(c)`. `nextCursor` is `''` on the last page. |
| `downloadTarget(path)` | `read` | `{ path, url, expiresAt }`, valid for five minutes. |
| `delete(path)` | `write` | Succeeds when the file is already gone. |
| `uploadTarget(path, { contentType })` | `write` | `{ path, method, url, fields, expiresAt }`, valid for ten minutes, for a browser upload (below). |

A path is one to ten segments joined by `/`; a segment starts with a letter or a digit and continues with letters, digits, `.`, `_`, or `-`, up to 128 characters, and the whole path is at most 512 bytes. A path that breaks the rule throws `WaldeValidationError` when the operation is created. When a visitor influences a path, build it from data you trust or validate it first.

| Error | When |
|---|---|
| `WaldeFilesError`, reason `content-type-refused` | `put` or `uploadTarget` with a content type `accept` does not match |
| `WaldeFilesError`, reason `too-large` | `put` over `maxSizeBytes`, or `read` over `maxBytes` |
| `WaldeFilesError`, reason `file-not-found` | `downloadTarget` of a path with no file |
| `WaldeFilesAccessError` | An operation no grant covers |
| `WaldeFilesEngineError` | The storage or the signing failed |

Two writes to one path keep the last one whole; a read, a delete, and a listing see a completed write at once. When a file must never be overwritten, generate a fresh path.

### Download targets

A download target hands a private file to a visitor: the handler returns it as its output, and the page opens the `url` while it is valid. It lasts five minutes. Treat the `url` as opaque: it names one file. Walde signs it; you never handle a credential or a lifetime.

```typescript
// dev/cloud/src/tasks/download-contract.ts
import { WaldeApi, WaldeAuth } from '@walde.ai/sdk';
import type { WaldeDownloadTarget } from '@walde.ai/sdk';
import { Contracts } from '../files/contracts';
import { DownloadContractInputSchema } from '../contracts/download-contract';
import type { DownloadContractInput } from '../contracts/download-contract';

export class DownloadContract extends WaldeApi<DownloadContractInput, WaldeDownloadTarget> {
  readonly inputSchema = DownloadContractInputSchema;
  readonly auth = WaldeAuth.groups('admins');
  readonly permissions = [Contracts.grant().read()];

  async handler(input: DownloadContractInput) {
    const download = await this.cloud()
      .files(Contracts)
      .downloadTarget(`${input.companyId}/${input.id}.pdf`)
      .resolve();
    if (download.isErr()) {
      throw download.error;                            // WaldeFilesError, reason file-not-found
    }
    return download.value;
  }
}

// dev/ui/src/views/ContractPage.vue, script setup
const result = await walde.cloud().api().downloadContract({ companyId: 'acme', id: '42' }).resolve();
if (result.isOk()) {
  window.open(result.value.url);
}
```

A file too large to read inside a handler is handed over the same way.

### Upload targets

A visitor's file never passes through a handler's input. The handler mints an upload target for one path and one content type, and the page uploads the file straight to the storage, which refuses a file of another type or over the store's `maxSizeBytes`. The handler decides who writes what: build the path from data you trust, here the signed-in user's id, never from a path the visitor sends.

```typescript
// dev/cloud/src/tasks/avatar-upload.ts
import { WaldeApi, WaldeAuth } from '@walde.ai/sdk';
import type { WaldeUploadTarget } from '@walde.ai/sdk';
import { Members } from '../user-pools/members';
import { Avatars } from '../files/avatars';
import { AvatarUploadInputSchema } from '../contracts/avatar-upload';
import type { AvatarUploadInput } from '../contracts/avatar-upload';

export class AvatarUpload extends WaldeApi<AvatarUploadInput, { target: WaldeUploadTarget }> {
  readonly inputSchema = AvatarUploadInputSchema;     // z.strictObject({ contentType: z.string().min(1) })
  readonly auth = WaldeAuth.pool(Members);
  readonly permissions = [Avatars.grant().write()];

  async handler(input: AvatarUploadInput) {
    const target = await this.cloud()
      .files(Avatars)
      .uploadTarget(`users/${this.user().id}.png`, { contentType: input.contentType })
      .resolve();
    if (target.isErr()) {
      throw target.error;                              // WaldeFilesError, reason content-type-refused
    }
    return { target: target.value };
  }
}
```

The target lasts ten minutes and works for its one path until then, for whoever holds it: when a visitor must not overwrite a file, mint targets for fresh paths. Treat `url` and `fields` as opaque, and upload with `walde.files().upload(target, file)` in the page (see the frontend file of this skill). An upload to a private store is read back through `downloadTarget`.

### Termination protection and local development

Removing or renaming a file store file deletes its files on the next push. While termination protection is on, that push fails and names the store: first set `static readonly terminationProtection = WaldeFiles.TERMINATION_PROTECTION_DISABLED` and push, then remove the file and push again. A site deletion is refused the same way while a protected file store exists. `walde push` prints the file stores the deploy created, updated, or deleted (`1 file store created`).

Under `walde dev`, each file store keeps its files under `dev/cloud/.walde/files/<store>/<path>`, logs one line per store (`Local file store: contracts (dev/cloud/.walde/files/contracts)`), enforces `accept` and `maxSizeBytes` as deployed, and answers download targets, upload targets, and a public store's addresses at the dev server's own origin, so a page uploads and shows files locally exactly as deployed. After a push, the `walde files` commands list, seed, inspect, and remove a site's files (see the CLI file of this skill). Local files never reach AWS and stay off git with the rest of `dev/cloud/.walde/`.

## Feeds

A feed changes a page while it is open. A handler publishes a typed message, and every page that listens at that moment receives it, usually within a second. Use one when a page must change because of something that happened on the server: an order that ships, a scoreboard, a comment by another visitor, the progress of an import. Do not use one for:

- a value the page reads once: call a Cloud API;
- a message that must not be lost: a feed keeps nothing, so a page that was closed or offline never receives what it missed. Keep the data in a store, and let the feed say that it changed;
- a message from one browser to another: a page cannot publish. It calls a Cloud API, which checks the caller and publishes.

### Declaring a feed

Scaffold one with `walde feed create --name OrderStatus --pool customers --param orderId`, or `walde feed create --name Announcements --public` for a feed everyone may listen to. The command writes one file under `dev/cloud/src/feeds/`, named by the feed (one to fifty lowercase letters, digits, or dashes, starting with a letter). The file exports exactly one class by name, the PascalCase form of the file stem with no suffix, never as a default export.

```typescript
// dev/cloud/src/feeds/order-status.ts
import { WaldeAuth, WaldeFeed } from '@walde.ai/sdk';
import type { WaldeFeedSubscriber } from '@walde.ai/sdk';
import { z } from 'zod';
import { OrdersStore } from '../stores/orders';
import { CustomersUserPool } from '../user-pools/customers';

export class OrderStatus extends WaldeFeed {
  readonly params = z.object({ orderId: z.string() });
  readonly message = z.object({ status: z.enum(['paid', 'shipped', 'delivered']) });
  readonly auth = WaldeAuth.pool(CustomersUserPool);
  readonly permissions = [OrdersStore.grant().read()];

  // Decides whether this user may listen with these parameters
  async authorize({ user, params }: WaldeFeedSubscriber<this>): Promise<boolean> {
    const found = await this.cloud().store(OrdersStore).get({ orderId: params.orderId }).resolve();
    return found.isOk() && found.value.isSome() && found.value.value.customerId === user.id;
  }
}

// dev/cloud/src/feeds/announcements.ts
import { WaldeAuth, WaldeFeed, WaldeInput } from '@walde.ai/sdk';
import { z } from 'zod';

export class Announcements extends WaldeFeed {
  readonly params = WaldeInput.none();
  readonly message = z.object({ text: z.string() });
  readonly auth = WaldeAuth.public();
}
```

| Member | Rule |
|---|---|
| `params` | Required. Splits the feed into streams: a page that asks for order 42 receives the messages of order 42 alone. An object schema whose values are strings, numbers, or booleans, at most 1,024 bytes, without defaults or transforms; `WaldeInput.none()` for a feed with one stream. |
| `message` | Required. An object schema, at most 64 KiB as JSON. Send what changed or its id, never a whole list. |
| `auth` | Required, with no default. The rules are those of a Cloud API (see "Securing Cloud APIs"): `WaldeAuth.public()`, `.pool(...)`, `.groups(...)`, and the others. |
| `authorize` | Required when the feed has parameters and is not public. Answers `true` to admit; `false`, an exception, and more than 8 seconds each refuse. Write `readonly authorize = WaldeFeed.ANY_PARAMS` instead when every user the rule admits may use any value, never when a parameter names something that belongs to one user. |
| `permissions` | The grants `authorize` uses. A feed cannot hold a grant to publish. |

Under `WaldeAuth.optional()` the `user` that `authorize` receives is an `Option`. A site holds at most 50 feeds, and the push names the limit when it is reached.

### Publishing from a handler

Grant the feed in `readonly permissions`, change the data first, then publish:

```typescript
// dev/cloud/src/tasks/ship-order.ts
import { WaldeApi, WaldeAuth } from '@walde.ai/sdk';
import { ShipOrderInputSchema } from '../contracts/ship-order';
import type { ShipOrderInput } from '../contracts/ship-order';
import { OrderStatus } from '../feeds/order-status';
import { OrdersStore } from '../stores/orders';

export class ShipOrder extends WaldeApi<ShipOrderInput, { orderId: string }> {
  readonly inputSchema = ShipOrderInputSchema;
  readonly auth = WaldeAuth.groups('staff');
  readonly permissions = [OrdersStore.grant().write(), OrderStatus.grant().publish()];

  async handler({ orderId, customerId }: ShipOrderInput) {
    const saved = await this.cloud().store(OrdersStore).put({ orderId, customerId, status: 'shipped' }).resolve();
    if (saved.isErr()) {
      throw saved.error;
    }
    const published = await this.cloud().feed(OrderStatus, { orderId }).publish({ status: 'shipped' }).resolve();
    if (published.isErr()) {
      this.context.logger.warn('the order shipped, and open pages were not told', { reason: published.error.reason });
    }
    return { orderId };
  }
}
```

A feed without parameters takes no second argument: `this.cloud().feed(Announcements).publish({ text: 'We open at nine' })`. A successful publication answers `{ id, publishedAt }`, also when nobody listens. The SDK already tries three times, so a failure is a value to log and not a reason to fail the visitor's request: a page loads the current data again when it reconnects.

| Error | When |
|---|---|
| `WaldeFeedMessageError`, reason `params-invalid`, `message-invalid`, or `message-too-large` | The parameters or the message do not fit the feed's schemas or limits |
| `WaldeFeedPublishError`, reason `throttled`, `unavailable`, or `refused` | The message was not accepted after the attempts |
| `WaldeFeedAccessError`, thrown | The handler holds no grant for the feed. It also fails to compile. |

### Who can read what

Everyone can read every message of a public feed. On a feed with a rule, a user who loses access goes on receiving messages for a while, because access is checked when a page starts to listen and then every fifteen minutes: up to 18 minutes for what `authorize` reads, and up to 23 minutes for a user removed from a group. A visitor who keeps an old sign-in token on purpose can stretch the second case to about 75 minutes. For sensitive data publish only that something changed, such as `{ changedId }`, and let the page read the data through a Cloud API with `auth`.

### Removal and local development

Removing or renaming a feed file ends the feed on the next push, and the pages that listen to it receive the error `unknown-feed`. A feed keeps no data, so nothing protects it. `walde push` prints the feeds the deploy created or deleted (`1 feed created`).

`walde dev` serves the feeds with the same rules as a deployed site. It prints who may listen (`Feeds: announcements (public), order-status (customers)`) and one line per subscription, message, and refusal, with the cause of a refusal, which a deployed site does not tell the page. `walde feed listen` and `walde feed publish` watch and send messages from the terminal (see the CLI file of this skill). A page opened on another device through the network address of Vite receives no local messages. To listen from a page, see "Live updates" in the frontend file of this skill.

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

#### Branding the Google sign-in screen

Whenever you set up a user pool with Google sign-in, tell the user that Google's account chooser names the sign-in address by default, a long `…auth.<region>.amazoncognito.com` host, instead of their app. Suggest they brand it, and explain briefly how:

1. In the Google Cloud project that owns the OAuth client, open **Google Auth Platform › Branding** (the OAuth consent screen).
2. Set the **App name** to the name users know, upload a logo, and fill in the support email, the home page, the privacy policy and terms links, and the developer contact.
3. Under **Authorized domains**, add the site's own domain and `amazoncognito.com`.
4. Submit the app for **brand verification**.

Make clear that the name and logo appear only after Google verifies the brand. Until then the account chooser keeps showing the sign-in address. Verification is a review by Google that takes a few business days, and it requires the user to prove they own the authorized domains in Google Search Console. The sign-in address is on `amazoncognito.com`, a domain no customer can prove they own, so Google may decline the verification or keep showing that address. Say so plainly rather than promising the app name. A sign-in address on the site's own domain is not available yet.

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

## Endpoints for outside callers

An API answers at `/_walde/api/<kebab-name>`. When another service stores the URL, give the API a fixed one with `path`:

```typescript
export class StripeWebhook extends WaldeApi<StripeWebhookInput, void> {
  readonly path = 'webhooks/stripe';   // https://<site>/_walde/api/webhooks/stripe
```

- Write only what follows `/_walde/api/`: 1 to 5 parts joined by `/`, at most 120 characters. Each part has 1 to 60 lowercase letters, digits, or dashes, with no dash at either end. There are no parameters and no wildcards, and the first part cannot be `ping` or `sping`.
- The path replaces the name in the URL, so `/_walde/api/stripe-webhook` answers `404`. So do a trailing slash, another letter case, and an extra part. The file, the logs, and `walde.cloud().api().<name>()` keep the name.
- Two APIs cannot share a path, and a path cannot be the name of another API.
- `path` belongs to `WaldeApi`; a plain `WaldeTask` has no URL.

A path is public knowledge and proves nothing about the caller. The site publishes it in its public manifest, so a path that is hard to guess protects nothing. `auth` says who may call the API, on a custom path as on any other: declare `WaldeAuth.public()` for a caller without a Walde session, and check in the handler who sent the request (see [Webhooks from other services](#webhooks-from-other-services)).

An outside caller cannot do everything over a Cloud API:

| What the caller needs | What happens |
|---|---|
| A JSON body by `POST` | Works, checked by `inputSchema`. Use `z.object`, not `z.strictObject`, because the sender may add members |
| The raw body, the request headers, the query string, or a body that is not JSON | Works with `WaldeInput.rawRequest()` alone |
| A method other than `GET` and `POST` | `404` |
| A plain-text answer, such as a verification challenge | Not possible: the answer is always the JSON envelope |
| A call from a page on another origin | Works by design for a public API: any website can call it from a visitor's browser and read the answer, because every answer of a handler carries `Access-Control-Allow-Origin: *`. This covers a `GET`, and a `POST` with the content type `text/plain`. A call that needs a preflight, such as one with an `Authorization` header or with `Content-Type: application/json`, is blocked, because `OPTIONS` is not answered |

Senders deliver an event again when they get no answer in time or an error, and sometimes without a reason. Make the work idempotent on the event's id.

Everybody can call a public URL, from a script or from any website, and every request that reaches the handler is charged, one that `inputSchema` refuses included. No firewall and no limit per URL stands in front of it. Check the input strictly, such as the format of an id, before any call to another service.

### Changing a path

One push replaces the old URL, and a caller that still uses it gets `404`. When somebody else stores the URL, change it in three steps, from a default URL to a custom one too:

1. Move the handler's logic to an interactor, and add a second API file with the new path that calls it. Push.
2. Change the URL at the caller, and wait until the old one receives no more requests.
3. Delete the first file. Push.

Before the first path of a project, update two things. Everybody who pushes needs a CLI that knows paths, because an older one ignores `path` and publishes the API at its name again. A frontend that calls the API needs a current `@walde.ai/sdk`, because an older one calls the name. A page that is open during the push calls the old path until it is reloaded.

## Webhooks from other services

Stripe, GitHub, Shopify, and similar services sign the exact bytes of a webhook's body and send the signature in a header. Without a check of that signature, anyone who knows the URL can send a false "payment succeeded". Declare `WaldeInput.rawRequest()` to receive the request as it arrived: `method`, `path`, `query`, `headers`, `header(name)`, `body` (the bytes), and `text()`.

Scaffold the API with `walde task create --name StripeWebhook --kind api`, then replace the generated input type and schema:

```typescript
// dev/cloud/src/contracts/stripe-webhook.ts
import type { WaldeRawRequest } from '@walde.ai/sdk';
import { z } from 'zod';

export type StripeWebhookInput = WaldeRawRequest;
export type StripeWebhookOutput = void;

// z.object, not z.strictObject: Stripe sends many more members and may add others.
export const StripeEventSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.object({ object: z.object({ id: z.string() }) }),
});
```

```typescript
// dev/cloud/src/domain/verify-stripe-signature.ts
import { createHmac, timingSafeEqual } from 'node:crypto';
import { WaldeForbiddenError } from '@walde.ai/sdk';
import type { WaldeRawRequest } from '@walde.ai/sdk';

const TOLERANCE_SECONDS = 300;

export function verifyStripeSignature(request: WaldeRawRequest, secret: string, nowSeconds: number): void {
  const header = request.header('stripe-signature');
  const entries = (header.isSome() ? header.value : '').split(',').map((entry) => entry.trim().split('='));
  const timestamp = entries.filter(([key]) => key === 't').map(([, value = '']) => value)[0] ?? '';
  const signatures = entries
    .filter(([key, value = '']) => key === 'v1' && /^[0-9a-f]{64}$/.test(value))
    .map(([, value = '']) => Buffer.from(value, 'hex'));

  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(request.body).digest();
  const authentic = signatures.some((signature) => timingSafeEqual(signature, expected));
  const recent = Math.abs(nowSeconds - Number(timestamp)) <= TOLERANCE_SECONDS;
  if (!authentic || !recent) {
    throw new WaldeForbiddenError('the signature is not valid.');
  }
}
```

```typescript
// dev/cloud/src/tasks/stripe-webhook.ts
import { WaldeApi, WaldeAuth, WaldeEnv, WaldeInput } from '@walde.ai/sdk';
import { InvoicePaid } from '../contracts/invoice-paid';
import { StripeEventSchema } from '../contracts/stripe-webhook';
import type { StripeWebhookInput } from '../contracts/stripe-webhook';
import { verifyStripeSignature } from '../domain/verify-stripe-signature';

export class StripeWebhook extends WaldeApi<StripeWebhookInput, void> {
  readonly path        = 'webhooks/stripe';
  readonly auth        = WaldeAuth.public();        // Stripe has no Walde session
  readonly inputSchema = WaldeInput.rawRequest();   // the input is the request as it arrived
  readonly environment = { STRIPE_WEBHOOK_SECRET: WaldeEnv.secret() };

  async handler(request: StripeWebhookInput): Promise<void> {
    // First the signature, then the content.
    verifyStripeSignature(request, this.env.STRIPE_WEBHOOK_SECRET, Date.now() / 1000);

    const event = StripeEventSchema.parse(JSON.parse(request.text()));
    if (event.type !== 'invoice.paid') {
      return;                                       // 200: Stripe must not send it again
    }

    // Start the work and answer. A failure here answers 500, and Stripe sends the event again.
    const published = await this.context.cloud.events()
      .emit(InvoicePaid, { invoiceId: event.data.object.id, stripeEventId: event.id })
      .resolve();
    if (published.isErr()) {
      throw new Error(published.error.message);
    }
  }
}
```

`InvoicePaid` is an application event with the payload `{ invoiceId, stripeEventId }`, and a task that subscribes to it does the work (see Event-driven tasks). Register `https://<site>/_walde/api/webhooks/stripe` with Stripe.

Follow these rules in every webhook:

- Check the signature first, over `request.body`. Parse only afterwards, and put no payload into an error message, because thrown messages are logged.
- Compare signatures with `timingSafeEqual`, never with `===`. It throws when the lengths differ, so accept only well-formed signatures before it.
- Refuse a false signature with `WaldeForbiddenError`, which answers `403`. Any other error answers `500`, which most senders treat as "try again".
- Make the work idempotent on something inside the signed body, such as the event id: the same delivery may arrive twice. Do the recording in the task that does the work. Stripe signs a timestamp, so an old event can be refused; GitHub and Shopify sign the body alone, and their delivery ids are not covered by the signature.
- Answer quickly: Shopify waits 5 seconds and GitHub 10. Check, publish an event, and return.
- The API must be public. `walde push` and `walde dev` refuse it otherwise, also when a first user pool changes the default rule to signed-in users. Cookies are not passed; `Authorization` is.

A request larger than about 6 MB never reaches the handler, and one with a binary body stops at about 4.5 MB. The answer is always the JSON envelope, so a service that checks a new URL by reading back a challenge, as Meta and Slack do, cannot use a Cloud API yet. A service that signs the full URL, as Twilio does, needs your public URL as a declared variable, because the handler cannot see the host.

Test the handler with `simulateRawRequest`:

```typescript
import { invokeTask, simulateRawRequest } from '@walde.ai/sdk/node';

const outcome = await invokeTask(new StripeWebhook(), simulateRawRequest({
  method: 'POST',
  body,                                                   // a string or a Uint8Array
  headers: { 'Stripe-Signature': signForTest(body) },     // the test's own function
  path: 'webhooks/stripe',                                // optional: what the API declares as its path
}));
outcome.kind;   // 'succeeded', or 'forbidden' for a wrong signature
```

Under `walde dev`, `stripe listen --forward-to localhost:<port>/_walde/api/webhooks/stripe` sends real test events and prints the signing secret to put into `dev/cloud/.env.local`.

## Configuration and secrets

Tasks that share a Lambda also share its plain variables, and in a pool its secrets: see [Sharing a Lambda between Cloud APIs](#sharing-a-lambda-between-cloud-apis).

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

Until every required entry has a value, the tasks that declare it answer `misconfigured`. `walde push`, `walde deploy status`, and `walde deploy restore` warn with each entry and the tasks that need it; the deploy itself succeeds. A required entry the push adds has no value when its deploy ends, because `walde env set` accepts a name only once a deploy declares it: `walde push` lists such entries before it deploys, and a value set while the deploy runs reaches the tasks before the deploy completes.

Secrets cannot be passed as positional command-line arguments; `walde env set` opens a hidden prompt or reads from `--from-stdin`. Saved values are propagated automatically to the tasks that declare them. Each task has AWS Lambda's 4 KB environment limit for the entries it declares, with a 4,000-byte save ceiling.

A task receives only the variables and secrets it declares. A shared helper that reads an entry needs the declaration in every task that calls it; otherwise the read finds nothing and the task's log shows `Undeclared environment entry read`. `walde push` lists the reads it finds in your code that the reading task does not declare, with file and line. Until you declare them, those tasks keep receiving every variable and secret of the site; a later release stops that.

For local development, place values in `dev/cloud/.env.local` (one `NAME=value` per line, `#` comments and matching quotes stripped, no variable expansion). `walde init` adds `dev/cloud/.env.local` to `.gitignore`, and `walde dev` loads it without touching `process.env` and warns if the file is not git-ignored, readable by group/others, or tracked by git.
