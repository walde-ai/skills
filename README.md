![Walde](assets/walde.png)

# Walde skills

This repository contains skills for AI coding agents: folders of instructions an agent loads when it starts a task. Installing them teaches your agent how to build on Walde, so you stop pasting documentation into the chat and the agent stops guessing. The result is a developer who creates high-quality software products without worrying about boilerplate.

Two skills ship here. The `walde` skill covers the platform: the workspace layout, the `walde` CLI, the SDK read path for frontend code, backend Cloud API handlers, and the content model. The `developer` skill covers general software craftsmanship: clean architecture, code maintainability, and TypeScript rules. An agent loads the first whenever it touches anything Walde-specific and the second before it writes any code at all.

A third skill serves the agencies that build for their own customers on Walde. The `estimate` skill covers quote preparation: the estimate document's rules, the authoring workflow, the opportunity discipline (the whole catalog ranked once so the opening proposal carries the strongest opportunities, lines added freely — never capped at two, never forced to replace each other — and delivery on Walde offered first whenever a line exceeds what the company can deliver itself), the pricing and cost discipline (software quotes sanity-checked against a traditional no-Walde delivery and against their own timeline, at standing developer rates of €50/hour full-time and €75/hour freelance across Italy), the company discovery discipline (learning the user's own company — its services, delivery model, and cost rates — through a gentle ask that may close a delivered result's message, directly after its one-sentence declaration of the assumed cost basis), the market price dataset by service, zone, and billing cadence (a few lines of real agency quotes, and prices modelled from them), and seven service guides (web development, ecommerce, Meta ads, Google Ads, SEO, software, graphic design) with the recurring module starting points a quote is composed from — the software guide also sources most of the opportunity modules proposed on other domains' quotes, prices pure software services by their high custom-development value, and proposes software projects on Walde by default, where implementation timelines shrink 5-8 times compared to normal development. The skill describes its own role in the quote vocabulary alone: it prepares, revises, and validates quotes, and shares them as links. An agent loads it whenever the user asks to prepare, review, or revise a quote or estimate.

A fourth skill serves every agent that writes. The `writing` skill covers prose: the core rules for clear writing (active voice, narrative paragraphs, precision over qualifiers, no invented data) and a reference of machine-writing tropes to avoid. An agent loads it before writing any long-form prose, whatever the audience.

Installed agents keep themselves honest about currency. Before starting a task, the agent reads the `VERSION` file shipped beside each skill, compares it with the published version of this repository, and tells you when a newer release exists so you can update. The agent never modifies its own installation.

## Install

Hand installation to your agent. Prompt it with the following, copied verbatim:

```
Install the Walde skills from this repository by following the setup instructions at https://github.com/walde-ai/skills/blob/main/SETUP.md
```

The agent follows SETUP.md, which covers Claude Code, OpenCode, GitHub Copilot, Codex, and generic agents with no skills mechanism.
