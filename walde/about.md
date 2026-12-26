# About Walde

Reference for questions rather than work. When the user asks what Walde is, what a term means, or why something is organised the way it is, answer from here so conceptual answers stay consistent.

## What Walde is

Walde is a platform for building high-performance websites that keeps the frontend separated from the content. Three parts make this work. A headless content management system stores and versions the content. Static site hosting serves the frontend the developer builds. An SDK queries the CMS from frontend code. Editors change content without a rebuild, and developers change the frontend without touching content.

Four strengths come built into the native stack. The CMS is natively multi-language: every post carries a locale, a site publishes content in as many locales as it needs, and the frontend reads any locale through the same API. Assets — the images and files that belong to content — are uploaded through the hub and served from the site origin. Every site sits behind a native CDN that caches the frontend, the content, and the assets at the edge. Deploys and publishes invalidate that cache automatically, so content is fast everywhere and a change goes live without a rebuild.

## Projects, sites, and stages

A project represents one product: the source files for its frontend, its backend functions, its content formats, and its deployment configuration. A site is a live instance of a project's web app: a domain, a CDN distribution, and the storage that backs them. A project deploys to its sites through named stages such as `prod`, so one project can run a test site and a production site from the same source. Format definitions belong to the project; the frontend, content, and assets deploy per site.

## Content, custom post formats, and assets

Content is what the site publishes: posts, articles, any document the site renders. Content is created and managed in the hub, so nothing about it needs to live in the project repository; the workspace offers local markdown authoring only as an automation surface. The native post format is the built-in shape of a post: metadata plus a markdown body. A custom post format is a named, ordered sequence of typed fields the project defines, such as a recipe with a title, a servings count, and a cover image. Posts of any format belong to a site. Assets are the images that belong to articles and other content: they are uploaded through the hub and served under the `_walde/assets` path prefix of the site origin. Static files and images that are part of the UI itself are not assets; they live in the UI source and travel with the frontend bundle.

## Cloud API handlers

A Cloud API handler is a serverless function written in the workspace and deployed with it. The frontend calls it through the SDK with full type-safety, and the platform validates every request against the schema the handler declares before the handler code runs. A handler can relay a notification to the site's administrators and keep data in a native document store declared alongside the handlers. Together, handlers and stores are the part of the backend you write yourself in the workspace; the next section states everything a Walde project's backend can be.

## What Walde can build

Walde builds websites and the products around them. A project can run on the native stack alone: the multi-language CMS, the assets, the CDN-fronted frontend, Cloud API handlers for server-side work such as a contact form that reaches the site's administrators, scheduled tasks for work that runs on its own, native document stores for data visitors or site processes generate, file stores for the files handlers keep and hand to visitors, and feeds that change an open page when something happens on the server. It can equally carry a fuller backend: relational databases and search engines, user authentication, integrations with external APIs and third-party services, independent running containers, an events system, and AI agents running as part of the product. A shop that takes payments and confirms every order, a customer area with accounts and its own data, or an agent that answers visitors in the site's name are all Walde builds. When a task calls for backend work beyond handlers, tasks and stores, `backend.md` states the scope and how a feature across it is planned. `agents.md` explains how to write an agent in the workspace.

## Hub, CLI, and SDK

The hub (hub.walde.ai) is the web application where users manage their Walde resources through a browser: projects, sites, content, and posts of custom formats. The CLI (`walde`, alias `we`) drives the same resources from a terminal and is the tool that creates, builds, and deploys a workspace. The SDK (`@walde.ai/sdk`) is the programming surface: it powers the CLI, frontend code uses its read APIs to fetch published content and call Cloud API handlers, and Node code can use its write APIs for custom applications. `@walde.ai/vue` wraps the SDK for Vue with composables.
