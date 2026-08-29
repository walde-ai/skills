# Content

The content model end to end: where content lives, formats, publishing, and consumption.

## Where content is managed

The preferred way to create and manage content is the hub at hub.walde.ai: editors write posts, fill custom-format fields, upload images, and publish from the browser, and nothing about content needs to live in the project repository. The workspace also supports local authoring as a possibility for automation: markdown files with YAML frontmatter under the configured content path (`content/content` by default), pushed with the CLI. Treat that path as a scripting surface for pipelines, not as the home of your content.

Assets follow the same split. An asset is an image that belongs to an article or another piece of content; assets are uploaded through the hub (or, for automation, with `walde asset push`) and are served from the `_walde/assets` path prefix of the site origin. Static files and images that are part of the UI itself are not assets: they belong inside `dev/ui` (for example in `dev/ui/src/assets`), travel with the frontend bundle, and are referenced through normal build-time imports.

## Custom post formats

A custom post format is a named, ordered sequence of typed fields owned by the project. Define it through the hub or the `walde format` command group. The seven field types are `string`, `text`, `markdown`, `date`, `number`, `image`, and `file`. Field names are camelCase and unique; a format carries between 1 and 20 fields; every field has a default value (the number `0` for `number`, the empty string for every other type, unless you set another). A `date` value is the empty string or an ISO-8601 calendar date (`YYYY-MM-DD`). An `image` or `file` value is the empty string or a string beginning with `assets/` that names an uploaded asset.

Editing a format replaces its name and full field set in one operation. Existing published posts are untouched; the next publish of a post validates against the new definition. Deleting a format is refused while any post still references it.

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

Omit `contentId` to create a new post; pass the id of an existing post to publish a new version of it. Use `formatId: 'native:post:v01'` for native posts (where `fields` carries the markdown under `body`) or a custom format id otherwise. For a custom format, each `fields` entry becomes one part typed by its field; a field you omit from the map is backfilled from the format's default value before validation. The server also enforces that `siteId` is one of the format's project's stage sites, and that an update repeats the same `formatId` the post was created with.

## Consumption

Published content arrives in the frontend as `FrontendContent`:

```typescript
interface FrontendContent {
  id: string;
  key: string;
  name: string;
  locale: string;
  parts: ContentPart[];
}
```

Every part is a typed object. Native posts carry a `markdown` part for the body and a `keyValue` part for metadata. The part types are:

- `markdown` — a `content` string of markdown to render
- `string` — a single-line `content` string
- `keyValue` — a `content` map of string to string
- `text`, `date`, `number`, `image`, `file` — the custom-format field values, each carrying its `content` value typed by its field type

Custom-format field values arrive as parts in the format's field order: a `number` field yields a part whose `content` is a finite number, a `date` field an ISO-8601 string, and `image` and `file` fields strings beginning with `assets/` (resolve them against the site origin's `_walde/assets` prefix, dropping the leading `assets/`).

Render by switching on the part type:

```vue
<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ content: FrontendContent }>();
const body = computed(() => props.content.parts.find((part) => part.type === 'markdown'));
</script>

<template>
  <article v-for="(part, index) in content.parts" :key="index">
    <div v-if="part.type === 'markdown'" v-html="renderMarkdown(part.content)" />
    <p v-else-if="part.type === 'string'">{{ part.content }}</p>
    <img v-else-if="part.type === 'image' && part.content" :src="assetUrl(part.content)" />
  </article>
</template>
```

Fetch content through the fluent API (`key`, `id`, `name`, `list`) and handle the `Result` on every call, as the frontend file of this skill describes.
