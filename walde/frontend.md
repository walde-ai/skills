# Frontend

How the UI is structured and how it reads content and calls backend functions.

## The scaffolded application

`dev/ui` is a Vue 3 single-page application built with Vite and the official Vue plugin, written in TypeScript. The `build` script runs `vue-tsc` before `vite build`, so a build fails on type errors; keep types correct rather than suppressing them. `main.ts` mounts the root `App.vue` component, and `index.html` carries the entry point.

Keep the source organised by feature rather than by file type: one folder per page or feature under `src/`, each holding its components, and shared components in a common folder. Use the SDK entry described below in a small module of its own so every component obtains the same instance.

## Creating the SDK client

The browser entry of `@walde.ai/sdk` exports `MakeWalde`:

```typescript
import { MakeWalde } from '@walde.ai/sdk';

// In the browser: detects the content endpoint from the site origin
const walde = MakeWalde();

// Anywhere else (Node, tests): pass the URL explicitly
const waldeWithUrl = MakeWalde({ url: 'https://<your-site-origin>/_walde/content' });
```

In the browser you never configure a URL: `MakeWalde()` derives the content endpoint from `window.location.origin`. Outside a browser context the explicit `url` is required.

## Reading content

Every read goes through the fluent API and resolves to a `Result`, so handle both sides of every call:

```typescript
const result = await walde.contents().key('blog/my-post').locale('en-us').resolve();

if (result.isOk()) {
  const content = result.unwrap();
  console.log(content.parts);
} else {
  console.error(result.unwrapErr().message);
}
```

Four entry points exist: `.key('blog/my-post')` fetches by content key, `.id('content-id')` by ID, and `.name('My Post')` by name; each accepts `.locale(...)` and executes on `.resolve()`. `.list()` resolves to an array of all published content. The manifest lists everything published on the site with IDs, keys, names, and locales, and — since every entry also carries the post's `formatId` and its `references` (the content ids each reference field holds) — it answers "which posts reference this one" from the one fetch you already make, resolving a reference with a single fetch by id (see the content file for the pattern):

```typescript
const result = await walde.manifest().resolve();
if (result.isOk()) {
  console.log(result.unwrap().contents);
}
```

## The Vue plugin (optional)

`@walde.ai/vue` wraps the SDK for Vue. Register the plugin once, then use the composables in components:

```typescript
import { createApp } from 'vue';
import { createWalde } from '@walde.ai/vue';

const app = createApp(App);
app.use(createWalde({ url: 'https://your-site-origin' }));
app.mount('#app');
```

`useContent(key)` returns `{ content, isLoading, error }` reactive refs and refetches when the key changes. `useContentList()` returns the manifest as `{ contents, isLoading, error }`. `useArticle(slug)` finds the content entry whose key contains the slug and returns `{ article, isLoading, error }` with `article.body` rendered to HTML. `useArticles()` lists the site's native posts as `{ slug, name }` (custom-format posts are not articles); `useArticle` likewise resolves a slug to a native post only. The composables throw a `WaldeUsageError` when used outside a plugin scope.

## Two platform behaviours to know

First, the site is a single-page application behind a CDN fallback: any request to an unknown path returns the HTML of `index.html`, never JSON. Route unknown paths to a 404 page in your router instead of expecting the server to answer them.

Second, assets live under the `_walde/assets` path prefix of the site origin. Reference uploaded assets with that prefix (`/_walde/assets/images/logo.png`), and remember that custom-format `image` and `file` field values arrive as strings beginning with `assets/`, which you resolve against the same prefix.
