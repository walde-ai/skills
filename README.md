![Walde](assets/walde.png)

# Walde skills

This repository contains skills for AI coding agents: folders of instructions an agent loads when it starts a task. Installing them teaches your agent how to build on Walde, so you stop pasting documentation into the chat and the agent stops guessing. The result is a developer who creates high-quality software products without worrying about boilerplate.

Two skills ship here. The `walde` skill covers the platform: the workspace layout, the `walde` CLI, the SDK read path for frontend code, backend Cloud API handlers, and the content model. The `developer` skill covers general software craftsmanship: clean architecture, code maintainability, and TypeScript rules. An agent loads the first whenever it touches anything Walde-specific and the second before it writes any code at all.

Installed agents keep themselves honest about currency. Before starting a task, the agent reads the `VERSION` file shipped beside each skill, compares it with the published version of this repository, and tells you when a newer release exists so you can update. The agent never modifies its own installation.

## Install

Hand installation to your agent. Prompt it with the following, copied verbatim:

```
Install the Walde skills from this repository by following the setup instructions at https://github.com/walde-ai/skills/blob/main/SETUP.md
```

The agent follows SETUP.md, which covers Claude Code, OpenCode, GitHub Copilot, Codex, and generic agents with no skills mechanism.
