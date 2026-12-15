# Getting started

The path from zero to a running, deployed Walde project.

## 1. Log in

```bash
walde login
```

Interactive prompts ask for email and password. This is the user's step, not yours: never run `walde login` on behalf of the user, ask the user to run it themselves. Once they have, you are free to use the CLI. Credentials are stored in `~/.walde/credentials.json` (stage-qualified when `--stage` is set); never commit them to version control.

## 2. Create the project

```bash
walde project create [--name <name>] [--site-id <siteId>] [--create-site <name>] [--region <region>]
```

`--name` sets the project name, otherwise the command prompts for it. `--site-id` attaches an existing site as the project's `prod` stage. `--create-site` creates a new site with the given name for the `prod` stage, in the AWS region given with `--region` (for example `eu-central-1`).

Provisioning is asynchronous: the command prints the project ID and returns. Then initialise the local workspace with:

```bash
walde init <project-id>
```

## 3. What walde init creates

`walde init` seeds a minimal `walde.json` carrying the project ID, polls the backend until the project reaches the `ACTIVE` state, and prompts interactively for the UI configuration, offering these defaults: `workingDirectory=./dev/ui`, `distFolder=dist`. It then scaffolds the workspace:

- `dev/cloud/src/tasks`, `dev/cloud/src/contracts`, `dev/cloud/src/domain`, and `dev/cloud/src/infra` — the cloud package: one task per file in `tasks` (legacy `dev/cloud/src/apis` workspaces continue to work), zod schemas and inferred types in `contracts`, business logic in `domain`, adapters in `infra`
- `dev/ui` — a Vue 3 + Vite application with TypeScript, a `dev` script that runs Vite, and a `build` script that type-checks with `vue-tsc` before bundling; its Vite config proxies `/_walde/api` requests to the local server, and `dev/ui/types/walde-cloud-api/index.d.ts` carries the auto-managed `WaldeApiRegistry` augmentation

## 4. The walde.json shape

After `walde init`, the file has its full form:

```json
{
  "apiVersion": "2026-04-14",
  "projectId": "my-project-id",
  "ui": {
    "buildCommand": "npm run build",
    "workingDirectory": "./dev/ui",
    "distFolder": "dist"
  }
}
```

`projectId` links the workspace to the project. `ui.buildCommand` is the shell command that builds the UI; set it to `null` to skip the build step. `ui.workingDirectory` is where the build runs, relative to the project root. `ui.distFolder` is the output directory inside the working directory. Content and assets live in the platform (managed through the hub, the CLI publish commands, or the SDK), not in `walde.json`. Commit `walde.json` to version control.

## 5. The local development loop

```bash
walde dev
```

`walde dev` first checks the cloud code and syncs the user pool registries, then starts three processes and streams their output with `[api]` and `[ui]` prefixes:

1. A local cloud server on `http://localhost:3001`, serving the tasks of `dev/cloud/src/tasks` (and legacy `dev/cloud/src/apis`) with the stores of `dev/cloud/src/stores`.
2. The Vite dev server from `dev/ui`.
3. A TypeScript watcher over `dev/cloud`, which prints only errors under `[api]`.

The Vite dev server proxies requests to `/_walde/api` to the local server, so frontend code calls API tasks exactly as it does in production. The notification relay is mocked locally: the server injects a stand-in configuration for `this.context.cloud` / `MakeWaldeCloud()`, and every notification a task pushes is logged (op, target, title, body) to the `[api]` console stream instead of emailed, so the success path of the contact-form pattern is testable in local development. A failed check prints its findings and stops before any server starts. Press `Ctrl+C` to stop the session; `cli.md` lists the warnings the command prints before starting.

## 6. Build and deploy

```bash
walde push [--target <stageName>] [--site-id <siteId>] [--no-cache-invalidation]
```

`push` resolves the target site from the project's stages (`--target`, default `prod`) or directly from `--site-id`, then runs the full cycle. When `dev/cloud/package.json` exists it first installs the cloud package dependencies (a type-checked UI build resolves its contracts' imports, such as zod, from `dev/cloud/node_modules`), syncs the user pool registries, and type-checks the cloud code. It then builds the UI with `ui.buildCommand`, uploads the files from `{workingDirectory}/{distFolder}`, invalidates the CDN cache (unless `--no-cache-invalidation` is set), and pushes the cloud code from `dev/cloud/src/tasks`, `apis`, `stores`, and `user-pools`. A failed step stops the push before anything uploads. Each step prints progress with timing.
