# walde CLI reference

Command reference for builder workflows. The binary is `walde`, with the short alias `we`: `we push` and `walde push` are the same command. Exit code 0 means success; 1 means a validation, authentication, or command error; any other non-zero code is a system failure. All commands accept the global `--stage <stage>` option (`alpha`, `beta`, `gamma`, `prod`, default `prod`) to select the environment.

## Authentication and credentials

`walde login` authenticates interactively with email and password and stores tokens in `~/.walde/credentials.json` (stage-qualified as `~/.walde/credentials.<stage>.json` when `--stage` is set; an existing legacy `~/.writer/` directory is migrated automatically on first run). `walde credentials get` prints the stored access, refresh, and ID tokens. `walde credentials refresh` exchanges the refresh token for fresh tokens when the access token has expired. A credentials file written by the Walde platform inside an agent container (marked `"kind": "run"`) holds the self-refreshing run token in all three slots: commands auto-refresh it through the platform's `POST /v1/runs/token/refresh` route when it nears expiry, so `walde` invocations keep working through the container's whole lifetime — never run `walde login` against such a file.

## Project management

`walde project create [--name <name>] [--site-id <siteId>] [--create-site <name>] [--region <region>]` creates a project and prints its ID. `--site-id` reuses an existing site for the `prod` stage; `--create-site` provisions a new one, in the region given with `--region`.

`walde project list` prints every project the authenticated account can access, with IDs, names, states, and stages.

`walde project delete <project-id> [--confirm]` deletes a project and its resources. Without `--confirm` the command asks for confirmation first.

## Workspace management

`walde init [<project-id>] [--path <path>]` initialises a workspace as described in the getting-started file of this skill. With a project ID it seeds a minimal `walde.json` and scaffolds the workspace; without one it expects an existing `walde.json` that already carries a `projectId`.

`walde dev [--path <path>]` starts the local cloud API server on port 3001 and the Vite dev server, streaming both outputs. `--path` selects the workspace root; by default the command walks up from the current directory to the nearest workspace root.

## Site management

`walde site list` prints site IDs, domains, and status.

`walde site create [domain] --region <region> [--wait <timeout-seconds>]` creates a site, optionally with a custom domain, and prints the DNS records needed for certificate validation and the CDN. Without `--wait` the command returns as soon as the request is accepted; with it, the command polls until provisioning completes or the timeout passes.

`walde site update <id> [domain]` changes a site's domain.

`walde site associate-certificates [--name <name>] [--id <id>]` associates the custom-domain certificates with the site's CDN distribution. A domain whose certificate is still pending DNS validation is reported with `certificate-not-ready`; re-run the command after validation completes.

`walde site delete [--name <name>] [--id <id>] [--confirm] [--wait <timeout-seconds>]` deletes a site and its resources, with an interactive selection prompt when neither `--name` nor `--id` is given.

## Deployment

`walde push [--target <stageName>] [--site-id <siteId>] [--no-cache-invalidation]` runs the full build-and-deploy cycle described in the getting-started file of this skill.

`walde ui push [--path <directory>] [--site-id <siteId>] [--target <stageName>] [--no-cache-invalidation]` uploads the built UI files from a directory, defaulting to the one configured in `walde.json`.

`walde cloud api push [--site-id <siteId>] [--path <directory>]` installs the cloud package dependencies, compiles the handler directory (default `dev/cloud/src/apis`), uploads the bundles, and triggers the Cloud API deployment.

`walde api create --name <Name> [--target-path <path>]` scaffolds a new Cloud API endpoint: a contracts file and a handler file under `dev/cloud/src`, plus an entry in the registry file `dev/ui/src/walde-cloud-registry.ts`. `--name` takes the PascalCase class name (`MyApi`); the kebab file name and the camelCase registry key derive from it. See the backend file of this skill for what the scaffold contains.

`walde cache invalidate [--site-id <siteId>] [--target <stageName>]` invalidates the CDN cache for a site without deploying anything.

## Content and assets

Content and assets are managed in the hub by preference: editors write posts, upload article images, and publish from the browser, so nothing about content needs to live in the project repository. The commands below are the automation path, for pipelines and scripted flows. An asset is an image that belongs to a piece of content; static files and images that are part of the UI are not assets and belong inside `dev/ui`, carried by the frontend bundle.

`walde content list` lists published content for the workspace's site.

`walde content push <file> [--site-id <siteId>] [--target <stageName>] [--no-cache-invalidation]` pushes one markdown post. `walde content push --all [folder]` pushes every post from a folder, defaulting to the workspace content path. Both publish native-format posts; a custom-format post is published from a typed JSON document with `walde content push-custom <file> --locale <code>` (the members `formatId`, `key`, `name`, and `fields`). The CDN cache is invalidated after each successful push unless disabled.

`walde asset push <file> [--key <key>] [--site-id <siteId>] [--target <stageName>] [--no-cache-invalidation]` uploads one asset under the `assets/` prefix, and `walde asset push --all [--path <directory>]` uploads every file from the assets folder. Uploaded assets are served from the `_walde/assets` path prefix of the site origin.

## Custom format management

Custom post formats are named, ordered sequences of typed fields owned by a project. Every subcommand resolves the target project from `--project`, then the `projectId` in the current directory's `walde.json`, and fails when neither is available. The format group does not create posts; posts of a custom format are created through the hub or the SDK.

`walde format list [--project <projectId>]` prints the format IDs, names, field counts, and last-updated timestamps.

`walde format create [--project <projectId>] [--name <name>] [--field <spec>]...` creates a format. When `--name` and at least one `--field` are supplied the command runs without prompts; otherwise it prompts for whatever is missing. Each `--field` spec is a string `name:type:default`; the default segment is optional (two segments `name:type` omit it, and the type's empty default applies: `0` for `number`, `[]` for `referenceList`, the empty string for every other type). A reference field names its target in the type segment (`Brand:reference=<formatId>`), and a select field its options separated by `|` (`Region:select=Lazio|Umbria:Lazio`). Defaults and options that contain a colon, and field descriptions, can only be entered through the interactive flow.

`walde format edit <formatId> [--project <projectId>] [--name <name>] [--field <spec>]...` replaces a format's name and full field set in one operation. Fields you do not re-enter are dropped. Existing published posts are untouched; the next edit of a post validates against the new definition.

`walde format delete <formatId> [--project <projectId>] [--confirm]` deletes a format. Deletion is protected: while any post still uses the format, the backend refuses and the command prints the number of referencing posts and up to ten of their content IDs.

Validation rules the CLI enforces before contacting the backend: a non-empty format name of at most 60 characters that is not `Post`, camelCase field names, known type tokens, per-type default rules, unique field names, and a field count between 1 and 20.

## Frontend read commands

`walde frontend content <id>` fetches rendered content by ID as JSON from the public content endpoint. `walde frontend manifest list` prints the public content manifest with IDs and metadata. Both are useful to verify what a deployed site actually serves.

## Raw API access

`walde curl [options] <endpoint>` performs an authenticated HTTP request against the Walde API with the stored credentials: `-X, --method <method>` selects the HTTP method (default `GET`), `-d, --data <data>` sends a JSON body, and `-H, --header <header>` adds a header, repeatable. Example: `walde curl /v1/sites`.
