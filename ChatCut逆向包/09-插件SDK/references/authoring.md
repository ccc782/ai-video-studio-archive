# Local plugin files

The direct JavaScript path has two files in an ordinary directory.

`plugin.json` contains the manifest. Its ID identifies installed revisions and
must match `^[a-z][a-z0-9._-]{2,79}$`. Choose an ID for the user's plugin. The
template declares `project-edit/v1` and requests UI pages and commands. Data
mutations additionally require `project.write` and the corresponding public API.
The running host's capability inventory is authoritative.

`index.js` is a CommonJS entry exporting synchronous `activate(context)`. The
host reads it as the plugin source, supplies public context and host modules,
and mounts it in each open project. Shared modules such as React can be loaded
with `require("react")` and `require("react-dom/client")` when advertised by the
host. Simple DOM or Canvas pages need no dependencies or build command.

Activation registers pages, views, commands and cleanup. User interactions can
then invoke data APIs. Project writes during activation reject. A panel's
`mount(element)` may return a synchronous cleanup function, such as removing
listeners and unmounting its React root. `context.onDispose` may await cleanup.

## Edits and installation

The installation manager stores an immutable copy of these two files' validated
contents. Reinstall the source directory after editing. The host replaces the
instance through its existing cleanup and activation sequence. Source edits
become live after this explicit install operation. Saved shortcuts survive
disabling and re-enabling the same command ID. Existing project edits remain
under the project's history after a plugin is removed.

Installation accepts a local directory or an existing `.chatcutplugin` file.
Clone a Git repository into the ordinary workspace before installing its local
directory. A runtime source file can use the advertised host modules. Relative
source imports and third-party dependencies require bundling first.

For TypeScript, JSX or multi-file builds, the repository's optional
`pnpm plugin:author check/build` command or a matching exported kit produces a
`.chatcutplugin`. The JavaScript directory workflow works independently of
those compiler tools. Node or filesystem APIs belong to the host and are
unavailable through the plugin module table.

The running host advertises its bundled matching kit under `authoring.kit` in
`read_plugin_authoring({})`. Copy that directory to a writable workspace and
run `npm install` inside the copy. Use its `author.mjs` check/build commands
against the plugin source directory. Keep the kit's declarations, resolutions
and compiler together. A missing or version-mismatched kit is reported explicitly.

## Current capabilities

Read `read_plugin_authoring` when available. Omit `material` for the running
build's inventory. Request `ui`, `commands`, `agents`, `tools`, `project`, `storage` or `templates`
for their native public contracts. Their names, fields and supported operations
are owned by that build. Unknown grants reject when installing a package.

The current host provides independent workspace panels, `editor.header.actions` and
`timeline.toolbar.actions`, project-window commands, project snapshots and
transactions, project-owned storage and native template instantiation. A panel
may contain a rich editor or infinite canvas inside its mount element.

`context.tools` exports project-scoped operations with JSON Schema inputs and
outputs. The host qualifies local IDs as `<pluginId>/<localId>`. Independent
agents can select these tools with `start({ tools: [qualifiedId], ... })`.
Supply `outputSchema` for an object-shaped final result, then read
`task.structuredResult` after completion. Each continuation requires a new result.
Tool execution must observe its cancellation signal and await all owned effects.
Read the exact `tools` and `agents` materials for lifecycle and size limits.

With `project.write`, `agents.importAsset(taskId, input)` publishes a task file
through native import. Provide an explicit project asset type and reuse the same
UUID `assetId` on retry. It returns the real project asset ID. Native code/media
source links remain live in the task directory. Use `native.call("edit_item", input)`
for native placement and structural edits. Read its exact plugin input descriptor before installation with
`read_plugin_authoring({ nativeTool: "edit_item" })`. Inside the plugin,
`native.list()` returns descriptors filtered by its granted capabilities. Placement participates in native Undo/Redo. Import retains native
asset-type-specific history behavior. Request `inputSchema:"agents.importAsset"`
for the expanded publication schema. Read the
`motionGraphicSource` material for the native HTML/Remotion source lifecycle.

The host's semantic CSS variables include `--background`, `--foreground`,
`--border`, `--muted` and `--muted-foreground`. Scope styles to the mount element.
Shared UI components are optional. Read `modules` before importing one.
For ordinary editing pages, request `page` and `composition` for the shared page
structure and its working composition. For Canvas or other painted UI, request
`theme` when advertised. The host's `@chatcut/ui/theme-snapshot` module resolves
the same semantic colors and UI font roles used by DOM controls, including scoped
CSS. Read once after mounting, subscribe with `observeThemeChanges`, cache the
snapshot for drawing, and release the subscription when the view unmounts.
The host handles theme, stylesheet, font, system-appearance and view-size updates.

Read `read_plugin_authoring({ material: "agentTasks" })` for the canonical task status and structured-result fields behind `PluginAgentTask`. The default inventory includes copyable request objects. Unknown request fields are rejected.
