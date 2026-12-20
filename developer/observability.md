# Observability

You follow these rules whenever backend code you write logs something, handles an error, or crosses a boundary another system or person will need to observe. Logs are the record a person reads when production misbehaves, so you write each one for that reader: someone who did not write the code, searching thousands of entries for the one that explains a failure.

## Where these rules apply

The rules cover code that runs as a service: APIs, serverless functions, workers, scheduled jobs, and background tasks, whose logs an operator collects and queries. They do not cover two kinds of output that look like logging but are not:

- A command-line tool's output to its user. What a CLI prints is its user interface, designed for the person at the terminal. A CLI that also writes diagnostic logs, for example behind a verbose flag, follows these rules for those logs.
- A browser frontend's console. Its messages stay in the user's browser and no operator reads them. A frontend that reports events or errors to a backend sends them through a port, and the backend logs them under these rules.

## Every log is an event

A log entry records that something happened. It has a name, a severity, a timestamp, and structured fields, and nothing else.

- The message is the event name: a stable, lowercase identifier in the form `<area>.<subject>.<past-tense verb>`, for example `order.payment.failed`, `invoice.email.sent`, or `site.deploy.started`. The same event always carries the same name, so a reader can count, group, and alert on it.
- Every variable value goes into the structured fields, never into the message. `logger.error('order.payment.failed', { orderId, provider, error })` is correct; `` logger.error(`Payment for ${orderId} failed`) `` is not, because the reader can no longer filter by the order or group the failures.
- The fields carry everything the reader needs to find the event and understand it without opening the code: the identifiers of the entities involved, the state that drove the decision, the relevant inputs and configuration, and the error itself as a field.
- Field names are consistent across the code base: the same identifier has the same field name in every event (`orderId` everywhere, never `order_id` in one place and `id` in another).
- One event per occurrence. Do not split one event over several log lines, and do not log the same occurrence at several layers.

## The logger is an injected port

The logger is a dependency like any other, so it follows the dependency rule of [architect.md](architect.md):

- The domain declares a `Logger` port: an interface or abstract class with one method per severity, each taking the event name and the structured fields.
- A class that logs receives the logger through its constructor and stores it as a private, read-only field. It never creates a logger, never imports a concrete logger, and never reaches one through a global, a static accessor, or a module-level singleton.
- The composition root picks the implementation (a JSON logger for the deployed environment, a readable console logger for local runs, a recording logger in tests) and injects it.
- Application code never writes to the console directly. Every log goes through the injected port, so the output format, the destination, and the level are decided in one place.

```ts
export class ChargeOrder {
  constructor(
    private readonly payments: PaymentGateway,
    private readonly logger: Logger,
  ) {}

  async execute(input: ChargeOrderInput): Promise<ChargeOrderResult> {
    const charge = await this.payments.charge({ orderId: input.orderId, amount: input.amount });
    await this.logger.info('order.payment.captured', { orderId: input.orderId, chargeId: charge.id });
    return { chargeId: charge.id };
  }
}
```

## Severity follows meaning

- `error`: an operation failed and did not achieve its goal. Someone may need to act.
- `warn`: something went wrong and the code recovered, for example a retry that then succeeded or a degraded fallback the design allows.
- `info`: a business milestone an operator wants to see in normal operation, such as an order placed or a deployment completed.
- `debug`: instrumentation for troubleshooting: inputs, outputs, branch decisions, and timings. It stays silent at the default production level and appears when the level is raised.

When in doubt between `info` and `debug`, choose `debug`: an `info` stream full of instrumentation hides the milestones it exists for.

## Errors are logged once, where they are handled

An error that propagates is not logged at every layer it passes through. The code that handles the error, by translating it into a response, retrying, or giving up, logs it once with the full context. Code that only rethrows does not log, and it adds context to the error instead when the context would otherwise be lost. Logging is never a way to handle an error: an error that is logged and then ignored is a silenced error.

## Correlate the events of one request

Every event of one request, job, or message carries the same correlation identifier, so a reader can follow one request across classes, functions, and services. The identifier is created where the request enters the system, travels with the request (injected, or passed in the input), and is propagated to downstream calls that accept one.

## Never log secrets or personal data

Never log passwords, tokens, keys, full payment details, or the content of personal data. Log an identifier instead of the data it points to. When a structured object may contain a secret, redact it before it reaches the logger, not after.

## Log at the boundaries

Log where the behavior of the system becomes observable from outside: an incoming request and its outcome, a call to an external service and its result or failure, a state transition of a business entity, and a decision that changes what the system does next. Do not log inside tight loops or pure functions, and do not log what a field of an event at the boundary already records.
