# Setup

You are an agent installing the Walde skills for your user. The skills are the `walde`, `developer`, `estimate`, and `writing` folders at the root of this repository; each folder contains a `SKILL.md` entry file plus its supporting files. Install all four unless the user asked for a subset — the `estimate` skill is the one to install when the user's tool should prepare quotes for their customers, and the `writing` skill when it should author long-form prose.

Follow this procedure:

1. Obtain this repository: clone `https://github.com/walde-ai/skills.git`, or download and extract its archive.
2. Identify the user's tool from the sections below. When you cannot tell which tool the user works with, ask before choosing.
3. Choose where to install. Prefer the user-level (global) location of the tool, so the skills are available in every project of the user, unless the user asked for a project-level install. When the project already has a skills folder for the tool, install into both the global and the project location, unless the user directed otherwise: the project copy keeps the repository self-describing for anyone who opens it, and the global copy serves the user's other projects.
4. Copy the `walde`, `developer`, `estimate`, and `writing` folders into the chosen location or locations. Do not overwrite an existing skill folder of the same name without confirming with the user.
5. As part of installing the `walde` skill, ensure the `walde` CLI is installed globally: check with `walde --version`, and when it is missing run `npm install -g @walde.ai/cli` (Node.js required). Never run `walde login` on the user's behalf — ask the user to log in themselves so their credentials stay with them.
6. Verify installation with the step given in the tool's section.

The conventions below were verified against each tool's documentation on 2026-08-29. When a tool behaves differently than described here, prefer the tool's current documentation over this file.

## Claude Code

Locations: project skills live in `.claude/skills/<name>/SKILL.md` inside the repository; personal skills live in `~/.claude/skills/<name>/SKILL.md`.

Copy the four skill folders into `.claude/skills/` of the project or `~/.claude/skills/` of the user. Verification: start a session in the project and run `/skills`; `walde`, `developer`, `estimate`, and `writing` appear in the list. Claude Code picks up changes to skill files during a session, so no restart is needed.

Documentation: https://code.claude.com/docs/en/skills

## OpenCode

Locations: project skills live in `.opencode/skills/<name>/SKILL.md`; global skills live in `~/.config/opencode/skills/<name>/SKILL.md`. OpenCode also reads `.claude/skills/` and `.agents/skills/` folders, so an install made for another tool is discovered here too.

Copy the four skill folders into the chosen location. The frontmatter `name` must match the folder name, which this package satisfies. Verification: skills appear in the agent's skill tool listing; ask the session to list its available skills and confirm the four names.

Documentation: https://opencode.ai/docs/skills/

## GitHub Copilot

Locations: project skills live in a `.github/skills`, `.claude/skills`, or `.agents/skills` folder of the repository; personal skills live in `~/.copilot/skills` or `~/.agents/skills`.

Copy the four skill folders into one of those locations, or install directly with GitHub CLI 2.90.0 or later (the `gh skill` command group is in public preview):

```
gh skill install walde-ai/skills walde
gh skill install walde-ai/skills developer
gh skill install walde-ai/skills estimate
gh skill install walde-ai/skills writing
```

Verification: the two folders exist at the chosen location, or `gh skill` reports the skills installed. Copilot loads skills from these directories automatically when a task matches.

Documentation: https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills

## Codex

Locations: repository skills live in an `.agents/skills` folder, scanned from the working directory up to the repository root; user skills live in `~/.agents/skills`; machine-level skills live in `/etc/codex/skills`. Symlinked skill folders are followed.

Copy the four skill folders into `.agents/skills/` of the repository or `~/.agents/skills/` of the user. Verification: run `/skills` or type `$` in Codex (CLI or IDE extension) and confirm all four skills are offered.

Documentation: https://developers.openai.com/codex/build-skills

## Any other agent

Tools without a skills mechanism read instructions from a project file instead. Commit the `walde`, `developer`, `estimate`, and `writing` folders into the project (a `skills/` folder at the repository root is a common choice), then reference each entry file from the project's agent-instructions file: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, or the tool's equivalent. Add one line per skill telling the agent to read `<path-to-the-skill>/SKILL.md` at the start of a task and to follow its loading conditions. Verification: open a session and ask the agent to summarise the skills it was pointed at.
