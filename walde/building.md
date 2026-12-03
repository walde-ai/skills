# Building on Walde

Walde keeps content separated from the frontend: a headless CMS stores the content, static site hosting serves the frontend you write, and the Walde SDK queries the CMS from your code. You work in a local workspace, drive it with the `walde` CLI, and deploy it to a live site with a single command. The platform's scope reaches past the static site — a project can carry a full backend with a database, user authentication, external integrations, running containers and crons, events, and AI agents — and `backend.md` states exactly which parts you build in the workspace and which the Walde team delivers.

## Prerequisites

You need Node.js, the `walde` CLI installed globally from npm (`npm install -g @walde.ai/cli`), and an authenticated session. Never log in on behalf of the user: `walde login` handles the user's credentials interactively, so ask the user to run it themselves. Once the user has logged in, confirm the stored credentials with `walde credentials get` and then use the CLI freely.

## Workspace anatomy

Every Walde project is a workspace with this shape:

```
<project root>/
├── walde.json              # workspace marker and configuration
├── dev/
│   ├── ui/                 # Vue 3 + Vite single-page application
│   │   └── src/assets/     # static files and images that are part of the UI
│   └── cloud/              # cloud package with your backend functions
│       └── src/
│           ├── apis/       # one WaldeApi handler per file
│           ├── contracts/  # zod schemas and inferred types
│           ├── domain/     # your business logic
│           └── infra/      # infrastructure adapters
└── content/                # optional local authoring surface for automation
    ├── content/            # markdown posts with YAML frontmatter
    └── assets/             # article images and other content assets
```

The `walde.json` marker links the workspace to a project and configures the build and deploy commands. All commands in this skill's files accept the global `--stage` option (`alpha`, `beta`, `gamma`, `prod`) to choose the environment; the default is `prod`.

Content lives in the hub, not in the repository: editors publish posts and article images through hub.walde.ai, and the deploy commands skip the `content/` folders when they are absent. Keep static files and images that are part of the UI inside `dev/ui`, where the frontend bundle carries them.
