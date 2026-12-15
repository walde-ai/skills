# Content

The content model end to end: where content lives, formats, publishing, and consumption.

## Where content is managed

The preferred way to create and manage content is the hub at hub.walde.ai: editors write posts, fill custom-format fields, upload images, and publish from the browser, and nothing about content needs to live in the project repository. The workspace also supports local authoring as a possibility for automation: markdown files with YAML frontmatter under the configured content path (`content/content` by default), pushed with the CLI. Treat that path as a scripting surface for pipelines, not as the home of your content. The content model is natively multi-language: every post carries a locale, a site publishes content in as many locales as it needs, and the frontend reads any locale through the same API.

Assets follow the same split. An asset is an image that belongs to an article or another piece of content; assets are uploaded through the hub (or, for automation, with `walde asset push`) and are served from the `_walde/assets` path prefix of the site origin. Static files and images that are part of the UI itself are not assets: they belong inside `dev/ui` (for example in `dev/ui/src/assets`), travel with the frontend bundle, and are referenced through normal build-time imports.

Every PDF asset also comes with preview images, and no extra field is needed to show one. The platform renders page 1 of the PDF into three JPEGs when the file arrives and keeps them in step when the file is replaced, renamed, or deleted. For an asset served at `/_walde/assets/<key>`, the preview of size `240x240`, `720x720`, or `1200x1200` is served at `/_walde/assets/<key>.preview-<size>.jpg`, so a catalogue card shows its cover from the same `file` field that offers the download. The SDK gives you the address through a chain on the asset: `walde.asset({ key: 'cataloghi/listino.pdf' }).preview({ box: '720x720' }).resolve()` returns `{ box, url }`, and `.previews()` returns every size from the smallest up. Both build the address from the site origin the SDK already knows and make no request. An empty field or a file that is not a PDF has no preview: `previews()` returns an empty list and `preview()` returns an error. When a page must know whether a preview is ready or how large it is, `walde.assets()` returns the asset manifest, whose entries carry a `preview` state: `none`, `pending`, `ready` (with the pixel size of each rendition), or `unavailable` (with a reason such as `encrypted` or `not-a-pdf`).

## Custom post formats

A custom post format is a named, ordered sequence of typed fields owned by the project. Define it through the hub or the `walde format` command group. The ten field types are `string`, `text`, `markdown`, `date`, `number`, `image`, `file`, `select`, `reference`, and `referenceList`. Field names are camelCase and unique; a format carries between 1 and 20 fields; every field has a default value (the number `0` for `number`, the empty array for `referenceList`, the empty string for every other type, unless you set another). A `date` value is the empty string or an ISO-8601 calendar date (`YYYY-MM-DD`). An `image` or `file` value is the empty string or a string beginning with `assets/` that names an uploaded asset.

A `select` field is a closed vocabulary: you list 1 to 50 options (unique, each at most 60 characters) and the value is the empty string or exactly one of them — the hub shows a dropdown. A `reference` field holds one content id and a `referenceList` field many, each naming the target format; the target is a format of the same project (the format itself included, for a series) or `native:post:v01`. Use them to relate posts instead of storing slugs in a `string` field: the server validates every referenced id at publish time (it must exist, be on the same site, be published, and have the target format), the hub offers a picker of the site's posts of that format, and deleting a post another published post references is refused (the message names the referencing posts; clear the references or delete those posts first). A reference field's default is always none — a default pointing at a post would name a different post on every stage site.

Editing a format replaces its name and full field set in one operation. Existing published posts are untouched; the next publish of a post validates against the new definition. Deleting a format is refused while any post still references it, or while another format's reference field targets it.

## Publishing

Through the hub, publishing is the editor's Save button: posts of the native format and of custom formats are created and published in the browser.

The programmatic path is the SDK's unified publish contract, which covers both native and custom formats. Call `publishContent` with the site, the naming fields, the format ID, and a map of field values:

```typescript
const published = await admin.contentRepo.publishContent({
  siteId: 'site-id-123',
  name: 'My Post',
  key: 'blog/my-post',
  locale: 'en-us',
  formatId: 'native:post:v01',
  fields: { body: '# Hello\n\nWorld.' },
});
```

Omit `contentId` to create a new post; pass the id of an existing post to publish a new version of it. Use `formatId: 'native:post:v01'` for native posts (where `fields` carries the markdown under `body`) or a custom format id otherwise. For a custom format, each `fields` entry becomes one part typed by its field — a `select` option or a `reference` content id as a string, a `referenceList` as an array of ids; a field you omit from the map is backfilled from the format's default value before validation. The server also enforces that `siteId` is one of the format's project's stage sites, that an update repeats the same `formatId` the post was created with, and every reference and select rule; a rejection arrives as the error's message, naming the field.

To publish a custom-format post by key instead of by id — a repeated key supersedes the previous version, as `setContent` does for native posts — use `setCustomContent`:

```typescript
await admin.site({ id: siteId }).setCustomContent({
  formatId: catalogo.id, key: 'catalogo/vb-electric/listino-1-2026', name: 'Listino 1/2026', locale: 'it-it',
  fields: { brand: '1fwsl7uqtdo8wukfvwfyh', tags: [], title: 'Listino 1/2026' },
}).resolve();
```

From the CLI, `walde content push-custom <file> --locale <code>` publishes the same document from a JSON file with four members (`formatId`, `key`, `name`, `fields` typed per field as above); `--site-id` and `--target` resolve the site as the sibling commands do, and a server rejection is printed verbatim.

## Consumption

A read of one post resolves to a `FrontendContent`: its `name`, its `key`, its `format` (`{ id, name }`, the id being `native:post:v01` or a custom format id), and its `parts`, an object keyed by field name. Every part carries `format`, the field type token, and `data`, the value:

| Post | Part key | `format` | `data` |
|---|---|---|---|
| Native post | `body` | `markdown` | the markdown string to render |
| Native post | `metadata` | `keyvalue` | a map of string to string |
| Custom format | the field's camelCase `name` | the field type | the value, typed as below |

A custom-format value follows its field type: a string for `string`, `text`, `markdown`, and `select` (the chosen option), an ISO-8601 string or the empty string for `date`, a finite number for `number`, a string beginning with `assets/` or the empty string for `image` and `file` (resolve it against the site origin's `_walde/assets` prefix, dropping the leading `assets/`), a content id or the empty string for `reference`, and an array of content ids for `referenceList`. A PDF named by an `image` or `file` part also has preview images: pass the part itself with `walde.asset(part).previews()` and the SDK returns every preview's URL without a request, as "Where content is managed" describes.

A reference needs no format definition to read: its data is the post's id, so resolve it with one fetch by id, and compute "children of" a post from the manifest, whose entries carry each post's `formatId` and `references`:

```typescript
const catalogue = (await walde.contents().key('catalogo/vb-electric/listino-1-2026').locale('it-it').resolve()).unwrap();
const brandId = catalogue.parts.brand.data; // a content id
const brandPage = (await walde.contents().id(brandId).locale('it-it').resolve()).unwrap();
const manifest = (await walde.manifest().resolve()).unwrap();
const brandCatalogues = manifest.contents.filter((entry) => entry.references.brand?.includes(brandId));
const brandName = manifest.contents.find((entry) => entry.id === brandId)?.name;
```

Render a native post from its `body` part, and a custom-format post field by field:

```vue
<script setup lang="ts">
import { computed } from 'vue';
import type { FrontendContent } from '@walde.ai/sdk';

const props = defineProps<{ content: FrontendContent }>();
const body = computed(() => props.content.parts.body?.data as string | undefined);
const cover = computed(() => props.content.parts.coverImage?.data as string | undefined);
</script>

<template>
  <article>
    <h1>{{ content.name }}</h1>
    <img v-if="cover" :src="assetUrl(cover)" />
    <div v-if="body" v-html="renderMarkdown(body)" />
  </article>
</template>
```

Fetch content through the fluent API (`key`, `id`, `name`, `list`) and handle the `Result` on every call, as the frontend file of this skill describes.
