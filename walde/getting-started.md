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

`walde init` seeds a minimal `walde.json` carrying the project ID, polls the backend until the project reaches the `ACTIVE` state, and prompts interactively for the UI and content configuration, offering these defaults: `workingDirectory=./dev/ui`, `distFolder=dist`, `contentPath=content/content`, `assetsPath=content/assets`. It then scaffolds the workspace:

- `dev/cloud/src/apis`, `dev/cloud/src/contracts`, `dev/cloud/src/domain`, and `dev/cloud/src/infra` — the cloud package: one handler per file in `apis`, zod schemas and inferred types in `contracts`, business logic in `domain`, adapters in `infra`
- `dev/ui` — a Vue 3 + Vite application with TypeScript, a `dev` script that runs Vite, and a `build` script that type-checks with `vue-tsc` before bundling; its Vite config proxies `/_walde/api` requests to the local cloud API server. Static files and images that are part of the UI belong here, bundled with the frontend
- `content/content` and `content/assets` — optional local folders for markdown authoring and article images when you drive content through automation. Content itself is managed in the hub: editors write posts, upload images, and publish from the browser, and the deploy skips these folders when they are absent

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
  },
  "content": {
    "contentPath": "content/content",
    "assetsPath": "content/assets"
  }
}
```

`projectId` links the workspace to the project. `ui.buildCommand` is the shell command that builds the UI; set it to `null` to skip the build step. `ui.workingDirectory` is where the build runs, relative to the project root. `ui.distFolder` is the output directory inside the working directory. `content.contentPath` and `content.assetsPath` are the content and asset folders, relative to the project root. Commit `walde.json` to version control.

## 5. The local development loop

```bash
walde dev
```

This starts two processes and streams their output with `[api]` and `[ui]` prefixes:

1. A local cloud API server on `http://localhost:3001`, watching `dev/cloud/src/apis`.
2. The Vite dev server from `dev/ui`.

The Vite dev server proxies requests to `/_walde/api` to the API server, so frontend code calls Cloud API handlers exactly as it does in production. The notification relay is mocked locally: the API server injects a stand-in configuration for `MakeWaldeCloud()`, and every notification a handler pushes is logged (op, target, title, body) to the `[api]` console stream instead of emailed — the success path of the sanctioned contact-form pattern is fully testable in local development. Press `Ctrl+C` to stop both processes.

## 6. Build and deploy

```bash
walde push [--target <stageName>] [--site-id <siteId>] [--no-cache-invalidation]
```

`push` resolves the target site from the project's stages (`--target`, default `prod`) or directly from `--site-id`, then runs the full cycle: it installs the cloud package dependencies when `dev/cloud/package.json` exists (always first, because a type-checked UI build resolves its cloud API contracts' imports — e.g. zod — from `dev/cloud/node_modules`), builds the UI with `ui.buildCommand`, uploads the files from `{workingDirectory}/{distFolder}`, pushes content from `content.contentPath` and assets from `content.assetsPath` (skipping both when the folders are absent, which is the normal case when content is managed in the hub), and deploys the Cloud API handlers from `dev/cloud/src/apis` when that folder exists. Each step prints progress with timing.

After a successful deploy, the CDN cache is invalidated automatically so changes are visible immediately; pass `--no-cache-invalidation` to skip that step.
