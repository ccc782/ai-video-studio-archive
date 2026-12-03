# Local project plugins: minimal authoring contract

This is a dev-only trusted-code alpha. A package contributes a page and edits the
open project's real data. It does not create another project model or have an
OS sandbox. Choose `project-edit/v1` for the general native editing surface;
the older exploratory speech-specific surfaces are not needed for this contract.

## Start in an independent directory

The shipped `plugin-authoring` skill supplies a short authoring guide and a
two-file JavaScript template. Create `plugin.json` with the manifest below and
`index.js` exporting synchronous CommonJS `activate(context)` in an ordinary
workspace directory. Use the public context APIs to register the requested UI
or workflow.

Install with the native Desktop tool
`manage_project_plugins({ action: "install", target: "/absolute/plugin-directory" })`.
The same call after editing publishes the next source snapshot. Open project
windows reconcile it through the existing cleanup and activation path. An
`application: saved` receipt confirms persisted installation state; verify the
requested page or action in a project window. The tool also lists installed
IDs, toggles enablement, restores the previous revision and removes plugins.
Installation is shared by project windows in this app profile.

The UI provides Workspace → Plugins [dev] → Install directory and reviews the
same manifest before installing. The host keeps immutable installed snapshots,
so source editing is followed by an explicit install operation. Plain
JavaScript can use DOM/Canvas and advertised host modules without a compiler.
TypeScript, JSX and multi-file dependencies can use the optional build paths
below. An existing `.chatcutplugin` remains a supported installation target.

## Inspect the running host

Call the dev-only MCP tool `read_plugin_authoring` with `{}` before choosing
capabilities. It returns the running host version, supported schemas, grants,
module identities, UI slots, limits and reference material IDs. Read a reference
with `{"material":"guide"}` (or `context`, `project`, `ui`, `commands`, `agents`, `tools`, `storage`,
`templates`, `templateData`, `nativeExample`, `page`, `composition`, `speech`,
`motionGraphicSource`). Request `{"inputSchema":"agents.importAsset"}`
for fully expanded native JSON Schema inputs. Request
`{"nativeTool":"inspect_asset"}` or another advertised native tool name for its
exact plugin descriptor, including the input JSON Schema and read-only state.
The default inventory includes copyable requests for every supported tool.
Descriptors come from the same owner as `context.native.list()`, whose runtime
list is filtered by the plugin's granted capabilities.
Reference texts are bundled from this build's actual sources. Their
`sourcePath` fields identify provenance.
The tool performs no project access, plugin evaluation, installation or enablement.
Production customer accounts cannot discover or invoke this alpha tool; access
is rechecked on invocation even if a client cached an earlier tool listing.

The inline materials are references. For optional checked builds without a checkout, use
a matching exported authoring kit (below); native type imports are generated
from their real owners rather than flattened into a second hand-maintained model.

## Creative skills in independent workers

Plugin workers in this build can discover the host's public built-in creative
skills with `read_skill({})`, read a model-selected body with
`read_skill({ name: "create-pixel-processor" })`, and follow its references with
`read_skill({ name: "create-pixel-processor", reference: "references/processing-capabilities.md" })`.
The same catalog and exact-model body selection serve the ordinary built-in
agent. Skill responses enter the worker's visible tool transcript. They supply
authoring knowledge. Tool execution remains limited to the worker's granted
operations. A skill can describe operations absent from a particular task.
References are read from that skill's directory and bounded to 256 KiB.
Older hosts may lack this worker tool.

## Portable authoring kit

Desktop development startup and release builds stage a matching kit with the
built-in skills. `read_plugin_authoring({})` returns its location and commands
under `authoring.kit`. Copy that directory to a writable workspace before
installing dependencies. The resource directory belongs to the application.

Maintainers can also export a separate directory from this checkout:

```sh
pnpm plugin:author export-kit /absolute/new-authoring-kit-directory
```

The output includes the same compiler/package validator, versioned host module
inventory, real generated native/UI type declarations and public references.
An existing destination is refused. Failed export removes only its own new
output. The kit contains no native Flux runtime or Electron dependency.
Third-party declaration notices are retained under `licenses/`.

On Node 20 or newer, the author installs the two pinned compiler dependencies
in the writable kit copy, then runs:

```sh
npm install
node author.mjs info
node author.mjs check /absolute/plugin-directory
node author.mjs build /absolute/plugin-directory --out /absolute/workflow.chatcutplugin
```

The kit can move to another directory or machine; its declaration graph contains
relative references and module-resolution mappings, not authoring-machine paths.
Read its `references/guide.md` and `references/composition.tsx`. The generated
`.chatcutplugin` uses the normal Desktop installation/confirmation flow. Neither
checking nor building evaluates plugin code. JavaScript entries remain explicitly
reported as not fully typechecked, just like the checkout tool.

The discovery response reports a missing or version-mismatched kit explicitly.
After changing public types during development, restart Desktop to regenerate
the declarations from the current source. Inline reference text and checked
compiler declarations have separate formats.

## Authoring entry point

From this checkout, start with the host-owned tool rather than reconstructing a
build setup from another plugin:

```sh
pnpm plugin:author info
pnpm plugin:author check /absolute/path/to/plugin
pnpm plugin:author build /absolute/path/to/plugin --out /absolute/path/workflow.chatcutplugin
```

`info` publishes this build's schemas, grants, exact host module identities, UI
outlets, limits and public source paths. The inventory is shared with runtime
bindings and native package validation; it is not an assertion about older hosts.

An author directory contains `plugin.json` (the manifest shown below, without the
outer format/source envelope) and `index.tsx`, an ESM entry exporting synchronous
`activate(context)`. Use the real public activation type:

```ts
import type { ProjectPluginContext } from "@chatcut/plugin";
```

That is a type-only alias supplied by this tool, not a runtime dependency or a
separate data model. The native contracts keep their original field names,
units and branded number types. Use the public field types/native time helpers
rather than silently converting frames to seconds or microseconds to integers.

The tool bundles browser dependencies and scoped CSS imported as text, keeps
React/JSX runtime/Lingui/shared UI external to the package, and generates the
CommonJS JSON envelope. TypeScript entries are checked against actual host types
before an artifact is written. Unknown UI modules, unsupported module loading,
missing/non-callable/asynchronous activation, invalid manifests and native size
limits fail before installation. Import shared host modules statically. A bare
side-effect CSS import rejects; embed explicitly scoped CSS text if specialized
content needs it. Ordinary tool pages should compose shared components instead.

Use `--entry index.mjs` or another relative entry path for existing authored
sources. JavaScript entries receive activation/export/import/package checks but
are explicitly reported as not fully typechecked. `check` creates no package;
`build` writes only the explicitly requested .chatcutplugin output. Neither
command evaluates entry code or mounts a plugin. Runtime feature detection,
permissions, data freshness and native transaction owners remain authoritative.

## Package and build

An installed `.chatcutplugin` file is UTF-8 JSON:

```json
{
  "format": "chatcut-plugin/v1",
  "manifest": {
    "id": "example.my-workflow",
    "name": "My workflow",
    "description": "What the user can do",
    "version": "1.0.0",
    "schema": "project-edit/v1",
    "capabilities": ["project.write", "ui.panel"]
  },
  "source": "exports.activate = function (context) { /* bundled code */ };"
}
```

The source is one self-contained CommonJS browser bundle, up to 1.5 million
characters; the whole package is at most 2 MiB. Use the existing esbuild package
to bundle a JS/TS entry with `format: "cjs"`, `platform: "browser"`, and
`target: "es2022"`. Bundle dependencies or explicitly externalize host-provided
modules. No install or native dependency download is needed in this workspace.
Vanilla DOM needs no external modules. Supported host modules currently include
`react`, `react-dom/client`, `react/jsx-runtime`, `react/jsx-dev-runtime`,
`@lingui/core`, and `@chatcut/ui/button`,
`@chatcut/ui/input`, `@chatcut/ui/textarea`, `@chatcut/ui/checkbox`,
`@chatcut/ui/select`, `@chatcut/ui/workspace-page`.

Export `activate(context)` synchronously, returning nothing. Activation may
register resources but cannot edit the project. The user installs the file from
**Workspace → Plugins [dev] → Install package**, reviews permissions, then opens
the contributed page. Rebuilding/reinstalling a package updates its page without
rebuilding Electron. Failed activation cleans up and restores the prior package.

### Page authoring defaults

`@chatcut/ui/workspace-page` is an optional layout helper for ordinary docked editing pages. The host
owns layout, spacing, type hierarchy, scroll regions and theme inheritance; the
plugin supplies content, state and actions. Read the canonical composition in
`packages/ui/dev/workspace-example.tsx` and the component's public props in
`packages/ui/src/workspace-page.tsx`. It is the same component used by the host,
not a plugin-specific stylesheet or a persisted UI model.

- `WorkspacePage`: title/description/header actions, one scrollable body, footer
  actions outside that scroll region.
- `WorkspaceSection`: named content group with optional description/actions.
- `WorkspaceField`: label/hint and render-prop control IDs/aria-describedby;
  spread these props onto the actual shared Input/Select trigger.
- `WorkspaceList` / `WorkspaceRow`: named rows with optional description, leading
  control and actions; long text and actions wrap at narrow widths.
- `WorkspaceMessage`: visible neutral/success/error feedback with status/alert
  semantics. Use errors for failures, not ordinary empty states.

Pass localized content and ordinary React controls into these slots. A standard
page needs no custom CSS. Specialized canvases/editors can still own their
contents; these components do not restrict arbitrary React/DOM views. Keep
presentation separate from native project mutations. The shipped two-file
template demonstrates registration and cleanup.
Externalize the host React/client and `@chatcut/ui/button` modules instead of
bundling another React instance. Mount with `createRoot(element)` and return
`root.unmount()` from panel cleanup. Release subscriptions on unmount and ignore
late asynchronous UI results after cleanup; native write revocation still
belongs to the host.

Use the host typography, semantic CSS variables (`--background`, `--foreground`,
`--text-secondary`, `--border`) and shared controls. Bundle scoped page CSS as
text if needed; newly invented Tailwind class strings in an installed package
are not compiled into the already-built host stylesheet. Do not use global
element selectors or require an Electron rebuild for a plugin's styles.

For ordinary panel rows and controls, use the shared `--ui-font-body`,
`--ui-font-label`, `--ui-font-caption`, `--ui-font-control` and `--ui-font-title`
roles (or their compiled host `text-ui-*` classes). Use `--radius-control` and
the `--ui-control-*` sizes. The refined `--r-*` reading/page scale is a separate
host presentation layer, not the default plugin control scale. Shared Buttons
declare their action intent through `data-ui-action`; custom buttons that need
filled-action treatment should declare that intent explicitly. See the current
[theme audit](../architecture/plugin-theme-audit.md) for runtime/reference gaps.

### Canvas theme binding

`@chatcut/ui/theme-snapshot` is a host-provided module listed in the authoring
contract. Check that module inventory when targeting an older installed host.
DOM views inherit semantic CSS variables. Canvas views can read those same roles
through `readUiTheme(mountedElement)` and repaint with `observeThemeChanges`.
The adapter reads the final CSS cascade, including skin, runtime preferences,
scoped overrides and user CSS. It supplies concrete browser-resolved colors and
pixel-sized CSS font strings. Palette and stored appearance settings stay with the host appearance owner.

```ts
import { readUiTheme, observeThemeChanges } from "@chatcut/ui/theme-snapshot";

// Inside the registered panel's mount(element).
const canvas = document.createElement("canvas");
element.append(canvas);
const context = canvas.getContext("2d")!;
let theme = readUiTheme(element);
const paint = () => {
  const { colors, fonts } = theme;
  context.fillStyle = colors.background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = colors.foreground;
  context.font = fonts.body;
  // Draw the view's own content here.
};
paint();
const stop = observeThemeChanges(element, () => {
  theme = readUiTheme(element);
  paint();
});
return () => {
  stop();
  canvas.remove();
};
```

Available color roles cover background/foreground, base/default/raised/overlay
surfaces, secondary/tertiary text, primary and its foreground, border/divider,
and destructive/success/warning states. Font roles are caption/label/body/control/title
from the shared UI metrics. Pass the mounted container so scoped CSS and its
inherited font are resolved in the view's actual context. Read at mount and on theme changes,
then reuse the snapshot for content rendering and animation. Fonts use regular weight, which a
renderer can prefix with a weight, such as `500 ${fonts.title}`, for headings. Canvas backing-store size, device pixel ratio,
layout and content remain owned by the view.

The observer coalesces changes into one animation frame and handles host theme
revisions, ancestor class/style changes, stylesheet text/load events, web-font
completion, system color-scheme/contrast/forced-colors changes, window resize
and mounted-view resize. Return its cleanup from the panel mount or your React effect.
CSSOM writers use the host's existing `data-custom-appearance` revision signal.
The Desktop timeline uses this same observer for theme repainting.

Default to named media rows, readable times and expandable per-occurrence
controls. Put IDs, source clocks and other diagnostic fields in collapsed
details. Keep the action area outside the scrolling content so preview, cancel
and apply remain reachable in a narrow workspace panel. Review proposed edits
before applying one native transaction; locale changes and page remounts must
not author edits. Preserve focus and expanded details through ordinary updates.
This is an editable example, not a persisted UI schema or a restriction on
custom React pages. Listening/seek controls require a real supported media API;
do not add a button that only imitates the action.

## Native project data

The [public type contract](../../src/shared/plugins/project-data-contract.ts)
selects actual native types without host implementation. A
[native snapshot excerpt](./examples/project-plugin-native-snapshot.json)
shows real serialized field shapes from a synthetic project (built-in catalog
assets omitted). Use these when building test doubles; do not invent enum
values or replace native numbers with UI units.

`context.project` exposes:

```ts
project.schema; // "project-edit/v1"
project.getSnapshot(); // readonly view of the native fields listed below
project.subscribe(listener); // returns an unsubscribe function
await project.updateProject((project) => {
  project.timelines[timelineId].name = "Reviewed timeline";
});
```

`updateProject` runs the callback once against the existing native isolated draft
and reuses the host's native validation, history and persistence. The callback
must be synchronous and return nothing. It must not perform I/O or generate
external side effects. Resolution acknowledges project persistence. Permission,
read-only, invalid-data, closed-instance and concurrent-publication failures
reject the promise; show the original error and let the user retry on fresh data.
Normal host Undo/Redo remain available after removing the plugin.

This stable-field candidate allows the leaf edits below and construction of new
audio items on appended audio tracks. Existing item/track replacement, removal,
reordering and structural-array replacement remain closed. There are no
domain-specific commands for these native edits.

All names, IDs, types and units below are native. Unknown/private fields are not
visible, and unsupported writes reject atomically. New internal fields do not
automatically enter this allowlist. Native fields outside it are preserved.

| Native path                                                                        | Read | Write                            |
| ---------------------------------------------------------------------------------- | ---- | -------------------------------- |
| `projectId`, `frameRate`                                                           | yes  | no                               |
| `state.timelineId`                                                                 | yes  | no                               |
| `assets[id].id`, `.projectId`, `.type`, `.name`                                    | yes  | no                               |
| Asset `.duration` (microseconds), `.contentSha256` for timed sources, when present | yes  | no                               |
| `timelines[id].id`                                                                 | yes  | no                               |
| `timelines[id].name`                                                               | yes  | yes                              |
| `timelines[id].audioTracks`                                                        | yes  | append new audio track only      |
| `timelines[id].videoTracks`                                                        | yes  | structure read-only              |
| Track `.id`, `.type`, `.items`, `.locked`                                          | yes  | no                               |
| Track `.name`, `.hidden`, `.muted`                                                 | yes  | yes                              |
| `timelines[id].items[itemId].id`, `.type`                                          | yes  | no                               |
| Item `.assetId` when present                                                       | yes  | creation only                    |
| Item `.sourceIn`, `.startFrame`, `.durationFrames` when present                    | yes  | audio items only                 |
| Audio item `.enabled`                                                              | yes  | yes                              |
| Audio item `.fadeInDurationFrames`, `.fadeOutDurationFrames`                       | yes  | yes                              |
| Audio item `.audioPitchMode`                                                       | yes  | creation only                    |
| Audio item `.volume.enabled`, `.volume.level`                                      | yes  | yes                              |
| Item `.direction`, `.speed` (native constant/curve fields)                         | yes  | no                               |
| `transcriptionAssets[].assetId`, `.status`, `.utterances[]`                        | yes  | no                               |
| Utterance `.id`, `.text`, `.start`, `.end`, `.speakerId`, `.tokens[]`              | yes  | no                               |
| Token `.id`, `.text`, `.start`, `.end`                                             | yes  | no                               |
| `timelines[id].relations[].id`, `.kind`, `.itemIds`                                | yes  | no                               |
| Audio item `.volume`                                                               | yes  | replace with known volume fields |

IDs are stable identity keys, not array indices or display names. Tracks contain
item ID arrays; timeline `items` and project `assets` are records keyed by IDs.
Use `state.timelineId` for the current timeline. Each audio/video timeline item is
an occurrence, so one asset can appear in many distinct items. Desktop separates
linked video picture and sound into video/audio items. Reading an audio item's
`assetId` may therefore resolve to a video source asset. Data identity alone does
not determine its editorial role; let the user inspect and correct roles when
needed. An audio item's `enabled: false` disables that sound occurrence without
changing its linked picture item. Track `muted` affects that entire track.

`startFrame` and `durationFrames` use project frames. `sourceIn` is microseconds.
The native `volume.level` is decibels (dB); zero is unity gain. `volume.enabled`
enables/disables the volume control; it is not an audio mute flag. The native
timeline item `enabled` field controls whether an occurrence participates.
Native volume controls may be absent; absence uses the normal unity default.
In that case a plugin can set the whole `volume` object with its known fields.
Writes must use valid finite native values. Do not convert displayed numbers
back into native data without knowing the native unit.

### Native transcript and occurrence identity

For direct transcript editing, a selected whole word must be covered by the
native deletion interval, not only removed from rendered text. ASR timestamps
need not lie on the frame grid: at 30 fps, a word beginning at 2.230 seconds
still has source content before the nearest frame at 2.233333 seconds. Rounding
that deletion start inward can leave a real word fragment. Compute coverage
from the selected words' visible source intersections and align deletion bounds
outward as needed, without adding a frame at an already exact boundary. Render
remaining speech from the resulting native occurrences; do not hide short
fragments merely to make a deletion appear successful. Submit the edit as one
native transaction. Extra workflow File writes are separate history entries and
must not sit above the edit if one Undo is meant to restore the user's gesture.

`transcriptionAssets` is the native source-transcription array. It is not a
rendered script or a host-selected speech lane. Match its `assetId` to the
chosen timeline item's `assetId`; source words can appear in multiple timeline
occurrences. Utterance and token `start`/`end` are source **microseconds**, not
timeline seconds or frames. Token IDs identify source words, not occurrences.
Keep the selected timeline item identity alongside the token ID when tracking a
user selection. An absent transcription or empty tokens does not authorize
inventing word timing. Accepted native transcriptions have **no `status` property** (reading it returns
`undefined`). There is no native `"completed"` status. Select an entry whose
`assetId` matches and `status === undefined`, then validate its token content.
A missing entry is different from an accepted entry with missing tokens.
Any present status indicates a pending, active, retry, failed or cancelled
attempt; it must not be treated as accepted word timing.

A `media-link` record in the chosen timeline's native `relations` identifies
linked picture/sound item IDs. Do not infer links merely from the same source
asset. Read `locked` on every affected track. `direction` and `speed` are also
readable: speed exposes `enabled`, `mode`, constant `rate`, or curve
`interpolation` and `points[].sourceTimestamp`/`.rate`. Curve source timestamps
are microseconds. Direction values are `"forward"` and `"reverse"`; absent means
normal forward playback. Source microseconds are finite native numbers and may
be fractional, not integer-only. Linked partner source offsets may differ by up
to the native one-microsecond serialization tolerance; do not demand bit-exact
floating-point equality to recognize an otherwise valid link. Absence means the existing native default; unsupported
reverse/rate/curve handling must fail visibly before edits, not silently apply
normal-speed word positions.

These are read-only native fields. Private transcription resource paths and
other unlisted fields remain closed. Direct video timing, track membership and
link writes remain closed in `updateProject`. Use the existing native occurrence
owner below for media splits, deletion and reordering; do not rebuild video
items from the visible subset and lose unexposed picture controls.

### Native audio construction

Create an audio occurrence and its new track inside one synchronous callback.
The host selects construction fields from native `audioItemSchema`,
`trackSchema` and `volumeControlSchema`, then runs ordinary native project
validation and publication. Native cross-object integrity and persistence remain
with the project owner. Unknown construction fields are rejected, not silently
discarded. Existing record entries cannot be replaced, and an item record key
must equal its `id`. Use new unique IDs for both objects.

```js
const itemId = crypto.randomUUID();
const trackId = crypto.randomUUID();
await context.project.updateProject((project) => {
  const timeline = project.timelines[timelineId];
  timeline.items[itemId] = {
    id: itemId,
    type: "audio",
    assetId,
    sourceIn: 0,
    startFrame: 0,
    durationFrames,
    audioPitchMode: "preservePitch",
    fadeInDurationFrames,
    fadeOutDurationFrames,
    volume: { enabled: true, level: gainDb },
  };
  timeline.audioTracks.push({
    id: trackId,
    type: "audio",
    name: "Music",
    items: [itemId],
    locked: false,
    muted: false,
    hidden: false,
  });
});
```

The variables in this example are inputs that the plugin validates and previews;
they are not host-provided defaults. An audio item may reference an existing
project audio source (or a video source's sound); it does not create a media
asset or grant filesystem access. Check the selected asset's type and available
`duration` before proposing a source range. Missing duration is an unknown,
not evidence that 30 seconds of audio exist. Frame-based placements and fades
must respect the project's frame grid; show any quantization in the preview.
Audio gain in dB does not guarantee an exact perceived loudness percentage.

Use explicit state checks inside the callback to reject stale previews, and
account for retries/remounts so that an accepted placement is not added again.
Do not identify previously authored work solely by a non-unique display name.
This addition belongs to the unreleased alpha contract; older alpha hosts lack
these fields and reject unsupported construction rather than partially editing
the project. This is not an unversioned compatibility promise for a public SDK.

Snapshots are read-only field views. Use normal record/array iteration to render
them; mutate only inside `updateProject`. Existing IDs and unopened fields must
remain intact. Subscribe for user/agent/undo updates, and reread after edits.

## Page lifecycle

```js
exports.activate = function (ctx) {
  if (!ctx.project || !ctx.ui)
    throw new Error("Required host capabilities unavailable");
  ctx.ui.registerPanel({
    id: "workspace",
    title: "My workflow",
    mount(element) {
      // Create your page with your preferred UI framework.
      const render = () => {
        /* read ctx.project.getSnapshot() */
      };
      const unsubscribe = ctx.project.subscribe(render);
      render();
      return () => {
        unsubscribe();
        element.replaceChildren();
      };
    },
  });
};
```

Panel IDs have the same lowercase `a-z0-9._-` format as plugin IDs, start with a
letter, and are at least three characters. Mount/cleanup are synchronous. A view
may unmount without disabling the plugin; release view-specific subscriptions,
listeners and framework roots in the returned cleanup. `ctx.onDispose(cleanup)`
registers instance-wide cleanup and may return a promise; replacement waits for
that cleanup. Cordis is internal to the host and requires no author dependency.
`ctx.signal` aborts on update, disable, removal,
project close or experimental access loss. Retired contexts cannot submit edits.
Accepted project edits are not reverted when the plugin is removed.

Use existing semantic CSS variables (`--background`, `--foreground`, `--border`,
`--text-secondary`, `--destructive`) or shared UI components. Keep errors visible.
User-facing host UI follows Lingui and the five supported locales; package-owned
strings can carry their own Lingui catalogs. A projected contenteditable can opt
into host Undo/Redo with `data-native-project-history`; ordinary text inputs
retain browser text history.

The locale codes are `en`, `zh`, `zh-hant`, `es`, and `ja`. A package can import
`i18n` (the host instance) and `setupI18n` from the supported `@lingui/core`
module. Read `i18n.locale`, listen with `i18n.on("change", listener)` (returns an
unsubscribe function), and release the listener on disposal. Keep package
messages in its own catalogs/private Lingui instance and fall back to English
for unsupported locales. Use Lingui parameters for dynamic text. A panel's
`title` may be a zero-argument function returning its current localized title.
Native errors should retain their original message; translate only errors the
plugin itself owns.

## Host UI outlets and page navigation

`ui.registerPanel` registers an independent Dockview workspace panel. Its content
renders inside its own titled frame. A new panel opens as a tab in the native
preview group when available. The plugin manager lists installations and
provides Open actions; it contains no plugin working views or page tabs. The
Workspace menu also opens or closes each registered panel. Plugins can register
several independently addressable panels under their own identity. Closing a
frame leaves the plugin registered and it can be opened again. Disabling or
removing the plugin removes its frames and cleans mounted resources.

Panels can be moved, docked, resized and closed in the current project window.
Their open state and dock positions currently last for that window session.
When a panel is re-registered and a peer tab survives, it returns to that tab
group and index, preserving its selected state and the focused group. An
explicitly closed panel stays closed when its definition is replaced.
The existing saved workspace schema still contains built-in panels only. Plugin
project data and storage keep their existing persistence semantics.

`ui.panel` grants page and declared-outlet contributions. New hosts additionally
provide the optional public UI methods below; feature-detect them and reject
missing capabilities explicitly on older hosts. These methods do not grant
project writes.

- `ui.listSlots()` returns immutable host-owned `{ id, description }` entries.
  Currently `timeline.toolbar.actions` is immediately after snapping, and
  `editor.header.actions` is before workspace controls. They follow their host
  controls into the collapsed overflow UI at smaller sizes. Names are logical
  layout roles, not CSS selectors or pixel coordinates.
- `ui.registerView({ id, slot, title, order?, mount })` contributes arbitrary
  page-scoped React/DOM content to a listed outlet. `mount` has the same
  synchronous cleanup contract as `registerPanel`. Smaller finite `order`
  values come first; equal values retain registration order. IDs are scoped to
  plugin and outlet; duplicate registrations and unknown outlets reject.
- `ui.openPanel(id)` opens or activates this instance's independently docked panel and reveals
  the host plugin workspace. The ID is local to the instance, without a plugin
  prefix. Unregistered, foreign or retired pages reject. It changes UI only.

Use shared host controls and semantic tokens inside contributed fragments.
Keep a toolbar contribution compact; use a page for large content such as an
infinite canvas. Do not query/move host DOM or inject global styles. Plugin
code owns callbacks and view-local subscriptions; the host owns outlet location,
registration and removal. Host reflow may mount/unmount an outlet, and each
mount must clean up its own resources. One contribution can have multiple
mounts; do not keep a single global React root for all outlets. Registration
definitions are captured at registration time; use subscriptions or live title
callbacks for state changes instead of mutating the supplied definition.

Disable, update, removal, project close and access revocation retire these
handles using the same instance lifecycle as pages. Mounted fragments are
cleaned before teardown completes. Synchronous mount failure in one fragment clears its mount
point and reports the original error; it does not replace native host controls.
A missing outlet must fail visibly rather than secretly relocating the button
inside the plugin's page.

## Native media tools

With `media.read`, `context.media.sources([assetId, ...])` returns the existing
native `DesktopLocalAssetSourcesResult`. Each available source contains `url`
and its native `locator` with `assetId`, `projectId`, `localPath` and optional
`sourceRevision`. Use `url` in an image, video or audio element. Runtime URLs
are transient. Persist the native asset ID in the creative document and resolve
the URL again when reopening. Requests are bounded to 256 distinct assets.
Missing and unreadable sources retain the native availability result.

`context.media.subscribe(change => ...)` observes native source availability
and revision changes for this project's assets. Re-resolve affected URLs when
media is relinked. Project snapshots remain the owner of asset membership.
The host checks membership around asynchronous resolution and retires source
subscriptions when the plugin unloads.

Declare `media.read` to inspect project media and generation progress. Declare
`media.generate` to price and submit media generation. These grants expose
`context.native`; the `project-edit/v1` schema also exposes it for native project
inspection. Always check its presence. A panel can call native tools
without starting an agent. Reading local project media requires no inference
request or sign-in. Generation and remote job progress require the signed-in
host account.

Before authoring a native call, `read_plugin_authoring({ nativeTool: "edit_item" })`
returns the installed plugin connection's exact input descriptor.
`await context.native.list()` returns the installed host's granted tools with
their actual input schemas, descriptions and read-only status. The current
surface includes `inspect_asset`, `estimate_generation`, `submit_image`,
`submit_video`, `submit_generation_batch` and `track_progress`, filtered by
grants. Use returned schemas for the exact installed models and parameters.
Tool availability must be detected before presenting the corresponding action.

For `project-edit/v1`, `inspect_item` and `read_captions` inspect native item
modules and caption Tracks, Cards and word timings. `project.write` additionally
opens `edit_item` and `edit_captions`, using their existing native inputs,
validation, history and persistence. `media.read` opens `preview_timeline` for
native rendered auditions on the project's real footage. These local operations
require no backend sign-in. The descriptors retain the installed native tool's
schema and processing-capability guidance. The same names can be selected in
`agents.start({ nativeTools: [...] })` for an independent plugin worker.
Caption source files authored by a worker remain in its project-owned task
directory and can be bound through the ordinary caption template path. Caption
templates retain their native speech binding and runtime protocol.

```js
const available = await context.native.list();
const result = await context.native.call("inspect_asset", {
  assetId,
  sourceFrameCount: 6,
});
// result.content retains native text/images. structuredContent retains native
// asset or job data when the owning tool supplies it.
```

Results preserve their owning tool's envelopes. `inspect_asset` places metadata
at `structuredContent.asset`. A single `inspect_item` returns its inspection
at `structuredContent.item`, with authored fields under that inspection's `item`
and its effect chain under `attachedEffects`. A module inspection instead returns
`structuredContent.item.value`. For a placed pixel effect, `module:"processing"`
reads native preparation and per-capability progress. Check completion and source
errors before judging analysis-dependent pixels.

`media.read` also opens the existing native `export` tool. Its descriptor uses
the installed Desktop export schema, including timeline and frame-range inputs.
Video and audio exports return a `taskId` and `outputPath` after entering the
native queue. Use `track_progress` with `target: "export"`, the returned
`exportTaskIds` and `action: "wait"` to observe completion. Local export and its
status reads require no model credentials. Cancelling an observation follows
the native export contract and leaves an already queued render with its owner.

For plugin callers, `preview_timeline.structuredContent` contains the native
preview result, including `state`, requested `viewer`, `clip`, `sound`,
`timeline` and `transcript` views. Read each view's `status` and `error` before
using it. Viewer frames include timeline frame numbers and timestamps, and a
rendered clip includes its local `filePath` and frame range. The corresponding
text and image content remains available for chat rendering. Available clips
include a host-owned `playbackUrl` for a panel's video element. That URL uses the
existing local media server and expires when the project window navigates away
or closes. Request a fresh preview after reopening the project.
Read `read_plugin_authoring({ material: "nativePreview" })` for the exact native
preview result types bundled with this host.

`native.importFiles(files, { skipTranscription?, signal? })` imports native
`File` objects selected through a panel's file input. Detect this optional method
before showing an import action. It requires `media.read` and `project.write`,
uses the existing `push_asset` importer and returns its ordinary tool result.
Read `structuredContent.results` for each file's `success`, asset identity or
source error. A batch may import some files and report failures for others.
Native files keep their existing import behavior, including linked local media
and automatic cloud transcription unless `skipTranscription: true` is supplied.
Synthetic browser files without a native disk identity are rejected before
dispatch. File import shares invocation cancellation, project/window/account
ownership and plugin retirement with other native operations.

Inspection opens a field window over the native single-project-asset contract.
It supports `assetId`, `includeImagePreview`, `sourceTimes`, `sourceFrameCount`,
`includeCode` and `includeText`. Source times retain native microseconds. Local
path surveys and workspace source copies need separate capabilities.

For recoverable generation, use `submit_generation_batch` with a stable
`requestId` and entry IDs. Save that creative request with the workflow before
submission. The host reuses native pricing, approval, submission and job
reconciliation. Its durable approval ledger is scoped to the project, plugin,
backend and account. Updating the plugin preserves this identity. A new take
uses a new request ID. Direct `submit_image` and `submit_video` create new work
on each call and do not provide batch retry identity.

Pass `{ signal }` as the third argument to `native.call` to cancel the current
invocation. Closing the plugin, project or window retires its pending calls.
Already accepted remote jobs retain their owning service's cancellation
semantics. Inspect their returned job IDs before deciding whether to submit
again. Native errors retain their original code and message across Electron.

Independent workers can receive a selected subset through
`agents.start({ ..., nativeTools: ["inspect_asset", "submit_generation_batch",
"track_progress"] })`. This additionally needs `agents.run` and the appropriate
media grants. Main resolves each selected definition from the installed host
and rechecks access on execution. Plugins cannot supply replacement native
schemas or handlers. Workers can combine native tools with plugin-defined
tools for reading and editing their own creative document.

## Independent agent tasks and embedded chat

Declare `agents.run` and check `context.agents` before offering an AI workflow.
The host uses its signed-in account, model routing and priced inference proxy.
Each task has its own durable worker session and exclusive source directory.
Tasks belong to the current project, account and plugin. The existing project
worker supervisor owns execution, concurrency leases, cancellation and history.

Start a task from a user action after activation. The promise returns a worker
record while execution continues. Subscribe to task state, visible streaming
messages, tool activity and structured API retry events. `messages(taskId)` restores the transcript for an
existing task. The host projects assistant text, user text and tool calls/results.
Input image bytes and SDK reasoning/signatures stay in their owning stores.
Upsert message events by ID. A committed message's optional `replaces` field
identifies a provisional streamed message to remove. Committed block IDs retain
their transcript identity when the provider emits several blocks for one reply.

```js
const agents = context.agents;
if (!agents)
  throw new Error("This host does not support independent agent tasks");

// Inside a user-triggered panel action. File paths are relative to this task.
const task = await agents.start({
  name: "Create a template",
  prompt: "Recreate the appearance in the supplied reference.",
  instructions:
    "Read references/style.png, then write reusable source in template.ts. Return the relative entry path.",
  files: [
    { path: "references/style.png", content: imageBase64, encoding: "base64" },
  ],
});
// The host provides message rendering, tool details, follow-up input and Stop.
const unmountChat = agents.mountChat(chatContainer, { taskId: task.id });
// Return unmountChat from this panel mount's cleanup.
```

Pass multiple reference images as multiple files. Input files support UTF-8 and
base64, up to 20 files and 10 MiB decoded in total. Workers have scoped Read,
Write, Edit and Glob tools for their own task directory. Include the workflow's
source contracts and workflow rules in `instructions` or input files. `prompt`
is the user's request and is rendered in the conversation. Optional
`instructions` persist in `taskConfig` and enter the worker's system context.
They share the existing 16,000-character task configuration budget with selected
tool contracts. `continue(taskId, prompt, { instructions, files })` replaces
those instructions before resuming the same worker. Omitting `instructions`
retains the previous context. Task files finish preparing before the context
update and model execution.
Independent
plugin workflows also have `preview_motion_graphic_source`. It validates and
renders task-local HTML/Remotion source through the project window's existing
native validation and capture session, returns inline PNGs for the agent to
inspect, and preserves relative frame paths in the task directory. Its `duration`
and `sourceTimes` use microseconds. Up to three frames and 4096 × 2160 pixels of
area are supported. Returned image data totals at most 10 MiB. Two plugin source
previews can run concurrently per Desktop process. Cancellation waits for active
native work to settle and clears failed preview scratch files. Include preview
paths in the structured result so the panel can load them with base64 `readFile`.

Use `readFile(taskId, path)` to obtain generated UTF-8 source, then apply it through
the normal project/template APIs with the corresponding grants. For binary
outputs such as preview images, use `readFile(taskId, path, { encoding: "base64" })`.
Both modes read only files inside this task's directory and allow up to 10 MiB
per file. The original bytes remain in the worker's existing durable directory.

For native bindings that need an absolute source path, feature-detect and call
`resolveFile(taskId, relativePath)`. The host verifies task ownership, file existence
and path containment, rejects symlink traversal and directories, and returns the
canonical file path. Use that result in the native binding. The model only needs
to return a task-relative entry path.

`continue(taskId, prompt, { files })` runs another batch with the same transcript
and source directory. Optional files use the initial task input contract, including
base64 images. Supply current preview frames or fresh references, and name their
task-relative paths in the follow-up prompt. Input preparation completes before
model execution begins, with the same byte limits and task boundary. Omitting the
third argument retains the text-only call. `cancel(taskId)` stops its current batch. The host allows up to ten
concurrent plugin tasks per project. Panel closure unmounts its chat while the
plugin remains active. Plugin disablement, replacement, removal, account change
and project close stop its execution and preserve task history and source.
Use `list()` to rediscover tasks on a later instance. A running record left by
a process exit becomes interrupted when its owning runtime reopens.

Plugins can also use `subscribe` and `messages` to build their own interaction.
`mountChat` returns synchronous cleanup and follows the plugin instance lifetime.
The host's own Markdown and activity components render the embedded conversation.

## Publish task assets and place them on a timeline

Declare `agents.run` and `project.write`, and feature-detect `agents.importAsset`
and `context.native`. `importAsset(taskId, input)` publishes one file from that
task's durable directory through the existing native `push_asset` owner. Its input
selects native import fields, including `filePath`, explicit `type`, `width`,
`height`, `duration`, `properties`, `capabilities` and destination `folderId`.
`duration` is microseconds. Read the `agents` material for method/lifecycle types
and request `{"inputSchema":"agents.importAsset"}` for expanded input fields,
native type enums and property definitions.

Provide a UUID `assetId` and reuse it when retrying the same import. The native
owner validates code/media, publishes the real project asset and acknowledges
its ordinary persistence path before returning `{ assetId }`. Import retains the
native asset-type-specific history behavior. That ID is
readable in `project.getSnapshot().assets`. Session, installation, account and
write access are checked by the host. Plugin instance retirement cancels pending publication
and waits for its owned work. Rejected agent operations throw an `Error` in the plugin renderer. Source-provided
`code`, `status`, `path` and the real `cause` chain survive Electron transport,
so a panel can inspect them when handling a failed call. The host preserves the
source message and stack. Available fields depend on the source error.

For authored HTML/Remotion, read `{"material":"motionGraphicSource"}`. It is the
same runtime reference shipped with `create-motion-graphics`. HTML source uses one
module script with a default-exported `mount({ root, props, timeline, viewport })`
controller. Its `render` reconstructs the requested frame and `dispose` releases
owned resources. The source-preview tool returns native validation diagnostics.

Code and media imports keep native links to task source files. Editing those
files updates the linked project resource. To preserve an accepted revision while
refining a candidate, write the candidate to a new entry or directory. Task files
retain the worker's existing durable ownership through plugin removal.

Use `context.native.call("edit_item", input)` to place the published asset,
using the host's returned native input schema. The existing edit operation owns
asset placement, effect attachment, copying and ordinary Undo/Redo. Read the
current project or inspect the target before editing, and inspect the native
result after an ambiguous failure before retrying. Importing a resource and
placing it remain separate operations. Plugin APIs do not duplicate these
operations as dedicated insertion or arrangement methods.

## Composable project tools and structured task results

Feature-detect `context.tools` and read the running host's `tools` material.
A plugin can register a project-scoped tool with a local ID, description, JSON
Schema input and output, and `execute(input, { signal, taskId })`. Input schemas
must have an object root. JSON Schema constructs must be supported by the host's
Zod converter. Registration validates both schemas immediately. The fully
qualified ID is `<pluginId>/<localId>`.

`tools.list()` returns detached descriptors for active project providers.
`tools.subscribe(listener)` observes provider changes. `tools.call(id, input)`
validates input and canonical output and returns `{ value, content }`. The optional
`render(value)` supplies text, images or resource links for the model after output
validation. JSON values use the existing 512 KiB lossless JSON budget. Presentation
allows 20 blocks and 14 MiB of text/image data in total, with 2 MiB per text block.

Tools are explicitly exported services available to other trusted plugins in the
same project. A provider executes through its existing granted project APIs.
Its writes retain native validation, Undo and persistence. Writable calls to the
same tool are serialized. Set `readOnly: true` only for operations safe to run in
parallel. Use `signal` in asynchronous operations and await owned effects before
returning. Provider or caller retirement cancels calls and joins their completion.
A tool that ignores cancellation can delay retirement until it settles.

Start an independent task with `tools: [qualifiedId, ...]` to select exported tools.
The host persists the selected descriptors and verifies their contracts before
each invocation, including resumed tasks. A missing provider or changed contract
produces a tool error. The task can also use its scoped file tools. A task supports
32 selected tools and its serialized schema/configuration budget is 16,000
characters. Keep task contracts focused on the operation's needed fields.

Supply `outputSchema` for an object-shaped final result. The agent receives a
`submit_result` tool that validates this schema. A successful task publishes
`task.structuredResult` atomically with its completed status. A failed or cancelled
batch publishes no structured result. Continuation clears the previous result
and requires a fresh submission. Subscribe to task events or call `get(taskId)`
to render the validated result in the panel. Read generated text sources through
`readFile` and use their normal project/template owners to apply them.

## Project-owned plugin state

The public [storage contract](../../src/shared/plugins/plugin-storage-contract.ts)
applies to `project-edit/v1` as well as the earlier schemas. Request
`project.storage` in the manifest and feature-detect `context.storage`; hosts
without the native File owner do not provide it. This grant is separate from
`project.write`: saving a plugin's own state does not authorize timeline edits.

- `await storage.read()` returns `null` if no state exists, otherwise
  `{ sourceRevision, value }`. `value` is detached JSON owned by this plugin.
- `await storage.write({ expectedRevision, value })` returns the new revision
  only after ordinary project persistence acknowledges the write. Use `null`
  only after a successful read found no state; otherwise pass that read's exact
  revision. Conflicting writes reject instead of overwriting newer state.
- `storage.subscribe(listener)` observes its saved state, including host
  Undo/Redo, and returns an unsubscribe function. Instance teardown removes it.

State lives in a real retained native File asset reserved by `<pluginId>.json`,
with a host-owned source envelope. It participates in ordinary project history,
save/load, backup and resource ownership. Do not put workflow state in display
names, asset metadata, localStorage or source transcription fields. Read errors,
corrupt/newer envelopes and filename collisions preserve existing bytes; show
errors instead of silently replacing the state with an empty document.

Payloads must be lossless JSON: finite numbers, strings, booleans, null, dense
arrays and plain objects. The limits are 512 KiB, 32 nesting levels and 100,000
JSON nodes. Version the plugin-owned payload and handle supported versions
explicitly. Disable/removal retire code and subscriptions but preserve authored
state. Keep transient pointer/typing state in memory; persist deliberate saves
or coalesced checkpoints instead of one file revision for every pointer event.

The host does not define final-script policy, annotations, canvas document
structure or downstream invalidation. Those belong in the plugin's versioned
payload and code. Native token IDs are source identities; persist the selected
project/timeline/item occurrence alongside them. Timed asset `contentSha256`
is readable when present for source-change detection; do not invent content
identity when it is absent. Independent state writes and timeline edits are
separate native transactions, not one implicit transaction. Persist retry
identity before external/native publication and recover from intermediate state.
Opaque payloads containing native IDs currently have no `.chatcutpackage`
ID-remapping contract; do not claim cross-project portability for those payloads.

## Existing native template placement

On general `project-edit/v1` hosts, feature-detect `context.templates`. The
[public template contract](../../src/shared/plugins/template-contract.ts) and
[native field/schema declarations](../../src/shared/plugins/template-data.ts)
define its input/output. Template writes require `project.write`; they do not
require the older speech protocol or `timeline.arrange` grant.

`templates.getSnapshot()` returns `{ readVersion, projectId, frameRate,
timelines }`. Each row has native ID/name/composition dimensions, items with
ID/type/frame ranges/fades, assetId where present, and native Text
`text/fontFamily/fontSize/color`. Native pixel-effect references expose
ID/assetId/startFrame/durationFrames; audio effects expose ID/assetId. This is
read-only inspection of actual native fields, not the full style/animation
source and not a second canonical project. Paths and unlisted controls stay
closed; the native merge owner preserves them when copying.

After the user reviews the current native templates, call
`await templates.instantiate(input, { signal? })`. Input fields are:

- `readVersion`: the exact template snapshot version reviewed by the user.
- `timelineId`: existing destination timeline in this project.
- `requestId`: a stable UUID for this concrete accepted operation, persisted in
  plugin state before applying. Do not allocate a fresh UUID on each retry.
- `name`: a nonempty label of at most 100 characters for the native result marker.
- `placements`: 1–100 `{ templateTimelineId, startFrame, durationFrames, text? }`
  records. Ranges use project frames, with positive duration and nonnegative
  start. Source and destination must differ. `text` maps actual source Text item
  IDs to literal replacement strings, each at most 6,000 characters. It does not
  address captions or parse HTML. Omit legacy `speechReadVersion` in this schema.

One call uses the existing native template merge and project transaction owners,
creates independent editable content, leaves the source template intact, and
returns `{ markerId, alreadyApplied }`. The native marker binds plugin/request
identity to the exact concrete input. Retrying the same ID/input returns
`alreadyApplied: true` without duplication; reusing that ID with different
inputs rejects. The review version is excluded from the identity, so rereading
after an unrelated state change does not redefine the operation.

General template review invalidates on template/target/frame-rate changes,
source transcript changes and audio/video asset replacement or changes. Writes
to this plugin's own File state do not themselves invalidate it. In-flight
changes, retirement, insufficient permission, invalid ranges and cancellation
before publication reject without a partial placement. Resolution acknowledges
native project persistence. A cancellation after accepted publication does not
undo authored edits. The plugin owns final-script invalidation and determines
which current spoken occurrence/annotation maps to each placement; the host
performs no keyword selection, word timing conversion or style interpretation.

The request is bounded to 1 MiB and 1,000 copied native objects across all
placements. Templates with authored markers, caption documents or caption
tracks reject; use native Text/MG/effect/audio overlay templates for this
contract. Timed media must cover the requested duration. Unsupported sources
fail visibly rather than silently discarding unsupported content. Selecting a
flattened reference video does not extract its style; video interpretation or
AI generation is not provided by this API. Native Undo/Redo owns recovery,
including after disabling/removing the plugin.

## Project commands and user key bindings

Declare `ui.commands` in the package manifest to receive optional
`context.commands`. The running host's authoring inventory lists supported
capabilities. Older hosts reject packages declaring this new grant, so command
packages require a host that advertises `ui.commands`.
Commands belong to the current project-window instance. A command can open a
registered page or call the existing granted data APIs.

```ts
context.commands?.register({
  id: "open-board",
  title: "Open my board",
  defaultKeys: ["Mod + Shift + 9"],
  run() {
    context.ui?.openPanel?.("my-board");
  },
});
```

The host exposes this action in the existing shortcut settings. A button can
await `context.commands.execute("open-board")` to invoke the same callback.
Titles can be functions for caller-owned localization. Omitted `defaultKeys`
leaves the action available for the user to bind. Local IDs follow the existing
plugin ID syntax and are unique within an instance. The persisted action ID is
`plugin:<plugin-id>:<local-command-id>`, for example
`plugin:example.workflow:open-board`. The existing shortcut preference file,
recorder, conflicts, named presets and reset controls handle its bindings.

Keyboard dispatch observes the host's typing, focus and recording rules, and
plugin commands stay inactive while modal dialogs or open menus own input.
Repeated keydown events are ignored. Concurrent invocations of an asynchronous
command join its pending execution. A plugin default binding yields to a
matching registered host command. An explicitly saved override follows the
existing user-choice priority and conflict behavior. Existing reserved keys
remain unavailable as plugin defaults. Unsupported saved plugin-key syntax is
retained on disk and remains inactive until the running host understands it.

Unregistering, updating, disabling or removing a plugin retires its command
handles and removes its settings entries. Saved user bindings remain in the
ordinary preferences so re-enabling the same action restores them. In-flight
callbacks should observe `context.signal`; existing data handles reject late
publication after retirement. The `ui.commands` grant controls command
registration and invocation. Project writes still require their data grants.

Read `read_plugin_authoring({ material: "agentTasks" })` for the canonical task status and structured-result fields behind `PluginAgentTask`. The default inventory includes copyable request objects. Unknown request fields are rejected.
