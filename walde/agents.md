# Agents: tools, skills, agents, profiles and agent steps

An agent acts through tools. A tool is a class in your workspace with a typed input, a typed output, and a handler that runs your code: read an order, book a slot, record a complaint. The model decides when to call it, from its description and its input schema.

**An agent works in two ways.** It runs as a [step of a workflow](#give-an-agent-a-step-of-a-workflow), and people talk with it when its profile has a [`chat`](#give-it-a-model-and-a-container): the users of your business, and [your customers](#let-your-customers-reach-it-from-their-phone) when the chat names their user pool. A visitor of a site cannot talk with it. To see an agent work, push it and open the chat in the hub, or [start the workflow](backend.md#what-starts-a-workflow). On your machine you have `walde tool run`, the unit tests, and `walde agent check`.

## Write a tool

Scaffold one with `walde tool create --name GetOrder`, then fill it in. A tool is one file under `dev/cloud/src/tools/`, exporting one class whose name is the PascalCase form of the file name:

```typescript
// dev/cloud/src/tools/get-order.ts
import { WaldeTool, WaldeToolError } from '@walde.ai/sdk';
import { z } from 'zod';
import { OrdersStore } from '../stores/orders';

const GetOrderInputSchema = z.object({
  orderId: z.string().describe('The order number, for example 1042.'),
});
const GetOrderOutputSchema = z.object({
  status: z.enum(['paid', 'shipped', 'delivered']),
  items: z.array(z.string()),
});
type GetOrderInput = z.infer<typeof GetOrderInputSchema>;
type GetOrderOutput = z.infer<typeof GetOrderOutputSchema>;

export class GetOrder extends WaldeTool<GetOrderInput, GetOrderOutput> {
  readonly description = 'Returns the status and the items of one order. Use it before you answer a question about an order.';
  readonly inputSchema = GetOrderInputSchema;
  readonly outputSchema = GetOrderOutputSchema;
  readonly permissions = [OrdersStore.grant().read()];

  async handler(input: GetOrderInput): Promise<GetOrderOutput> {
    const found = await this.cloud().store(OrdersStore).get({ orderId: input.orderId }).resolve();
    const order = found.unwrap();
    if (order.isNone()) {
      throw new WaldeToolError(`There is no order ${input.orderId}.`);
    }
    return { status: order.value.status, items: order.value.items };
  }
}
```

The model sees the tool under the file's name with underscores, here `get_order`. The names `message_user`, `terminate_task`, `skill`, `view_file`, `list_files`, and `leave_note`, and every name that starts with `case_`, are reserved.

| Member | Required | What it holds |
|---|---|---|
| `description` | yes | 1 to 4,000 characters. Say what the tool returns and when to use it |
| `inputSchema` | yes | The schema of an object. The model reads the `.describe()` text of every field |
| `outputSchema` | yes | The schema of what the handler returns |
| `permissions` | no | The grants on stores, file stores, charts, ledgers, and user pools, as on a task |
| `needs` | no | What the model must be able to read for the tool to be of use: `[WaldeModel.IMAGES]`. Right for few tools, see [When the agent has to see images](#when-the-agent-has-to-see-images) |
| `handler(input)` | yes | Your code. It receives the parsed input |

A schema must be complete in JSON Schema, or the push refuses it: use `z.iso.datetime()` or `z.string()` for a date, not `z.date()`. The project needs zod 4.2.0 or later.

A tool reads no secret and no variable of the site, so declaring `environment` is refused.

## Tell the model what went wrong

Throw a `WaldeToolError` when the model can do something about the problem. Its message reaches the model as you wrote it, so write it for the model and put nothing in it a customer must not read. Any other error reaches the model as `get_order failed.`, and its details go to the log only. The run continues in both cases.

A result that does not match `outputSchema` is an error for the model too. An input that does not match `inputSchema` never reaches your handler: the model receives the issues and can try again.

## Read who the agent talks with

`this.context.run.person` is an `Option`: `some({ email, name, language, user })` when the agent talks with a person, `none` otherwise. When a tool shows people their own data, filter by this person and never by an address in the input, because the model fills the input and a customer can talk it into another address.

`user` says who the person is, in the form of the assignee of a case: `{ scope: 'walde', userId }` for a user of your Walde account, and `{ scope: 'pool', pool, userId }` for a user of a [user pool](backend.md#user-pools) of the site. The `userId` of a pool user is the one of `this.user().id` in your APIs. A colleague and a customer can have the same address, so a tool that customers can reach finds their data by `user` and refuses everybody else:

```typescript
const { person } = this.context.run;
if (person.isNone() || person.value.user?.scope !== 'pool' || person.value.user.pool !== 'members') {
  throw new WaldeToolError('Only members have bookings.');
}
const { userId } = person.value.user;
```

The groups and the attributes of the user are not in it, because a conversation can last for hours and they can change meanwhile. Read them from the pool when the tool needs them.

`this.context.run.id` names the run. Keep it with the customer whom the run served when you need [what each customer costs](backend.md#reading-the-usage-of-agent-runs).

`this.context.run.callKey` stays the same when a call that was interrupted, failed, or timed out is made again. Pass it as the idempotency key of an operation that must happen once, such as a payment or an order: the service then never does it twice, and one that stored a failure under the key answers that failure again. `this.context.logger` writes structured log lines, and `this.context.signal` fires when the run is stopped.

## Work with files

`this.context.files` holds the files that the agent can open with `view_file`: those of its case in a step, and those of the conversation in a chat. Take the id as an input of the tool, because the model knows it from its messages and from `list_files`:

```typescript
async handler({ fileId }: { fileId: string }): Promise<{ fileId: string }> {
  const { bytes, name } = await this.context.files.open(fileId);
  const total = sumOf(bytes); // your own code
  const { id } = await this.context.files.add({ name: `${name}.txt`, contentType: 'text/plain', body: `Total: ${total}` });
  return { fileId: id };
}
```

- `open(id)` answers `{ name, contentType, bytes }`. It holds the whole file in the container's memory, up to 100 MiB.
- `add({ name, contentType, body })` stores a file of 1 byte to 20 MiB and answers its `id`. Return the id, so that the agent can open the file. The tools of one run add at most 20 files.
- A file that a tool adds is for the agent. The person in the chat and the page of the case do not show it.
- When Walde refuses a file, for example because the id is wrong, the model reads why. You need not catch it.
- Use this for a format that `view_file` does not open: read the bytes in the tool and return text.

A unit test passes `files: new RecordingToolFiles()` from `@walde.ai/sdk/node` to `invokeTool`. Its `put({ name, contentType, body })` gives the run a file and answers the id, and `added` lists what the tool made. With `walde tool run` the run has no files.

## Run and test a tool

`walde dev` checks every tool and prints `Local tool: get_order  dev/cloud/src/tools/get-order.ts  (walde tool run get-order --data <json>)`. In a second terminal, run one against the local stores, with no agent and no model:

```text
$ walde tool run get-order --data '{"orderId":"1042"}'
get_order: succeeded in 14 ms
{
  "status": "shipped",
  "items": ["SKU-1"]
}

$ walde tool run get-order --data '{"orderId":"7"}'
get_order: failed in 9 ms: There is no order 7.
The model would receive: Error: There is no order 7.
```

`--person '{"email":"anna@example.com","name":"Anna Rossi","language":"it"}'` sets the person, and with `"user":{"scope":"pool","pool":"members","userId":"..."}` in it a user of a user pool. `--format json` prints one JSON document, and `--port` names a `walde dev` on another port. The exit code is 0 only when the tool succeeded.

In a unit test, `invokeTool` runs the tool through the same runtime:

```typescript
import { some } from '@walde.ai/sdk';
import { createToolRun, invokeTool } from '@walde.ai/sdk/node';

const outcome = await invokeTool(new GetOrder(), {
  input: { orderId: '1042' },
  run: createToolRun({ person: some({ email: 'anna@example.com', name: 'Anna Rossi', language: 'it' }) }),
});
// outcome.kind is 'succeeded', 'invalid-input', 'invalid-output', or 'failed'
```

## Write a skill

A skill holds the instructions of one ability, the tools that go with it, and any longer texts. The model sees only its name and its description, and loads the rest when a request needs it. Scaffold one with `walde skill create --name Refunds`, which writes two files:

```text
dev/cloud/src/skills/
├── refunds.ts
└── refunds/
    └── SKILL.md
```

The class lists the tools and the longer texts, both optional:

```typescript
// dev/cloud/src/skills/refunds.ts
import { WaldeSkill } from '@walde.ai/sdk';
import { RecordRefund } from '../tools/record-refund';
import { REFUND_POLICY } from '../texts/refund-policy';

export class Refunds extends WaldeSkill {
  readonly tools = [RecordRefund];
  readonly files = [{ name: 'policy', text: REFUND_POLICY }];
}
```

`SKILL.md` holds the instructions, under a header whose `name` is the name of the class's file:

```markdown
---
name: refunds
description: How to decide whether an order can be refunded and how to record it. Load it when a person asks for money back.
---

# Refunds

Read the order first. An order can be refunded within 30 days of delivery.
For anything else, read `policy.md` before you answer.

Record the refund with `record_refund` once the person has confirmed the amount.
```

- `description` has 1 to 1,024 characters on one line. The model decides by it, so say what the skill covers and when to load it.
- `SKILL.md` and each text have at most 100,000 characters. A file's `name` has no extension: the model opens a file under its name with `.md` after it.
- Only `SKILL.md` is read from the folder. Declare every other text in `files`; the push warns about a file it leaves out.
- The tools of a skill belong to the agent from the start of a run, loaded or not. A skill has no permission of its own, and lists no connector.

`walde dev` prints `Local skill: refunds  1 tool, 1 file  dev/cloud/src/skills/refunds.ts` and checks the skill again whenever you save its `SKILL.md`.

Put a text in the agent's instructions when every conversation needs it: who the agent is, its tone, what it must never do. Put it in a skill when only some conversations do, such as a refund policy, because the instructions cost tokens in every conversation.

## Write an agent

An agent is who does the work: its instructions, its tools, and its skills. Scaffold one with `walde agent create --name Support`:

```typescript
// dev/cloud/src/agents/support.ts
import { WaldeAgent } from '@walde.ai/sdk';
import { GetOrder } from '../tools/get-order';
import { Refunds } from '../skills/refunds';

export class Support extends WaldeAgent {
  readonly instructions = `You answer the customers of a shop about their orders.
Read an order before you say anything about it. Never promise a delivery date.`;
  readonly tools = [GetOrder];
  readonly skills = [Refunds];
}
```

- `instructions` has 1 to 100,000 characters. Walde adds what the platform needs, so do not explain how to send a message or how to use tools in general.
- `tools` and `skills` are optional. List each tool once: a tool that one of the agent's skills has is already there.
- `connectors` lists the tools of external services the agent may call, such as a refund at a payment provider: see [Connectors](backend.md#connectors). They work in a chat and in a step of a workflow.
- An agent has no `permissions`. It may do what its tools may do, those of its skills included, so give a tool only the grants it needs.

## Give it a model and a container

A profile joins an agent with a model and the container it runs in, in a file of its own beside the agents:

```typescript
// dev/cloud/src/agents/support-chat.ts
import { WaldeAgentProfile, WaldeRuntime } from '@walde.ai/sdk';
import { Support } from './support';

export class SupportChat extends WaldeAgentProfile {
  readonly agent = Support;
  readonly model = 'anthropic/claude-opus-5-5';
  readonly runtime = WaldeRuntime.job({ size: 'c1.medium' });
  readonly chat = { name: 'Order support', description: 'Answers questions about orders and refunds.' };
}
```

`walde agent profile create` writes it: pass the profile's name, the agent, the model, and `--chat-name` with `--chat-description` to offer it as a chat. See `walde agent profile create --help`.

- With `chat`, the agent is offered to the users of your business as a chat, in the Inbox of the hub and on a linked phone. The name has 1 to 40 characters and the description 1 to 200. The handle on WhatsApp and Telegram comes from the name: `Order support` is `@order-support`. Two chats of a project cannot share a handle.
- Without `chat`, the profile is for [the steps of a workflow](#give-an-agent-a-step-of-a-workflow).
- One agent can have several profiles, for example a stronger model for one kind of work.

## Let people reach it from their phone

A user of your business whose WhatsApp or Telegram is linked to Walde can write to an agent that has a `chat`. The message starts with the handle:

| The person writes | Who answers |
|---|---|
| `@order-support Where is order 1042?` | the agent whose chat is named `Order support`. It receives `Where is order 1042?` |
| `And order 1043?` | the same agent, while the conversation is open |
| `@shop/order-support Where is order 1042?` | the agent of the project `Shop`, when several projects have one of this name |
| `@walde What is due this week?` | Walde's Chief of Staff |

- The agent has to be on the stage named `prod`. People see no stage on a phone, so an agent on any other stage cannot be reached there. A project without a stage of this name has no agent on a phone.
- A profile that needs bound values cannot be reached from a phone, because nobody can give them there.
- The agent gets the photos, documents, and voice notes that the person sends, but no videos on WhatsApp ([files in a chat](#files-in-a-chat)).
- The conversation belongs to your business. The hub shows it to the person who had it alone, and your business may get a view of all of them, so do not let the agent promise anybody that a conversation is private.
- A linked account can have a default agent, for example on a shared shop phone. The person then writes to your agent without its handle, and does not reach Walde from this phone. The agent gets the same text as when it is named, and cannot tell the difference. The owner of the account sets it in the hub, under Account, Linked accounts, or with [`walde linked-account set-agent`](cli.md#linked-accounts), after the agent is deployed to the stage `prod`. If you rename the file of its profile, set it again.
- The Chief of Staff tells people which agents there are. It goes by the chat's name and description, so say in the description what the agent is for.

## Let your customers reach it from their phone

The users of a [user pool](backend.md#user-pools) of your site can talk with one agent of the site from their own WhatsApp or Telegram. Name the pool in the `chat` of its profile, with the name of your business as your customers know it:

```typescript
readonly chat = {
  name: 'Club desk',
  description: 'Answers questions about courts and lessons.',
  userPools: [MembersUserPool],
  businessName: 'Riverside Tennis',
};
```

- `userPools` and `businessName` need each other. Walde says the name, 1 to 60 characters, in its first answer on the phone, which tells the customer whose agent it is and that your business can read what they write.
- One profile answers a pool, and the push refuses a second one for it. A profile that needs bound values cannot name a pool.
- The customer links their account with a code, which [your cloud code creates](backend.md#link-the-whatsapp-or-telegram-of-a-user), or you with [`walde user link`](cli.md#user-pools-and-users). They end the link with `/unlink`.
- While a user is disabled, or after you have deleted them, the agent gets nothing from their phone. The phone reads that the account cannot be used with your `businessName` at the moment, and to ask you. It gives no reason.
- Every message from the linked account reaches this agent, without a name in front. The customer reaches no other agent, no command, and no hub.
- It works on every stage. A customer is linked to a user of the pool of one site, so to try it on another stage, link a phone to a user there.
- The agent is told [the language](backend.md#user-administration) that you gave the customer, and Walde writes its own messages in it, in English or Italian.
- An account belongs to one customer of one business at a time: the newest link wins. An account that a user of a Walde account uses for work cannot be linked to a customer.
- The agent talks with customers and colleagues alike, so its tools must read [who it talks with](#read-who-the-agent-talks-with) before they show or change anything.

## Files in a chat

A person can send files with a message, in the hub and from a phone. The agent reads the name of each below the text of the message, and opens what it needs with `view_file`, as [the agent of a step](#what-the-agent-can-do-with-its-case) does with the files of its case. It has `view_file` and `list_files` from the first file on, and later also opens what the person sent days before in the same conversation. You write no code for this. If the agent should do something with a file, say so in its instructions: "When somebody sends an invoice, check its total against the order."

A file has at most 100 MiB in the hub, and what comes from a phone is limited by WhatsApp and Telegram. The files go when the conversation is deleted, 12 months after its last message.

## Choose a model

The push checks the model and, when the site does not offer it, lists the ones it does. Start with a strong model while you write the instructions and the tools: a mistake is then more likely yours than the model's. Once the agent does its work, try a smaller and cheaper model on the same questions, and keep it when the answers are as good. An agent that decides about money or reads long documents usually deserves the stronger one, and one that sorts or looks up a single fact rarely does.

### When the agent has to see images

The agent of a workflow step opens [the files of its case](#what-the-agent-can-do-with-its-case), and the agent of a chat [those of the person](#files-in-a-chat), on any model. One that reads no images is told where an image is and that it cannot see it. When the work cannot be done without seeing the images, list `WaldeFileView.images()` among the `tools` of the agent, a skill, or the step:

```typescript
// dev/cloud/src/agents/credit-book.ts
import { WaldeAgent, WaldeFileView } from '@walde.ai/sdk';
import { FindCustomer } from '../tools/find-customer';

export class CreditBook extends WaldeAgent {
  readonly instructions = 'You read the photo of the credit sheet and list each customer with the amount.';
  readonly tools = [FindCustomer, WaldeFileView.images()];
}
```

The push then refuses a profile whose model reads no images, and lists the models that do.

- It adds no tool: the agent has `view_file` and `list_files` without it.
- `WaldeFileView.pdfs()` does the same for the pages of a PDF, such as a plan or a form with handwriting. An agent whose model reads no PDFs gets their text without it.

A tool of yours can have such a need too. It is rare, because a tool answers with text: one that reads a picture itself, for example through a service, works with every model and needs nothing. Declare it for a tool whose answer helps only a model that sees, such as one that finds the id of a photo in the case, for the agent to open:

```typescript
import { WaldeModel, WaldeTool } from '@walde.ai/sdk';

export class FindSheetPhoto extends WaldeTool<FindSheetPhotoInput, FindSheetPhotoOutput> {
  readonly needs = [WaldeModel.IMAGES];
  // description, schemas, permissions and handler as in any tool
}
```

An agent requires the tools it lists, so the push refuses a model that lacks the need. An agent that can work without the tool lists `FindSheetPhoto.optional()`: the push then succeeds with a warning, and the agent runs without the tool on such a model.

## Give an agent a step of a workflow

Some steps of a [workflow](backend.md#workflows) need judgment, such as reading a message and saying what the customer wants. An agent step gives an agent a goal, the shape of the input, and the shape of the result. It is a class of its own in `dev/cloud/src/steps/`, one per file, named by the PascalCase form of the file name:

```typescript
// dev/cloud/src/steps/classify.ts
import { WaldeAgentStep } from '@walde.ai/sdk';
import { z } from 'zod';
import { OrderAssistantFast } from '../agents/order-assistant-fast';
import { FindCustomer } from '../tools/find-customer';

const ClassifyInputSchema = z.object({ message: z.string(), senderPhone: z.string() });
const ClassifyOutputSchema = z.object({
  kind: z.enum(['order', 'question', 'unclear']),
  items: z.array(z.object({ sku: z.string(), quantity: z.number().int().positive() })),
  reason: z.string().describe('One sentence that says why you chose this kind.'),
});
type ClassifyInput = z.infer<typeof ClassifyInputSchema>;
type ClassifyOutput = z.infer<typeof ClassifyOutputSchema>;

export class Classify extends WaldeAgentStep<ClassifyInput, ClassifyOutput> {
  readonly inputSchema = ClassifyInputSchema;
  readonly outputSchema = ClassifyOutputSchema;
  readonly agent = OrderAssistantFast;
  readonly goal = 'Classify the request and extract the ordered items.';
  readonly tools = [FindCustomer];
}
```

A workflow places it as any other step, with `classify: WaldeStep.of(Classify)`. The input comes from the fields of the state with the same names, and the result goes back into them.

| Member | Required | What it holds |
|---|---|---|
| `inputSchema` | yes | The schema of an object, what the agent has to work on |
| `outputSchema` | yes | The schema of an object, complete in JSON Schema as a tool's is. The agent can finish only with a result it accepts |
| `agent` | yes | A profile, not an agent. It needs no `chat` |
| `goal` | yes | 1 to 20,000 characters: what the agent has to reach |
| `tools` | no | Tools for this step alone, added to the agent's. A tool the agent already has is refused |
| `connectors` | no | [Tools of connectors](backend.md#allowing-a-tool) for this step alone, added to the agent's. A tool the agent already allows is refused |

The file name has at most 49 characters. The first message of the agent is the goal and the input as JSON. It works alone and nobody answers its questions, unless you [let it write to a person](#let-the-agent-of-a-step-write-to-a-person).

Write the output schema with care, because it is the only way the agent can answer:

- Add a value for the case in which the goal cannot be reached, such as `unclear` above, and route on it in the workflow. The agent has no other way to give up, and without such a value it has to invent a result.
- Add a `reason`. It shows you later why the agent decided as it did.
- Say what a field means with `.describe()`. The model reads the text, and it reads nothing of a rule that JSON Schema cannot hold, such as a `refine`, until its result breaks it.
- Keep every `refine` and `transform` synchronous, in both schemas. An `async` one ends the run with an error that the agent cannot correct. To look something up, give the agent a tool.
- Let a `refine` return `false` for a value it does not accept, and never throw. `new URL(text)` throws for a wrong address, so use `URL.canParse(text)`. An error, or a transform to a value JSON cannot hold, such as a `BigInt`, ends the run.
- Transform the fields, not the whole object: both schemas must still be objects after they parse.
- A transform that makes a `NaN` or an `Infinity` is an issue the agent has to correct, and so is a result with more than 200 levels of lists and objects.
- Keep it small. Ask for what the next steps use, not for everything the agent found out.

A result that does not match goes back to the agent with the issues, and the agent corrects it. Only the time limit of the profile's `runtime` ends this, or [the `.timeout(...)` of the step](backend.md#when-a-step-fails), which replaces it. A rule the agent cannot satisfy costs the whole time.

### What the agent can do with its case

A run of a workflow belongs to a case, and the agent of a step has tools for it. You declare none of them:

| Tool | What it does |
|---|---|
| `case_comment` | Adds a comment: a `decision` with its reason, a `problem`, or a `note` |
| `case_set_title` | Names the case |
| `case_set_category` | Files it under a category of `dev/cloud/src/cases/categories.ts`. Without that file the agent does not have this tool |
| `case_set_tag` | Sets a tag, such as `channel` to `web` |
| `case_attach_file` | Attaches a text as a `.txt`, `.md`, `.csv`, or `.json` file, of at most 100,000 characters |
| `list_files` | Lists the files of the case, also those that a person or another step attached |
| `view_file` | Opens one by its id. The agent sees images and PDFs as they are, such as a photo of a handwritten sheet, reads text files in parts of 98,000 characters, and gets Word (`.docx`) and Excel (`.xlsx`) files as text |

- Say in the `goal` or the `instructions` when to use them, such as `Name the case after the order.` The agent already knows to comment on a choice between alternatives and on a problem.
- What it posts appears at once and stays, also when the step fails. A step that is tried again adds its comments beside those of the first attempt.
- One run posts at most 100 comments and changes, and at most 20 files.
- The next step does not see what the agent attached. Put a field such as `summaryFileId` in the `outputSchema`, and say in the goal that it is the id of the attached file.
- When the step is about one file, put its id in the input and say so in the goal. The agent then opens it at once and does not have to choose from the list.
- To see images, the agent needs a model that can read them. When it cannot do without, [make the push check it](#when-the-agent-has-to-see-images). Only a limited number stays in its view at a time, so for many files let it note what it reads, or give each file to [an item of its own](backend.md).
- A PDF has at most 100 MiB, a Word or Excel file 20 MiB. A long PDF opens page by page, and an Excel file also sheet by sheet. Formulas show the value that was saved last, and images and charts in Word and Excel files are left out. Other kinds, such as PowerPoint or the older `.doc` and `.xls`, do not open: turn them into text in a step before it, or in [a tool of the agent](#work-with-files).
- `view_file` replaces `case_open_file`. Change instructions that name the older tool at your next push; until then the agent is told about the new name.

### Let the agent of a step write to a person

The agent of a step can write to one person on their phone and wait for the answer. The person is a user of your Walde account, or a user of a [user pool](backend.md#user-pools) of the site, such as a customer, and has linked their WhatsApp or Telegram. Allow the tool `message` of the channel in `connectors`, and name the field of the input that holds the person:

```typescript
// dev/cloud/src/steps/remind-of-lesson.ts
import { WaldeAgentStep, WaldeUser, WaldeWhatsApp } from '@walde.ai/sdk';
import { z } from 'zod';
import { ClubDesk } from '../agents/club-desk';

const RemindInputSchema = z.object({
  member: z.object({ scope: z.literal('pool'), pool: z.string(), userId: z.string() }),
  lesson: z.string(),
});
const RemindOutputSchema = z.object({ answer: z.enum(['comes', 'does-not-come', 'unclear']) });

export class RemindOfLesson extends WaldeAgentStep<z.infer<typeof RemindInputSchema>, z.infer<typeof RemindOutputSchema>> {
  readonly inputSchema = RemindInputSchema;
  readonly outputSchema = RemindOutputSchema;
  readonly agent = ClubDesk;
  readonly goal = 'Remind the member of the lesson, and ask whether they come.';
  readonly connectors = [WaldeWhatsApp.use().allow('message', { to: WaldeUser.fromInput('member') })];
}
```

| The field holds | Who it is | Channels |
|---|---|---|
| `'anna@example.com'` | A user of your Walde account | WhatsApp, Telegram, hub |
| `{ scope: 'walde', userId }` | A user of your Walde account, by id | WhatsApp, Telegram, hub |
| `{ scope: 'pool', pool, userId }` | A user of this pool of the site | WhatsApp, Telegram |

- `WaldeTelegram` and `WaldeHub` work as `WaldeWhatsApp` does, and a step uses one of the three. `WaldeUser.email('anna@example.com')` in `to` names the same user of your account at every run.
- The `userId` of a pool user is the one of `this.user().id` in your APIs and of `person.user` in a tool. Never put a customer's email address in the field: an address means a user of your account, so the message reaches nobody, or a colleague with the same address.
- The profile needs no `chat`. When the pool has an agent of its own, that agent gets what the customer writes at any other time, and the step gets the answer to its question.
- The first message starts with a line that says who writes. A pool user reads the `businessName` of the profile that answers the pool, as in `Club desk (Riverside Tennis)`, or the agent's name alone when no profile does. A user of your account reads the name of the project there.
- WhatsApp delivers free text for 24 hours after the person's last message. Later the person gets an invitation to write, and the agent's message follows when they do.
- One step at a time talks with a person on a channel. The questions of the others wait until it ends.
- Give the placed step a timeout, from `'1m'` to `'30d'`, for a person who never answers: `WaldeStep.of(RemindOfLesson).timeout('2d')`. Without one it waits for 30 days.
- A step that is tried again asks the person again, in a new conversation.

The step fails when it cannot reach the person, and no other person or channel is tried:

| Code | Meaning |
|---|---|
| `agent/recipient-not-resolved` | The field holds none of the forms above |
| `agent/recipient-not-in-tenant` | Your account or the pool has no such user, or the user is disabled or has no verified address |
| `agent/recipient-unreachable` | The user has linked no account on the channel, or is a pool user and the channel is the hub |
| `agent/recipient-not-permitted` | A user of your account whose access does not let them chat with the agents of the site. It can come after the question, when they answer |

Use an agent when the answer needs judgment or a conversation. When one question with a few choices is enough, a [human step](backend.md#a-step-that-asks-a-person) asks it without a model, but only a user of your Walde account.

## Let an agent leave a note

A note tells people something they have to know and need not answer, such as `Three orders are late`. It stays in the Inbox of the hub until they read it. Declare it among the `tools` of an agent, a skill, or a step, and say who receives it:

```typescript
// dev/cloud/src/agents/order-watch.ts
import { WaldeAgent, WaldeInbox, WaldeUser } from '@walde.ai/sdk';
import { ListOrders } from '../tools/list-orders';

export class OrderWatch extends WaldeAgent {
  readonly instructions = `You look for orders that are late.
Leave one note that lists them. Leave none when every order is on time.`;
  readonly tools = [ListOrders, WaldeInbox.note({ to: WaldeUser.root() })];
}
```

| Recipient | Who receives the note |
|---|---|
| `WaldeUser.root()` | The owner of the Walde account |
| `WaldeUser.all()` | Every user of the account |
| `WaldeUser.email('anna@example.com')` | This user of the account |
| `WaldeUser.fromInput('assignee')` | The user in this field of the step's input, which holds an email address or `{ scope: 'walde', userId }`. Only in the `tools` of a step |

- The agent gets the tool `leave_note` and writes a title of one line, up to 120 characters, and a text in Markdown, up to 10,000. It cannot choose or see the recipient.
- The recipients are users of your Walde account, who sign in to the hub. Members of your site's user pool have no Inbox.
- An agent has one note, with one recipient. Declare it once, on the agent, on one of its skills, or on the step.
- Say in the `instructions` or the `goal` when a note is worth reading, and when to leave none.
- One run leaves at most 20 notes. A step that is tried again does not leave the same note twice.
- `walde agent check` shows the recipient beside the tool: `leave_note   own list  to the root user`.
- A push with a CLI from before this tool is refused and asks you to update the CLI.

Use a note when nobody has to answer. When the workflow needs an answer to go on, use a [human step](backend.md#a-step-that-asks-a-person). When the reason only matters to somebody who opens the case, a comment on the case is enough.

## Check an agent before you push

`walde agent check` applies every rule of the push on your machine. With a profile's name it also shows what the agent has:

```text
$ walde agent check support-chat
support-chat  (agent support)
  Model    anthropic/claude-opus-5-5
  Runtime  job c1.medium
  Chat     Order support (@order-support): Answers questions about orders and refunds.
  Tools    get_order       own list
           record_refund   skill refunds
  Skills   refunds
  Data     store orders: read
           store refunds: write
The model is checked when you push.
No problems found.
```

What the model must be able to read stands in a line `Needs`, such as `images, for the viewing of files` or `images, for find_sheet_photo (optional)`.

Read the `Data` lines before each push: they are everything the agent can reach, whatever a person asks it to do.

`--step` shows an agent step in the same way. With `--input` it also checks an input, of at most 200,000 characters as JSON, and prints the first message the agent would receive:

```text
$ walde agent check --step classify --input '{"message":"Two blue coats, please","senderPhone":"+44 7700 900123"}'
classify  (agent order-assistant, profile order-assistant-fast)
  Model    anthropic/claude-haiku-5-5
  Runtime  job c1.medium
  Tools    get_order       own list
           find_customer   step classify
  Skills   none
  Data     store customers: read
           store orders: read
  Result   kind, items, reason

Goal:
Classify the request and extract the ordered items.

Input:
{"message":"Two blue coats, please","senderPhone":"+44 7700 900123"}
The model is checked when you push.
No problems found.
```

An input that does not match prints `The input is not valid: ` with the issues and exits with 1. Without a name, `walde agent check` checks every profile and every agent step.
