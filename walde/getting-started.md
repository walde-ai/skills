# Getting started

The path from zero to a running, deployed Walde project.

## 1. Log in

```bash
walde login
```

Interactive prompts ask for email and password. When Walde created the account or reset its password, the sign-in asks for a new password first. This is the user's step, not yours: never run `walde login` on behalf of the user, ask the user to run it themselves. Once they have, you are free to use the CLI. Credentials are stored in `~/.walde/credentials.json` (stage-qualified when `--stage` is set); never commit them to version control.

## 2. Create the project

```bash
walde project create [--name <name>] [--site-id <siteId>] [--create-site <name>] [--region <region>]
```

`--name` sets the project name, otherwise the command prompts for it. `--site-id` attaches an existing site as the project's `prod` stage. `--create-site` creates a new site with the given name for the `prod` stage, in the AWS region given with `--region` (for example `eu-central-1`).

Provisioning is asynchronous: the command prints the project ID and returns. Then initialise the local workspace with:

```bash
walde init <project-id> [--confirm] [--skip-install]
```

## 3. What walde init creates

`walde init <project-id>` shows the workspace configuration it is about to write (build command `npm install && npm run build`, working directory `./dev/ui`, dist folder `dist`) and asks for one confirmation. It then writes `walde.json`, scaffolds the workspace, and installs the npm dependencies of `dev/cloud` and `dev/ui`, so `walde dev` and `walde push` work right away:

- `dev/cloud/src/tasks`, `dev/cloud/src/contracts`, `dev/cloud/src/domain`, and `dev/cloud/src/infra` — the cloud package: one task per file in `tasks` (legacy `dev/cloud/src/apis` workspaces continue to work), zod schemas and inferred types in `contracts`, business logic in `domain`, adapters in `infra`. Its `package.json` declares `@walde.ai/sdk`, `zod`, and `@types/node`, so tasks can import Node.js built-ins such as `node:crypto` and `node:fs`.
- `dev/ui` — a Vue 3 + Vite application with TypeScript, a `dev` script that runs Vite, and a `build` script that type-checks with `vue-tsc` before bundling; its Vite config proxies `/_walde/api` requests to the local server, and `dev/ui/types/walde-cloud-api/index.d.ts` carries the auto-managed `WaldeApiRegistry` augmentation

Pass `--confirm` to skip the confirmation; it is required when no terminal is attached, as in a script or an agent's shell. `--skip-install` leaves the installs out, for example offline; run `npm install` in `dev/cloud` and `dev/ui` before `walde dev`. A failed install keeps the scaffold, exits with code 1, and prints the commands that finish it, such as `cd dev/ui && npm install`. Run without a project ID, `walde init` reads the `projectId` of an existing `walde.json`, waits until the project is `ACTIVE`, and prompts for each UI setting, offering the same defaults.

## 4. The walde.json shape

After `walde init`, the file has its full form:

```json
{
  "apiVersion": "2026-04-14",
  "projectId": "my-project-id",
  "ui": {
    "buildCommand": "npm install && npm run build",
    "workingDirectory": "./dev/ui",
    "distFolder": "dist"
  }
}
```

`projectId` links the workspace to the project. `ui.buildCommand` is the shell command that builds the UI; it installs the UI dependencies first because `walde push` also runs in a fresh clone, where `dev/ui/node_modules` does not exist. Set it to `null` to skip the build step and upload a `dist` folder you built yourself. `ui.workingDirectory` is where the build runs, relative to the project root. `ui.distFolder` is the output directory inside the working directory. Content and assets live in the platform (managed through the hub, the CLI publish commands, or the SDK), not in `walde.json`. Commit `walde.json` to version control.

## 5. The local development loop

```bash
walde dev
```

`walde dev` first checks the cloud code and syncs the user pool registries, then starts three processes and streams their output with `[api]` and `[ui]` prefixes:

1. A local cloud server on `http://localhost:3001`, serving the tasks of `dev/cloud/src/tasks` (and legacy `dev/cloud/src/apis`) with the stores of `dev/cloud/src/stores`.
2. The Vite dev server from `dev/ui`.
3. A TypeScript watcher over `dev/cloud`, which prints only errors under `[api]`.

The Vite dev server proxies requests to `/_walde/api` to the local server, so frontend code calls API tasks exactly as it does in production. It never forwards `/_walde/dev/`, whose routes run the project's code for commands on this machine. If `dev/ui/vite.config.ts` has no `bypass` for that path, because the project is older, add it before you run Vite with `--host`; without it, anyone on your network can run those routes:

```typescript
function isLocalCommandRoute(url: string | undefined): boolean {
  const { pathname } = new URL(url ?? '/', 'http://localhost');
  return pathname.replace(/\/+/g, '/').startsWith('/_walde/dev/');
}

// in server.proxy, beside target and changeOrigin:
bypass: (request) => (isLocalCommandRoute(request.url) ? false : undefined),
```

The notification relay is mocked locally: the server injects a stand-in configuration for `this.context.cloud` / `MakeWaldeCloud()`, and every notification a task pushes is logged (op, target, title, body) to the `[api]` console stream instead of emailed, so the success path of the contact-form pattern is testable in local development. A failed check prints its findings and stops before any server starts. Press `Ctrl+C` to stop the session; `cli.md` lists the warnings the command prints before starting.

### Try a workflow locally

`walde dev` runs the [workflows](backend.md#workflows) of the project with the rules of the platform, without a login and without a deployed site. Keep it running and use a second terminal. A coding agent does the same before it pushes a workflow.

```console
$ walde workflow start handle-customer-request --local --state '{"message":"My parcel arrived damaged"}'
✓ Started handle-customer-request
  Case: #8 (01KD5T7Q2M8Z4V6N3X9R1C0WBH)
  Run:  01KD5T7Q2N5K7J9M1P3R5T7V9X
```

The terminal of `walde dev` shows what happens to the run, and the command for everything that waits:

```text
[workflow] #8 handle-customer-request  classify succeeded in 412 ms
[workflow] #8 handle-customer-request  coolDown waits until 25 Dec 2026, 10:14
             Skip the wait: walde workflow skip 8
[workflow] #8 handle-customer-request  approve asks anna@example.com: Refund 40 EUR for order 7731?
             Answer it: walde workflow answer 8 "Approve"   (choices: Approve, Refuse)
```

1. **End a wait** with `walde workflow skip 8`. For a callback, send the printed `curl` command with the answer of the other system.
2. **Answer a question** with `walde workflow answer 8 "Approve"`. No message is sent to anybody.
3. **Look at the case** with `walde case show 8 --local`, `walde case events 8 --local`, and `walde case step 8 classify --local`. All commands of `walde case` take `--local`.
4. **Edit the code** while a run is under way. The server restarts, and a step that was working starts again with the new code.
5. **Start over** by stopping `walde dev` and deleting `dev/cloud/.walde/cases`, or the folder of one case in it.

[How local runs differ](backend.md#how-local-runs-differ-from-a-deployed-site) lists what a local run cannot show.

## 6. Build and deploy

```bash
walde push [--target <stageName>] [--site-id <siteId>] [--no-cache-invalidation]
```

`push` resolves the target site from the project's stages (`--target`, default `prod`) or directly from `--site-id`, then runs the full cycle. When `dev/cloud/package.json` exists it first installs the cloud package dependencies (a type-checked UI build resolves its contracts' imports, such as zod, from `dev/cloud/node_modules`), syncs the user pool registries, and type-checks the cloud code. It then builds the UI with `ui.buildCommand` (a missing `{workingDirectory}/{distFolder}` stops the push with a message naming that command), pushes the cloud code from `dev/cloud/src/tasks`, `apis`, `stores`, and `user-pools` and waits until the platform has applied it, uploads the UI from `{workingDirectory}/{distFolder}`, and invalidates the CDN cache (unless `--no-cache-invalidation` is set). A failed step stops the push. Nothing has changed on the site when it fails before the cloud code step or when the platform refuses the cloud code; when the UI upload fails, the new cloud code already runs under the previous UI, and the message says what the site shows. Each step prints progress with timing.
