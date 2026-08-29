# Backend: Cloud API handlers

Serverless functions the Walde way. The backend surface of a Walde project is exactly this kind of handler: no databases, no persistent state, no arbitrary third-party integrations. A handler receives validated input, computes a response, and optionally relays a notification. Anything else belongs in the frontend or in content.

## One handler per file

Each handler is a file under `dev/cloud/src/apis`, exporting a `WaldeApi` subclass that declares its input schema and implements its `handler`:

```typescript
import { WaldeApi } from '@walde.ai/sdk';
import { MyApiInputSchema } from '../contracts/my-api';
import type { MyApiInput, MyApiOutput } from '../contracts/my-api';

export class MyApi extends WaldeApi<MyApiInput, MyApiOutput> {
  readonly inputSchema = MyApiInputSchema;

  async handler(input: MyApiInput): Promise<MyApiOutput> {
    return { greeting: `Hello, ${input.name}!` };
  }
}
```

Use `walde api create --name MyApi` to scaffold the pair of files and the registry entry; it derives the kebab-case file name (`my-api.ts`) and the camelCase registry key (`myApi`) from the class name.

## Schema-first contracts

Contracts live in `dev/cloud/src/contracts`. Declare the schema first and infer the types from it, so the validated shape and the static types can never drift:

```typescript
import { z } from 'zod';

export const MyApiInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
});

export type MyApiInput = z.infer<typeof MyApiInputSchema>;
```

Use `z.strictObject` (the scaffolded default) so a body carrying any key the schema does not declare is rejected in full, naming the unexpected key. An API that takes no input declares a schema accepting only `undefined` (`z.undefined()`); its input type is `undefined` and the frontend then issues a GET.

## Platform-owned input validation

The platform validates every request against the declared `inputSchema` before your code runs. Malformed input receives an HTTP 400 with an empty `payload` and a `metadata.error` string beginning with the stable `Invalid input:` prefix, followed by the per-field issues. Rely on the prefix and the status, never on the issue prose. Because structural validation is handled for you, the handler implements only semantic rules. The handler receives the schema's parsed output: transforms applied, defaults filled, unknown keys rejected.

## The registry and the frontend call chain

`dev/ui/src/walde-cloud-registry.ts` maps every handler to its input and output types so the frontend chain is type-checked end to end. The CLI manages the file through `walde api create`; add entries by running the command, not by hand:

```typescript
// dev/ui/src/walde-cloud-registry.ts — managed by the walde CLI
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

## The notification relay: the one sanctioned side effect

A handler may send a notification to the site's administrators through `MakeWaldeCloud`. The deploy path injects the required configuration into every Cloud API handler, so the no-argument form works as-is:

```typescript
import { WaldeApi, MakeWaldeCloud, NotificationTarget } from '@walde.ai/sdk';

async handler(input: ContactInput): Promise<{ received: boolean }> {
  const result = await MakeWaldeCloud()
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

The pattern is fixed: format the notification `title` and `body` from the validated input, push it to the admin target, and throw on an error result so the runtime returns a failure envelope. This relay is the sanctioned way to give a backend side effects; a handler that needs anything beyond computing a response and emitting a notification is outside what the platform offers.
