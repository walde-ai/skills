# Building on Walde

Walde keeps content separated from the frontend: a headless CMS stores the content, static site hosting serves the frontend you write, and the Walde SDK queries the CMS from your code. You work in a local workspace, drive it with the `walde` CLI, and deploy it to a live site with a single command. The platform's scope reaches past the static site — a project can carry a full backend with a database, user authentication, external integrations, scheduled tasks, running containers, events, and AI agents — and `backend.md` states exactly which parts you build in the workspace and which the Walde team delivers. `agents.md` covers the agents you write yourself.

## Prerequisites

You need Node.js, the `walde` CLI installed globally from npm (`npm install -g @walde.ai/cli`), and an authenticated session. Never log in on behalf of the user: `walde login` handles the user's credentials interactively, so ask the user to run it themselves. Once the user has logged in, confirm the stored credentials with `walde credentials get` and then use the CLI freely.

## Workspace anatomy

Every Walde project is a workspace with this shape:

```text
<project root>/
├── walde.json              # workspace marker and UI build configuration
└── dev/
    ├── ui/                 # Vue 3 + Vite single-page application
    │   ├── src/assets/     # static files and images that are part of the UI
    │   └── types/          # auto-managed WaldeApiRegistry type augmentation
    └── cloud/              # cloud package with your backend tasks and stores
        └── src/
            ├── tasks/      # one WaldeTask / WaldeApi per file (legacy apis/ also supported)
            ├── contracts/  # zod schemas and inferred types
            ├── stores/     # one WaldeStore per file
            ├── workflows/  # one WaldeWorkflow per file
            ├── tools/      # one WaldeTool per file, what an agent can do
            ├── skills/     # one WaldeSkill per file, with its SKILL.md in a folder
            ├── agents/     # one WaldeAgent or WaldeAgentProfile per file
            ├── steps/      # one WaldeAgentStep or WaldeCallbackStep per file, for the workflows
            ├── domain/     # your business logic
            └── infra/      # infrastructure adapters
```

The `walde.json` marker links the workspace to a project and configures the UI build. By default the CLI talks to the Walde platform with no configuration. Every command accepts the global `--stage <name>` option, which selects a named configuration: the CLI reads `walde.<name>.json` from the workspace or from `~/.walde/` and keeps that configuration's credentials apart, in `~/.walde/credentials.<name>.json`. You do not need it unless Walde gives you a stage name; the `cli.md` file of this skill has the details.

Content lives in the hub, not in the repository: editors publish posts and article images through hub.walde.ai, and automated flows push them through the CLI publish commands or SDK. Keep static files and images that are part of the UI inside `dev/ui`, where the frontend bundle carries them.
