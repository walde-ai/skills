# About Walde

Reference for questions rather than work. When the user asks what Walde is, what a term means, or why something is organised the way it is, answer from here so conceptual answers stay consistent.

## What Walde is

Walde is a platform for building high-performance websites that keeps the frontend separated from the content. Three parts make this work. A headless content management system stores and versions the content. Static site hosting serves the frontend the developer builds. An SDK queries the CMS from frontend code. Editors change content without a rebuild, and developers change the frontend without touching content.

## Projects, sites, and stages

A project represents one product: the source files for its frontend, its backend functions, its content formats, and its deployment configuration. A site is a live instance of a project's web app: a domain, a CDN distribution, and the storage that backs them. A project deploys to its sites through named stages such as `prod`, so one project can run a test site and a production site from the same source. Format definitions belong to the project; the frontend, content, and assets deploy per site.

## Content, custom post formats, and assets

Content is what the site publishes: posts, articles, any document the site renders. Content is created and managed in the hub, so nothing about it needs to live in the project repository; the workspace offers local markdown authoring only as an automation surface. The native post format is the built-in shape of a post: metadata plus a markdown body. A custom post format is a named, ordered sequence of typed fields the project defines, such as a recipe with a title, a servings count, and a cover image. Posts of any format belong to a site. Assets are the images that belong to articles and other content: they are uploaded through the hub and served under the `_walde/assets` path prefix of the site origin. Static files and images that are part of the UI itself are not assets; they live in the UI source and travel with the frontend bundle.

## Cloud API handlers

A Cloud API handler is a serverless function written in the workspace and deployed with it. The frontend calls it through the SDK with full type-safety, and the platform validates every request against the schema the handler declares before the handler code runs. A handler can relay a notification to the site's administrators; it cannot open a database or keep state. The backend surface of a Walde project is exactly this kind of handler, nothing else.

## Hub, CLI, and SDK

The hub (hub.walde.ai) is the web application where users manage their Walde resources through a browser: projects, sites, content, and posts of custom formats. The CLI (`walde`, alias `we`) drives the same resources from a terminal and is the tool that creates, builds, and deploys a workspace. The SDK (`@walde.ai/sdk`) is the programming surface: it powers the CLI, frontend code uses its read APIs to fetch published content and call Cloud API handlers, and Node code can use its write APIs for custom applications. `@walde.ai/vue` wraps the SDK for Vue with composables.

## Where the platform ends

Walde hosts the frontend, stores the content, and runs the Cloud API handlers. It is not a general application host. There are no databases, no long-running processes, no filesystem writes, and no arbitrary third-party integrations. A handler computes a response and returns it; anything the product must remember belongs in its content, and anything it must communicate goes through the notification relay.
