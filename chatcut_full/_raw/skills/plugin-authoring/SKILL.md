---
name: plugin-authoring
description: Build ChatCut plugins, panels and shortcuts (插件开发/自定义界面/快捷键).
---

# Desktop plugin authoring

Use for extending ChatCut Desktop itself. A plugin lives in the user's ordinary
workspace or its own repository. The current plugin runtime is a dev-only,
trusted-code alpha. Check that the target Desktop exposes the capabilities the
request needs.

## Start from the request

For a question or design review, inspect and explain the relevant boundary.
When the user requests implementation, write the plugin in an independent
directory and install it through `manage_project_plugins`. User-owned source
files and the host's installed revision have separate lifetimes.

Read [the authoring reference](references/authoring.md). For a first plugin,
copy `templates/plugin.json` and `templates/index.js` into the workspace, then
adapt their names and contents. These JavaScript files can be installed directly.
Use ordinary file tools to author and revise them.

If `read_plugin_authoring` is available, use it for the running host's schemas,
grants, modules and UI slots. Read only the contract materials needed by the
request, such as `project`, `ui` or `commands`. Its `sourcePath` labels identify
the source of a contract. The returned text supplies the installed build's API.
For native operations, request `{"nativeTool":"inspect_asset"}` or another
advertised name to read the exact plugin input schema before writing the call.

For TypeScript/JSX, inspect `authoring.kit` in that inventory. When available,
copy its directory into a writable workspace, install its compiler dependencies
there, then run the returned check/build commands. The kit contains the matching
host module declarations and their native type dependencies. Ordinary JavaScript
directories can be installed directly.

## Install and revise

Call `manage_project_plugins` with
`{"action":"install","target":"/absolute/plugin-directory"}`. The same
operation after an edit publishes the new revision. Installation stores a
validated source snapshot and open project windows reconcile it through the
existing plugin lifecycle. An `application: saved` result describes persisted
installation state. Check the requested page or action in the project window
before claiming that it works. Report any runtime or visual verification gap.

When the management tool is unavailable, give the user the source directory and
the UI path, Workspace → Plugins [dev] → Install directory. The host's ordinary
installation review shows the plugin's requested grants.

Use `list` to discover installed IDs, `set_enabled` to toggle a plugin,
`rollback` for its previous installed revision, and `remove` to uninstall it.
These operations affect the current Desktop app profile's project windows.
Perform mutations requested by the user and keep unrelated plugins intact.

## Keep ownership clear

- Use `ui.registerPanel` for an independent workspace panel and `ui.registerView`
  for an advertised host slot. Each panel has its own docked frame and can be
  opened from the plugin manager or Workspace menu, moved, resized and closed.
  Use `ui.openPanel` to open it from the plugin's command or button. Put the
  plugin's working interface in its own panel. The Plugins view manages installed
  packages. A plugin controls the contents of its mount element. Use the host theme's
  semantic CSS variables and optional shared UI modules for ordinary controls.

  Open plugin panels currently live for the project-window session. Their dock
  positions are excluded from saved built-in workspace layouts, so reopening
  Desktop starts with those panels closed. Project data and plugin-owned storage
  retain their existing persistence contracts.

- Register commands with `commands.register`. The user can rebind them in the
  existing shortcut settings. A button can call `commands.execute` with its
  own local command ID.
- Request `agents.run` and feature-detect `context.agents` for independent AI
  workflows. Read the `agents` authoring material. Start tasks from user actions,
  pass reference images as base64 input files, subscribe to visible streaming
  messages and tool activity, and use `mountChat` to embed the host conversation
  interface. Reuse task IDs with `continue`; rediscover persisted tasks with
  `list` and `messages`. Feature-detect `context.tools` and read the `tools`
  material for composable project tools. Register schema-defined operations,
  select their qualified IDs with `agents.start({ tools, ... })`, and provide
  `outputSchema` when the panel needs a validated `task.structuredResult`.
  Read binary task outputs with `readFile(taskId, path, { encoding: "base64" })`
  for previews in the panel. Workers can use `preview_motion_graphic_source`
  to validate/render task-local HTML/Remotion source, inspect its returned images,
  refine the source and return relative preview paths through the structured result.
  Publish a task file with `agents.importAsset(taskId, input)` and `project.write`.
  Keep its UUID `assetId` for retries. Native source files stay linked.
  Place or edit published assets through `native.call("edit_item", input)`, using
  the installed tool's discovered input schema and native result. Request
  `read_plugin_authoring` with `inputSchema: "agents.importAsset"` for the expanded
  publication schema. Read material `motionGraphicSource` before authoring native
  HTML/Remotion source; it contains
  the built-in runtime lifecycle, properties and asset-reference requirements.
- Request the specific data grants needed. Read real project snapshots and use
  `project.updateProject` for supported writes. Preserve native IDs and time units.
  Existing project validation, Undo and persistence own accepted edits.
- Return synchronous mount cleanup and use `context.onDispose` for other
  resources. Observe `context.signal` in asynchronous work.
- Report a capability gap when the host lacks the requested extension point.
  Native viewer and caption-renderer replacement currently have no plugin API.

Finish with the source directory, where the capability appears, installation
outcome and the behavior actually verified.

Read `read_plugin_authoring({ material: "agentTasks" })` for the canonical task status and structured-result fields behind `PluginAgentTask`. The default inventory includes copyable request objects. Unknown request fields are rejected.
