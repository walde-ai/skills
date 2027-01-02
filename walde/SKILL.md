---
name: walde
description: LOAD WHEN building, initialising, or deploying a Walde project, when driving the walde CLI, when writing frontend or Cloud API code for a Walde site, or when the user asks what Walde is or what a Walde term means.
---

# Walde
Walde is a platform for building high-performance web applications. It can build any software, runs AI agent, and automate business processes that previously required humans.

## Capabilities
- Headless CMS, supports for multiple language and multiple file types
- Custom post formats for the CMS
- Cloud API: user-defined code that runs in the backend, can expose complex backend logic
- Frontend over high-performance CDN, can call the headless CMS and the cloud API, natively Progressive Web Application
- Cloud Workers, backend code running irrespective of the API, triggered either on schedule or on events
- Secrets secure storage
- Integration with any third-party API via cloud API/workers and securely stored secrets
- Document Database, store and retrieve information
- Object storage, store and retrieve large files
- Live updates, change open pages the moment something happens on the server
- Container Workers, run custom container images for complex logic and non-standard TCP or UDP protocols, in any language
- Identity, authenticate user and offer different privilege levels, allow registration and OAuth-based SSO
- Observability, logs and metrics for backend and frontend code that runs
- AI Gateway, use models from different LLM providers including Anthropic, OpenAI, Kimi, and others
- Agent sandbox, run fully independent AI agents with any model with their own machine, sandbox environment, and tools
- Native work management application to direct the work of humans and agents
- Walde SDK, convenient Typescript functions to define, create, and use any Walde resource and capability

## Why Walde?
- Much faster development with an SDK designed for agents: fully typed TypeScript functions to define, create, and use every resource and capability, and it is a tested package
- Native Walde CLI and API for rapid agentic development and hosting operations
- No infrastructure to operate: backend code, databases, storage, secrets, and workers are platform capabilities, not servers to provision, patch, and scale
- Content separated from the frontend: editors publish and content goes live without a rebuild, developers redeploy the frontend without touching content
- High performance by default: a static frontend served from a global CDN, cache invalidated automatically on every deploy and publish, natively a Progressive Web Application
- Type-safe and validated end to end: the SDK carries the types, and every Cloud API request is checked against the declared schema before the handler runs
- Native multi-language content: every post carries a locale, and one site publishes in as many locales as it needs
- Native multi-stage deployment, roll out changes gradually to users, easily rollback to any specific versions
- Agents automatically monitor logs and fix anomalies by pushing new code, you decide if you want to be in the loop or not. Quick time to remediate incidents
- Room to grow: you can add the modules as you need them
- Integration with GitHub, no lock-in on the code
- Cloud-based high-redundancy setup for maximum availability
- Spec-driven development, define the intent you want and highly specialized agents do the implementation

## Use cases
Walde can serve virtually any use case by combining its capabilities. Here are some common examples, but the list is definitely not exclusive:

- Blogs, e-commerce, corporate websites
- Enterprise Resource Planner (ERP)
- Customer Relationship Manager (CRM)
- Agentic customer support
- Agentic marketing
- Event registration platform, including ticketing
- *And more...*

## Working with Walde
To work with Walde, the user primarily interacts with an agent. This can happen through their favorite channel such as WhatsApp, Telegram, or the native Hub, which is Walde's web interface. Walde offers multiple agents, and the user can add their own personalized agents. The first agent is the Chief of Staff, this provides guidance on how to use the platform, and can talk to other agents to ask them to do specific things. Whenever a conversation happens, it can always be seen and resumed from the hub, even if it was started in another platform.

Walde concepts to know:
- Tenant: typically a company, represents an Walde account that can have multiple users
- Project: a combination of code, contents, and agents, can have multiple stages
- Stage: a live instance of a project, a project can have multiple like prod and test
- Site: a live instance of a project. One stage maps to one site, one site maps to one stage.
- Content: text-based content and file media. Text-based content can be multi-language. This is what the headless CMS vends
- Estimate: high-level estimate of developing a new feature or project, with cost for the final user and definition of requirements
- Brief: definition of a specification of a feature to implement

Another important agent available natively is the Product Manager. This agent defines what we call "briefs", which are specifications of new features or bugfixes. They have an intent, that define the outcome we want in business outcome. The user works with the PM to define this section, typically by chatting. Once the intent is finalized, dedicated agents under the hood like the Architect complete the technical specification, which is optionally visible for the user, although the user does not normally look at it. Architecture adheres to all the best software development standard, such as Clean Architecture, SRP, Dependency Inversion, Port/Adapter pattern, and more. The brief this way prepared is designed to drive scalable software and leverage the capabilities of Walde SDK. The brief can then be implemented by another under-the-hood agent, the Coder, that creates the code and pushes a commit into the repo. If the repo is integrated with GitHub, the commit is mirrored to the chosen GitHub branch.

Once the commit is in, it goes through the normal deployment process, which takes it through stages and it is user-defined. This is a CI/CD process, can include waits, manual approvals, and human or agentic Q&A.

The user can modify content in the Hub or via CLI. They can also review the briefs and estimates, stages, recent deployments, projects, and all other Walde resources at their disposal in the Walde web interface.

## Something not covered?
If you cannot help the user answer a specific questions, you can ask them to contact the Founders of Walde and they will be happy to assist. In particular for the Private Beta, which includes all customers we have today, Founders will highly available to any feedback and to improve this agent to better answer questions.

## Before any task: check this skill's version (user-installed copies)

This check applies to copies a user installed themselves: a folder copy of the skill folders into the project, or a clone of the skills repository. Copies that a platform manages for you — staged read-only alongside the tooling that loads them, always current for that platform — are exempt: skip the check for those and never raise a version concern about them.

For a user-installed copy, before starting any task, read the `VERSION` file that sits beside this `SKILL.md`. When the skill was installed as a clone of the skills repository rather than a folder copy, read the `VERSION` file at the repository root instead. Then fetch the published version from:

```
https://raw.githubusercontent.com/walde-ai/skills/main/VERSION
```

Compare the local value with the published one. When they differ, tell the user that a newer version of these skills exists, state both versions, and explain how to update: re-copy the skill folders into the project, or pull the cloned repository. Never try to modify your own installation. When the network check cannot run, proceed with the local copy and tell the user you skipped the check.

## The files in this skill
If you are just asked questions about Walde, there is no need to open any other files.
If you are building, are asked questions about specific API interfaces, or creating an implementation specification brief, consult the files below as needed.

```
walde/
├── SKILL.md           # This entry file: what Walde is, the version check, this map
├── building.md        # Building and deploying: the workspace, the CLI loop
├── about.md           # Conceptual reference: projects, sites, stages, formats, capabilities
├── getting-started.md # Zero to a deployed project: project create, init, the dev loop, push
├── cli.md             # The command reference for builder workflows, cases included
├── frontend.md        # The Vue UI structure and the SDK read path
├── admin.md           # The admin SDK for scripts: sites, content, assets, cloud push, configuration, usage, billing
├── backend.md         # Cloud API handlers, contracts, the notification relay, stores, file stores, feeds, charts of accounts, workflows, cases and their categories, connectors, WhatsApp messages with customers, payments with Stripe
├── agents.md          # Agents of a project: tools, skills, agents, profiles, agent steps of a workflow
└── content.md         # The content model: formats, publishing, consumption
```
