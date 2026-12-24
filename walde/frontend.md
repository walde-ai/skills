# Frontend

How the UI is structured and how it reads content and calls backend functions.

## The scaffolded application

`dev/ui` is a Vue 3 single-page application built with Vite and the official Vue plugin, written in TypeScript. The `build` script runs `vue-tsc` before `vite build`, so a build fails on type errors; keep types correct rather than suppressing them. `main.ts` creates a router with web history and one route (`/`, named `home`, rendering `src/views/HomeView.vue`), installs the router and then the Walde plugin, and mounts the root `App.vue`, which renders only the router's view (`<RouterView />`); `index.html` carries the entry point. Add pages as route components under `src/views` and register them in the router.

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

Four entry points exist: `.key('blog/my-post')` fetches by content key, `.id('content-id')` by ID, and `.name('My Post')` by name; each needs `.locale(...)` (without it the read resolves to an error) and executes on `.resolve()`. A read resolves to the post's `name`, `key`, `format`, and `parts`, a map from field name to a part carrying `format` and `data`; the content file of this skill describes the parts. `.list()` resolves to the manifest's entries, one per published post, without their parts. The manifest lists everything published on the site with IDs, keys, names, and locales, and — since every entry also carries the post's `formatId` and its `references` (the content ids each reference field holds) — it answers "which posts reference this one" from the one fetch you already make, resolving a reference with a single fetch by id (see the content file for the pattern):

```typescript
const result = await walde.manifest().resolve();
if (result.isOk()) {
  console.log(result.unwrap().contents);
}
```

## The Vue plugin

`@walde.ai/vue` wraps the SDK for Vue. Its peer dependencies are `vue` 3.5 or later, `vue-router` 4.2 or later, and `@walde.ai/sdk`; the router is required because the package types `meta.auth` on routes and reads the active router. The scaffolded `main.ts` already registers the plugin once, after the router; the composables are then available in every component:

```typescript
import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import { createWalde } from '@walde.ai/vue';

const app = createApp(App);
app.use(router);
app.use(createWalde({ url: window.location.origin, serviceWorker: false }));
app.mount('#app');
```

Keep `url: window.location.origin`: one build is served by every stage's site, and each site serves content, manifests, authentication and Cloud APIs from its own origin, so a literal URL would point every stage at one site. `serviceWorker: false` skips registering `/walde-sw.js`; pass `true` (or omit the option) only after copying `walde-sw.js` from `@walde.ai/vue` into `public/`.

`useContent(key)` returns `{ content, isLoading, error }` reactive refs and refetches when the key changes. `useContentList()` returns the manifest as `{ contents, isLoading, error }`. `useArticle(slug)` finds the content entry whose key contains the slug and returns `{ article, isLoading, error }` with `article.body` rendered to HTML. `useArticles()` lists the site's native posts as `{ slug, name }` (custom-format posts are not articles); `useArticle` likewise resolves a slug to a native post only. The composables throw a `WaldeUsageError` when used outside a plugin scope.

`useWalde()` returns the SDK client the plugin created. Use it wherever code needs the SDK itself, for example to call Cloud APIs, instead of a second `MakeWalde({ url })`: it shares the plugin's session and caches. Call it in a component's `setup()` or another composable; code that wires the app in `main.ts` calls it through `app.runWithContext`, after `app.use(createWalde(...))`:

```typescript
import { createWalde, useWalde } from '@walde.ai/vue';

app.use(createWalde({ url: window.location.origin, serviceWorker: false }));
const api = app.runWithContext(() => useWalde()).cloud().api();
```

It throws a `WaldeUsageError` outside `setup()` or `runWithContext`, and in an app that did not install the plugin.

## Authentication

When a site declares one or more user pools, `walde.auth()` targets the default pool and `walde.auth('staff')` targets a named pool. The SDK reads `/_walde/manifests/user-pools.json` from the site origin on first use, so the frontend never copies a Cognito pool ID, client ID, or region into configuration.

Every pool signs users in by email only. `auth.user({ email })` takes `{ email }` and nothing else — there is no `username` or `id` selector in the browser. The SDK lowercases the email (locale-independent lowercase, without trimming) and sends it as the Cognito username, so `Ada@Example.com` and `ada@example.com` address the same account.

Self sign-up accepts an optional display name through `profile({ name })` and nothing else. Custom attributes are admin-only and are written only by backend handlers or the CLI; never send custom attributes from the browser.

Never put a password field in a Cloud API contract or send a user's password to a Cloud API handler. Sign-in uses Secure Remote Password (SRP) in the browser so the password never leaves the page, and the flows that establish a new password (`signUp`, `resetPassword`, `password(...).change()`, and `new-password-required`) send it directly from the browser to the identity provider over HTTPS.

```typescript
const auth = walde.auth();
const ada = auth.user({ email: 'ada@example.com' });

// Sign up, confirm, or resend a lost code
await ada.password('StrongPassword1!').profile({ name: 'Ada Lovelace' }).signUp().resolve();
await ada.code('482910').confirm().resolve();
await ada.resendCode().resolve();

// Sign in over SRP and branch on the four outcomes
const signInResult = await ada.password('StrongPassword1!').signIn().resolve();
if (signInResult.isOk()) {
  const outcome = signInResult.unwrap();
  if (outcome.status === 'signed-in') {
    console.log(outcome.user.id, outcome.user.email, outcome.user.groups);
  } else if (outcome.status === 'new-password-required') {
    await outcome.password('PermanentPassword1!').set().resolve();
  } else if (outcome.status === 'mfa-required') {
    await outcome.code('123456').confirm().resolve();
  } else if (outcome.status === 'mfa-setup-required') {
    // Render outcome.uri as a QR code for an authenticator app, then verify
    await outcome.code('123456').verify().resolve();
  }
}

// Password recovery
await ada.forgotPassword().resolve();
await ada.code('193847').password('BrandNewPassword1!').resetPassword().resolve();

// Signed-in session (tokens persist in localStorage and refresh automatically)
const session = auth.session();
const currentUser = await session.resolve(); // Result<Option<WaldeUser>, WaldeError>
const unsubscribe = session.onChange((user) => {
  // Fires on sign-in, sign-out, token refresh, and cross-tab session updates
});
await session.password({ current: 'OldPassword1!', next: 'NewPassword1!' }).change().resolve();
const setup = (await session.mfa().setup().resolve()).unwrap(); // { secret, uri }
await session.mfa().code('123456').enable().resolve();
await session.mfa().disable().resolve();
await session.signOut().resolve(); // Ends this browser's session only, and clears it without a connection too
```

Every terminal chain resolves to `Result<T, WaldeError>`. Authentication failures arrive as `WaldeAuthFlowError` carrying a `reason` literal (`invalid-credentials`, `user-not-confirmed`, `password-reset-required`, `code-mismatch`, `code-expired`, `user-exists`, `invalid-password`, `sign-up-disabled`, `challenge-expired`, `session-expired`, `not-signed-in`, `mfa-not-enabled`, `too-many-requests`, `code-delivery-failed`, `invalid-parameter`, and for Google sign-in `oauth-state-mismatch`, `oauth-denied`, `oauth-exchange-failed`) and a safe English `message` ready to display.

### Without a connection

A request that gets no answer resolves to a `WaldeNetworkError`, exported by `@walde.ai/sdk` and `@walde.ai/sdk/browser`. Its `cause` is the error of `fetch`, and `details.statusCode` is set only when a server did answer, with a failing status. Tell it apart from "signed out": `session.resolve()` answers `Ok` with an empty option when nobody is signed in, and `Err` when the SDK could not find out, so do not send the user to the sign-in page on a `WaldeNetworkError`.

`session.signOut()` removes the session from the device and fires `onChange` before it makes any request. Treat a `WaldeNetworkError` from it as signed out on this device: only the revocation at the identity provider did not happen. A default-pool session that SDK 0.9.1 or earlier stored is the exception: `walde.auth()` can find it only with a connection, so an offline sign-out leaves it in place until the app has read the session online once with a newer SDK. `walde.auth('<pool>')` finds it at any time.

### Google sign-in

A pool that declares a Google identity provider (see [backend.md](backend.md#user-pools)) also signs users in with Google. Google sign-in is a full-page redirect: `signIn` leaves the page, and the browser comes back to the pool's `oauthCallbackPath` (`/auth/callback` by default), a route of your own application that calls `completeSignIn`.

```typescript
const google = walde.auth('members').google();

// On the sign-in page: true when the pool offers Google
const availability = await google.available().resolve();
const offersGoogle = availability.isOk() && availability.unwrap();

// The button: navigates to Google, resolving only to an error when it cannot
const started = await google.signIn({ redirect: '/account' }).resolve();
if (started.isErr()) {
  console.error(started.error.message); // pool missing or without Google, not a browser, bad redirect
}

// On the /auth/callback route
const completed = await google.completeSignIn().resolve();
if (completed.isOk()) {
  const { user, redirect } = completed.unwrap(); // redirect is '/account', or '/' when none was given
  router.replace(redirect);
} else {
  // WaldeAuthFlowError: oauth-denied (cancelled or refused), oauth-state-mismatch, oauth-exchange-failed
}
```

`redirect` must be a path on this site, such as `/account`; anything else is refused before navigating. After `completeSignIn` the session is an ordinary one: it refreshes, signs out, and authenticates Cloud API calls exactly as a password session does.

A Google account joins the user of the same email: one email is one user, whether it first signed in with Google or with a password. Signing up with a password for an email that already exists, including one created by Google sign-in, fails with `user-exists`; such a user adds a password through the password reset (`forgotPassword()`, then `code(...).password(...).resetPassword()`).

Under `walde dev` no request reaches Google: `signIn` opens a local page that states it simulates Google and asks for the email and name Google would report, and whether Google verified the email. It links the account in the local pool as the deployed pool would, then returns to the callback route.

Under `walde dev`, the local server speaks the same SRP protocol at `/_walde/auth/<pool>` and prints verification codes and password reset codes to the `[api]` stream (`Local auth (<pool>): verification code for <email> is <code>` and `Local auth (<pool>): password reset code for <email> is <code>`) instead of sending email.

When calling Cloud APIs through `walde.cloud().api().<name>(...)`, the SDK reads the `apis` member of `/_walde/manifests/user-pools.json`, refreshes an active session token within five minutes of expiry, and sends `Authorization: Bearer <token>` automatically on the `GET` (no input) or `POST` (with input) request the call already uses. Public endpoints receive no token, multi-pool endpoints pick the first accepted pool with an active session in declaration order, and UI code writes no token-handling or header boilerplate.

The SDK does not send a call when it cannot tell which token the call needs: the manifest does not answer, or the session of an accepted pool needs a refresh that fails. The call resolves to an error instead of reaching the API anonymously. While the manifest does not answer, this includes calls to public endpoints. `resolveDetailed()` tells these failures apart: `cause` holds the `WaldeError` behind a call that was not sent or got no answer, and `statusCode` the status of an answer.

```typescript
import { WaldeNetworkError } from '@walde.ai/sdk/browser';

const result = await walde.cloud().api().getProfile().resolveDetailed();
if (result.isErr() && result.unwrapErr().cause instanceof WaldeNetworkError) {
  // No connection: keep the user signed in and offer to retry
}
```

### Authentication outside a browser

In Node (a CLI, a script, a test), `MakeWalde({ url })` keeps the session in memory: a sign-in through `walde.auth()` authenticates every later `walde.cloud().api()` call of the same instance, and the session ends with the process. To keep it across processes, pass an `authStorage`: any object with synchronous `getItem`, `setItem`, and `removeItem`, such as a JSON file only the user can read. The SDK stores one item per pool under `walde.auth.<pool>`, reads it back in the next process, and clears it on sign-out. While the default pool has a session, one more item under `walde.default-user-pool` holds that pool's name, which is no secret.

```typescript
import { MakeWalde, type WaldeAuthStorage } from '@walde.ai/sdk';

const authStorage: WaldeAuthStorage = new FileAuthStorage('~/.my-cli/session.json'); // your own class
const walde = MakeWalde({ url: 'https://<your-site-origin>', authStorage });

await walde.auth().user({ email: 'ada@example.com' }).password(password).signIn().resolve();
const profile = await walde.cloud().api().getProfile().resolve(); // sends Authorization: Bearer <token>
```

The stored values are tokens: write the file with permissions only the user can read. In the browser, leave `authStorage` out: sessions stay in `localStorage` and follow other tabs.

## Authentication in Vue components

`useAuth()` gives a component the default pool's session as reactive state, next to the same `auth` chain shown above; `useAuth('staff')` does the same for a named pool, and a name the project does not declare does not compile. It works with or without the plugin: without one it uses a single shared `MakeWalde()` for the page.

```vue
<script setup lang="ts">
import { useAuth } from '@walde.ai/vue';

const { user, isAuthenticated, isLoading, error, inGroup, auth, redirectBack } = useAuth();

async function signIn(email: string, password: string) {
  const result = await auth.user({ email }).password(password).signIn().resolve();
  if (result.isOk() && result.unwrap().status === 'signed-in') {
    await redirectBack();
  }
}
</script>

<template>
  <p v-if="isLoading">Loading...</p>
  <p v-else-if="isAuthenticated">Signed in as {{ user?.email }}</p>
  <AdminPanel v-if="inGroup('admin')" />
</template>
```

The seven members: `user` (the `WaldeUser` or `null`; `user.id` is the stable key to store, `user.email` the sign-in email), `isAuthenticated`, `isLoading` (true only until the first session check finishes), `error` (the error of the last session check, or `null`), `inGroup(name)` (accepts only the pool's group names), `auth` (sign-in, sign-up, session and sign-out; using it updates `user` everywhere), and `redirectBack()`. Every component reading the same pool shares one state.

For a complete sign-in page, `useAuthPreset()` (or `useAuthPreset('members')`) returns the same `user`, `isAuthenticated`, `isLoading`, and `error`, plus `hasGoogle` and one action per flow. It renders nothing: the page owns the markup.

```vue
<script setup lang="ts">
import { useAuthPreset } from '@walde.ai/vue';

const { isLoading, error, hasGoogle, signInWithPassword, signInWithGoogle, signUp, confirmSignUp,
  requestPasswordReset, resetPassword, signOut } = useAuthPreset('members');

async function submit(email: string, password: string) {
  const outcome = await signInWithPassword(email, password); // the SDK's sign-in outcome, or null
  if (outcome?.status === 'mfa-required') {
    // continue with outcome.code(totp).confirm()
  }
}
</script>

<template>
  <button v-if="hasGoogle" :disabled="isLoading" @click="signInWithGoogle()">Continue with Google</button>
  <p v-if="error">{{ error.message }}</p>
</template>
```

The callback route's component completes the sign-in on mount and navigates to the redirect `signInWithGoogle` stored:

```typescript
import { onMounted } from 'vue';
import { useAuthPreset } from '@walde.ai/vue';

const { error, completeGoogleSignIn } = useAuthPreset('members');
onMounted(async () => {
  await completeGoogleSignIn(); // false, with error set, when the sign-in failed
});
```

Every action clears `error` when it starts, sets `isLoading` while it runs, and on failure sets `error` and resolves to `false` (`null` for `signInWithPassword`). `signUp(email, password, { name })`, `confirmSignUp(email, code)`, `requestPasswordReset(email)`, and `resetPassword(email, code, newPassword)` resolve to `true` on success. `signInWithGoogle()` without an argument returns to the `redirect` query the route guard set, and `hasGoogle` is `false` for a pool without Google. The composable needs a pool, not the backend auth preset.

Protect client routes with `meta.auth` and one global guard. A route without `meta.auth` is public, and a child route inherits its parent's rule:

```typescript
import { authGuard } from '@walde.ai/vue';

const routes = [
  { path: '/login', component: SignIn },
  { path: '/forbidden', component: Forbidden },
  { path: '/orders', component: Orders, meta: { auth: true } },
  { path: '/admin', component: Admin, meta: { auth: { groups: ['admin'] } } },
  { path: '/staff', component: Staff, meta: { auth: { pool: 'staff' } } },
  { path: '/support', component: Support, meta: { auth: { pool: 'staff', groups: ['support'] } } },
];
router.beforeEach(authGuard({ signIn: '/login', forbidden: '/forbidden' }));
```

`true` admits any signed-in user of the default pool, `groups` admits members of any listed group, and `pool` switches to a named pool; group names are checked against that pool at compile time. A signed-out visitor goes to `/login?redirect=<original path>`, a signed-in user outside the groups goes to `/forbidden`, and on the sign-in page `redirectBack()` returns to the original path, replacing the history entry, or to `/` when the `redirect` value is missing or not a path on this site.

Without a connection, a session check says nothing about who is signed in, so it signs nobody out. `useAuth()` keeps the `user` it knows and sets `error`, and the guard decides with that user, groups included. After a sign-out `user` is `null`, offline too. On a first page load offline no user is known yet: the guard lets the navigation through, to a route with `groups` as well, and the page renders with `user` `null` and `error` set. Give every guarded page an offline state, and never assume there that `user` is set:

```vue
<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { WaldeNetworkError } from '@walde.ai/sdk/browser';
import { useAuth } from '@walde.ai/vue';

const { user, error } = useAuth();
const isOffline = computed(() => user.value === null && error.value instanceof WaldeNetworkError);

const route = useRoute();
const router = useRouter();
// The guard checks the session again on every guarded navigation; `force` repeats the current one.
const retry = () => router.replace({ path: route.path, query: route.query, force: true });
</script>

<template>
  <p v-if="isOffline">You are offline. <button @click="retry">Try again</button></p>
  <Orders v-else-if="user" :user-id="user.id" />
</template>
```

`error` clears at the next check that gets an answer, which a guarded navigation runs. An app without guarded routes that starts offline has to reload the page. Every other failed check, such as a server error, clears `user` and sends the visitor to the sign-in page. The `instanceof` above needs one copy of `@walde.ai/sdk` in the bundle: when the app installs two, add `resolve: { dedupe: ['@walde.ai/sdk'] }` to the Vite configuration.

Route guards only shape the interface: anyone can read the bundle and call the API directly. The Cloud API's `auth` member is what protects the data, so declare the same rule there.

## File uploads and public files

A visitor's file goes straight from the browser to the site's file storage. The page asks a Cloud API for an upload target, which the handler mints for one path and one content type (see `backend.md`, "Upload targets"), and uploads the `File` of an `<input type="file">` with it. A file of a public store is then shown at its address, computed without a request:

```typescript
const requested = await walde.cloud().api().avatarUpload({ contentType: file.type }).resolve();
if (requested.isErr()) throw new Error(requested.error);
const uploaded = await walde.files().upload(requested.value.target, file).resolve();
if (uploaded.isErr()) throw uploaded.error;          // WaldeFilesError: upload-refused or target-expired
const src = walde.files('avatars').url(`users/${userId}.png`);
```

`upload-refused` means the file is of another type or larger than the store accepts, and `target-expired` that the ten minutes passed: ask for a new target. The upload reports no progress. The page names a store by its file name and never imports its class: `walde files create`, `walde dev`, and the push regenerate the registry in `dev/ui/types/walde-cloud-api/index.d.ts` that types the names, so a name the project does not declare is a compile error. `url` exists only on a public store; a private file reaches the page through a download target a handler returns, opened with `window.open(target.url)`. Never build a `/_walde/files/` address by hand. A replaced public file shows within five minutes, so write a new path when a change must show at once.

## Live updates

A page listens to a feed the project declares (see `backend.md`, "Feeds") and changes without a reload. In a Vue component use `useFeed`, which starts to listen with the component and stops with it:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { useFeed, useWalde } from '@walde.ai/vue';

const props = defineProps<{ orderId: string }>();
const walde = useWalde();
const status = ref('');

async function loadOrder() {
  const result = await walde.cloud().api().getOrder({ orderId: props.orderId }).resolve();
  if (result.isOk()) status.value = result.value.status;
}

const { state, error } = useFeed('order-status', {
  params: () => ({ orderId: props.orderId }),
  onSync: () => loadOrder(),
  onMessage: (message) => { status.value = message.status; },
});
</script>

<template>
  <p>{{ status }}</p>
  <p v-if="error">Live updates are off. Reload the page to see changes.</p>
  <p v-else-if="state === 'reconnecting'">Reconnecting...</p>
</template>
```

- Load the page's data in `onSync` and nowhere else. It is called when messages start to arrive (`reason` is `first`) and again after every interruption in which some may have been missed (`gap`), so the page is never left with old data.
- `params` is a value, a ref, or a getter, required for a feed that declares parameters. When it changes, the composable moves to the other stream. While it is `null` nothing is subscribed, for a page that waits for a sign-in.
- `latest` is the last message, or `null` before the first. `state` is `connecting`, `connected`, `reconnecting`, or `disconnected`.
- A message arrives once, but two messages can arrive out of order. When the order matters, put a version or a time in the message and ignore an older one.
- For sensitive data the message says only that something changed: call `loadOrder()` in `onMessage` too.

Without Vue, the same subscription is a chain. `subscribe` starts to listen and answers an object with `unsubscribe()`:

```typescript
const subscription = walde
  .feed('order-status', { orderId: 'o-42' })
  .onSync(({ reason }) => loadOrder(reason))
  .onState((state) => showState(state))
  .onError((error) => showEnded(error.reason))
  .subscribe((message, info) => showStatus(message.status, info.publishedAt));

subscription.unsubscribe();
```

A feed without parameters takes the name alone: `walde.feed('announcements')`, `useFeed('announcements')`. The page names a feed by its file name and never imports its class: `walde feed create`, `walde dev`, and the push regenerate the registry that types the names, the parameters, and the messages, so a name the project does not declare is a compile error.

The SDK reconnects by itself, with growing waits and at once when the browser is online again, and follows a sign-in, a sign-out, and a refreshed session, so write no retry of your own. A subscription ends by itself only with a `WaldeFeedError`, whose `reason` is:

| Reason | Meaning |
|---|---|
| `unknown-feed` | The deployed site has no feed of this name |
| `unauthenticated` | The feed needs a signed-in user and there is none. Give `useFeed` `null` parameters until the user signed in |
| `refused` | The feed's rule or its `authorize` does not admit this user with these parameters |
| `too-many-subscriptions` | The page already listens to 100 streams |

All feeds of a page share one connection, as long as the page uses one `MakeWalde()` instance: the plugin's, or one you export from a module. A page listens and cannot publish. To send something, call a Cloud API that publishes. When your site sends its own Content Security Policy header, add the host of `realtimeUrl` in `/_walde/manifests/feeds.json` to `connect-src`.

Under `walde dev` the page listens to the local server, so a message published by a local handler or by `walde feed publish` changes the open page. The Vite proxy must cover `/_walde`, as the scaffolded one does.

## Two platform behaviours to know

First, the site is a single-page application behind a CDN fallback: any request to an unknown path returns the HTML of `index.html`, never JSON. Route unknown paths to a 404 page in your router instead of expecting the server to answer them.

Second, assets live under the `_walde/assets` path prefix of the site origin. Reference uploaded assets with that prefix (`/_walde/assets/images/logo.png`), and remember that custom-format `image` and `file` field values arrive as strings beginning with `assets/`, which you resolve against the same prefix.

A PDF asset also has preview images, served at `/_walde/assets/<key>.preview-<size>.jpg` in the sizes `240x240`, `720x720`, and `1200x1200`. Ask the SDK for one instead of building that address by hand: `walde.asset({ key: 'docs/catalogue.pdf' }).preview({ box: '720x720' }).resolve()` returns `{ box, url }` and makes no request, `walde.asset(part).previews()` does the same for every size when `part` is the `file` or `image` part of a post, and `walde.assets()` tells you from the asset manifest whether a preview is `pending`, `ready`, or `unavailable`. On an SDK version that predates the chain, append `.preview-720x720.jpg` to the asset's path: the address is the same on every version.
