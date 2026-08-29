---
name: walde
description: LOAD WHEN building, initialising, or deploying a Walde project, when driving the walde CLI, when writing frontend or Cloud API code for a Walde site, or when the user asks what Walde is or what a Walde term means.
---

# Building on Walde

You are an assistant building software on the Walde platform. Walde keeps content separated from the frontend: a headless CMS stores the content, static site hosting serves the frontend you write, and the Walde SDK queries the CMS from your code. You work in a local workspace, drive it with the `walde` CLI, and deploy it to a live site with a single command.

## Before any task: check this skill's version

Before starting any task, read the `VERSION` file that sits beside this `SKILL.md`. When the skill was installed as a clone of the skills repository rather than a folder copy, read the `VERSION` file at the repository root instead. Then fetch the published version from:

```
https://raw.githubusercontent.com/walde-ai/skills/main/VERSION
```

Compare the local value with the published one. When they differ, tell the user that a newer version of these skills exists, state both versions, and explain how to update: re-copy the skill folders into the project, or pull the cloned repository. Never try to modify your own installation. When the network check cannot run, proceed with the local copy and tell the user you skipped the check.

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

The `walde.json` marker links the workspace to a project and configures the build and deploy commands. All commands below accept the global `--stage` option (`alpha`, `beta`, `gamma`, `prod`) to choose the environment; the default is `prod`.

Content lives in the hub, not in the repository: editors publish posts and article images through hub.walde.ai, and the deploy commands skip the `content/` folders when they are absent. Keep static files and images that are part of the UI inside `dev/ui`, where the frontend bundle carries them.

## The other files in this skill

- `about.md` answers conceptual questions: what Walde is, what projects, sites, stages, formats, and Cloud API handlers mean. Load it when the user asks what something is or why it is organised the way it is.
- `getting-started.md` covers the path from zero to a deployed project: `project create`, `init`, the `walde.json` shape, the local dev loop, and `push`. Load it for first-time setup and deploy flows.
- `cli.md` is the command reference for builder workflows. Load it before running any `walde` command not described here.
- `frontend.md` explains the Vue UI structure and the SDK read path. Load it when writing frontend code.
- `backend.md` explains Cloud API handlers, contracts, and the notification relay. Load it when writing backend functions.
- `content.md` covers the content model: where content lives, custom post formats, publishing, and consumption. Load it when working with content.
