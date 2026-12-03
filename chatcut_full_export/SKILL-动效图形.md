# 动效图形



---

## create-motion-graphics

---
name: create-motion-graphics
description: |
  Create or edit ChatCut Motion Graphics (动画/字卡/动效/MG转视频): repair, place or bake; explore styles/references, overlays/full-frame and TTS/voiceover. ChatCut first with a Remotion/HyperFrames/Manim opt-out; honor final framework and source-project/file-only choices. Import finished animation; generated footage: video-gen.
---

# Create Motion Graphics

## Choose the requested deliverable

Default to ChatCut Motion Graphics for animation and motion-graphics requests,
including named tools/frameworks. State the ChatCut route briefly with an opt-out;
respect the user's final framework/tool choice and source-only/no-project requirements.
For a native Remotion, HyperFrames or Manim deliverable, author and validate its
actual source/runtime. These frameworks are not interchangeable ChatCut runtimes;
never claim compatibility without testing it.

For a ChatCut asset, read the runtime references below, author in a persistent
project-owned workspace and import the entry with `push_asset`, `type:"motion-graphic"`.
Keep the source and relative supporting files for playback/export. Explain the chosen
route when useful; preserve the source and report actual progress if blocked.
A denied write does not authorize equivalent writes through another tool.

For a source-only task, deliver and validate the requested source without requiring
ChatCut setup or import. For integrating existing framework output, read
[Import an existing animation](references/import-existing-animation.md) and
[Source delivery](references/runtime-api.md#source-delivery). ChatCut's
`export format:"motion_graphic"` renders ProRes video; it does not export a native
framework source project. Claim runtime compatibility only after testing it.

The workflow below applies to ChatCut assets. For a native framework deliverable,
follow that framework's actual authoring and validation contracts.

Do not use `delegate_task` or `submit_motion_graphic` for ordinary MG assets or
revisions. Caption tweaks use `read_captions` / `edit_captions` and published
ordinary/animated presets, not separate MG assets. For a requested custom caption
treatment absent from that catalog or a custom-template revision, load
`caption-template-impl` and author/bind caption source directly in the main agent.
Follow its caption-specific creative workflow rather than the ordinary MG
style-picker and reference-browsing steps below.

## Target project and external hosts

Use the named/conversation project or an unambiguous active project. Otherwise
create a suitable new project for a ChatCut asset; ask only when the target has a
consequential ambiguity. Never silently select the most recent project or change
target because a window came forward. Use Desktop for local files and retain an
identified hosted project on its surface. Keep Desktop source under
`<projectPath>/workspace/<name>/` after import. File-only tasks need no project.

Local authoring, import and placement need no sign-in. For an account-backed
style/reference call, follow its typed `SIGN_IN_REQUIRED` next step; a
`signed_in` response starts no operation. If sign-in is declined or cancelled,
stop that account-backed call and ask for a described look or use already
accepted references. Do not repeatedly reopen sign-in. Missing ChatCut tools
route to `doctor`; continue available local authoring and other authorized work.

## Native processing inputs

For source cutouts, subject occlusion, depth, segmentation, landmarks, object/face tracking, camera motion or music beats, read [processing capabilities](references/processing-capabilities.md) before authoring. The live `push_asset.capabilities` parameter help lists the installed MG consumer's supported types and uses. Declare `capabilities:[{id,type,condition?}]` at import, then bind original source tracks and any required selection on the placed MG with `edit_item`. HTML reads `render(ctx)[id]`; Remotion reads `item[id]`. Use the current image/source mapping and a deterministic unavailable-result fallback. Caption templates declare the same inputs directly through `edit_captions style.template.capabilities`; use their focused caption workflow instead of importing an MG asset.

## Frame-rate-independent animation (required)

For Remotion animation, read both `useCurrentFrame()` and `fps` from
`useVideoConfig()`. A graphic that uses `useCurrentFrame()` without reading
config `fps` is invalid and must be rewritten before creation or update.
Reading `durationInFrames` alone is insufficient; do not hardcode a 30/60 fps
fallback. Static graphics that do not use `useCurrentFrame()` need no fps read.

Express delays, durations, easing, loops and exit timing in seconds. Normalize
with `const time = frame / fps`; when an API needs frames, use `seconds * fps`.
For example, replace `interpolate(frame, [0, 30], [0, 1])` with
`interpolate(time, [0, 1], [0, 1])`, or use `[0, fps]` as the frame range.
Pass the config `fps` to `spring`. Keep `frame / durationInFrames` for motion
intentionally tied to total progress. For HTML, use the supplied timeline time
in seconds rather than assuming a frame rate.

```jsx
const frame = useCurrentFrame();
const { fps, durationInFrames } = useVideoConfig();
const time = frame / fps;
const durationSeconds = durationInFrames / fps;
const enter = interpolate(time, [0.2, 0.7], [0, 1], {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
});
const exit = Math.min(1, Math.max(0, (durationSeconds - time) / 0.3));
```

Merely reading `fps` does not make hardcoded frame timing correct. At the same
elapsed second, 30fps and 60fps must produce the same animation state (allowing
for sample rounding), including entry, loops and exit. Check reused reference
code too. On a validation error, rewrite the timing; do not suppress the check.

## Start here

Choose the path before calling a creation or mutation tool:

- **Animation made elsewhere** — read [Import an existing animation](references/import-existing-animation.md).
- **Existing MG** — read [Revise an existing MG](references/revising-existing-mg.md)
  before choosing property, placement or source edits. Reuse accepted style and
  reference evidence for routine revisions.
- **New or substantially redesigned MG** — complete steps 1–3 below before
  writing source: establish the visual direction, browse instances and inspect
  the selected examples. An inferred style choice skips an unnecessary picker, not
  reference inspection. If no project style is selected, search instances by
  content or form.
- **Before writing source** — read [Runtime APIs](references/runtime-api.md) in
  full; for text or connected shapes, also read [JSX layout](references/jsx-layout.md)
  in full. Reuse references already read in this conversation when they still apply.

For a trusted standalone source file, run `chatcut preview-motion-graphic --describe`
to get the installed input schema. From the task folder, pass the request with
`chatcut preview-motion-graphic --args-file <request.json>`. Open the returned
PNGs and revise the source. To keep the result as an editable clip, use the
returned `pushAsset` arguments with the chosen project, then place the asset with
`edit_item`. For project media, processing, or final composition, use project
preview. If the command is unavailable, update the CLI and Desktop or use project
preview.

Finish with stored-state and visual evidence: after creating or updating an asset,
use `inspect_asset` to check its saved property schema/defaults. For an unplaced asset,
inspect its own rendered entry, settled and exit states when available; otherwise
report that verification limit. For a placed asset, inspect
composed frames and saved timeline placement. Tool acceptance alone does not show
what was saved or how it looks.

If `push_asset` returns `status: "reference_review_required"`, no asset was
created. Inspect the returned style spec and concrete examples, revise the local
source where needed, then retry `push_asset` with its entry `filePath`. The examples
are a starting point: search by content or form when they do not fit the graphic's
job. Do not treat a style cover or an instance title as an inspected design.

## Workflow

For new or substantially redesigned MGs, the workflow has five steps. First
understand the overall flow, then read each step's detailed requirements below
in full.

1. **Gather inputs** — inspect project state and target frames; establish the
   content, timing, role and output constraints.
2. **Choose or reuse the Design Style** — preserve the accepted visual direction,
   or choose a suitable direction from the brief and project; use a picker for
   a requested comparison or consequential unresolved choice.
3. **Inspect instances** — find examples that fit the content, starting with
   the chosen style and searching other styles when a needed form is missing.
   Read the selected instances' design descriptions in full and inspect their
   visuals to identify useful layout, typography and motion ideas.
4. **Author and create the MG** — plan the composition and media layers, then adapt the
   inspected examples to the current content and confirmed Design Style in
   HTML or Remotion source. Import the entry with `push_asset` and its editable
   property schema.
5. **Verify and place as requested** — inspect the asset's own render when unplaced,
   or its composed entry, settled state and exit when placed. Verify recurring
   forms before extending them across the edit.

## 1. Gather inputs

Inspect project state when the canvas, fps, current visual language or timeline
relationships are not already known. Inspect representative target frames as
well as the transcript: timing tells you when, while the frame determines form,
placement and background. Reuse decisions already made by the user or scenario
skill.

Identify only the inputs needed for this edit:

- **Placement**: start time, duration, target layer if known, and the target frame the graphic must compose with.
- **Role in the edit**: what job this Motion Graphic performs in the video.
- **Content**: exact text, numbers, media, or visual facts that must appear.
- **Timing**: whether internal motion should sync to speech, music, or a visual event.
- **Visual source**: user-provided style, project Design Style, brand colors/fonts, or an accepted existing Motion Graphic. When the user has provided or approved an image of a subject (character, product, logo, or photograph), use that image as an image asset in the Motion Graphic and display it with `<Img>`, cropping or masking as needed. Do not redraw it with shapes or code. If it cannot be used as is, tell the user before making a new version.
- **Editable fields**: which text, colors, numbers, booleans, image, or video values should become properties.

Ask only for missing high-leverage inputs that would materially change the result.

## 2. Choose or reuse the Design Style

Direction is the high-leverage choice — surfacing it before authoring is much
cheaper than reauthoring after.

Use step 1's inputs and follow the scenario skill's visual workflow when provided.
Routine edits preserve the graphic's existing design. When the task calls for
a new design, follow the style the user specifies for that graphic. When the
graphic has a project and no explicit style, check that project's current
selection before choosing a direction. Use `manage_design_style get` without a
`designStyleId` to read the applied style's spec and references. Reuse a
previously read spec when you know it is current.
If the lookup fails, the current style is unknown. Correct recoverable errors
and retry. If it remains unavailable, explain the gap and work from the brief
when possible. A confirmed empty selection leaves the direction open.
Keep the project selection unless the user asks to change it.

Reference results carry JSON in text content, followed by labeled image blocks;
`get` may prepend a spec summary. When calling tools from code, parse the JSON
text block and forward each image block with the host's image helper instead of
printing the whole result. Use returned `thumbnailUrl` values unchanged for
catalog previews and follow the host's `widget-forms` display contract.

**When the direction remains unspecified or the user requests a new direction,
follow these steps:**

- **Design thinking** — use the context to compare directions without overriding
  the user's stated style. Aim for a distinctive, production-grade and intentional
  result. Maximalist and restrained MGs can both work; the key is intentionality,
  not intensity. A minimal or refined direction still needs a named design
  language and clear intent. Plain/simple/basic is not a Direction.
  Use these considerations, not a fixed style menu:
  - **Purpose**: What does this MG convey? Who watches?
  - **Tone**: Consider specific flavors such as maximalist editorial, vintage newspaper front page, 80s 复古印刷, brutalist / raw, kinetic typography, playful / toy-like, refined / luxury, dark editorial, dark tech aesthetic, cinematic, hand-drawn, editorial pull-quote, NYT infographic, stamp badge, dashboard editorial, frosted glass card, brutally minimal, Apple keynote minimal, pitch deck minimal, etc. Use these as inspiration, not defaults.
  - **Constraints**: Target size for this MG asset, duration, no interaction, Design Style / brand spec (if provided), the video footage it overlays.
  - **Memory**: What is the one idea the viewer should remember after 3 seconds?
- **Find candidates** — gather candidates suited to the content from both sources:
  - **User styles** — inspect saved custom styles with `manage_design_style list`.
  - **Catalog styles** — determine the suitable category from the content's
    language (`cjk` for Chinese, Japanese or Korean; `western` for Western
    languages such as English, French or Italian), then pass it in
    `applicableLanguages` when calling `manage_design_style list_presets`.
    View the returned style collages, following continuation instructions to
    see all pages.
- **Choose or compare** — use the brief, footage and references to choose a
  coherent direction. Ask only for a requested comparison or consequential unresolved choice;
  when a picker helps, read `widget-forms` and show suitable previews with a short
  rationale. Resolve overlay versus full-frame from the edit when possible.
- **Apply a project style when requested** — use `manage_design_style apply` or
  `apply_preset` for the selected project style. Do not overwrite project-wide
  style merely to author one asset. Save palette, font plan, cover and reference
  sources when creating a requested custom style.

For both reused and newly selected styles, **use the confirmed spec**. Carry its
palette, written style guide, and approved `fonts` for each language/role into
the source, including font family, weight, and style. Use the actual brand
artwork when the graphic calls for it.
Confirm that the selected fonts load correctly and display all characters in
the current content. For missing fonts or requested typography changes, read
[Font matching](references/font-matching.md).

## 3. Inspect instances

For a new or substantially redesigned MG:

- **Identify useful forms** — use the content and target frames to decide which
  forms are useful; let reference previews refine those choices. Choose
  instances yourself unless the user asks to compare them. Find a fitting
  instance for each needed form; recurring components can reuse an inspected
  one.
- **Find instances** — use `browse_library`, following the chosen Design Style's
  instance lookup guidance:
  - **Within the style** — inspect related members for each needed form.
  - **Across styles** — if a needed form has no fitting member, remove style
    restrictions and style-name search terms, then search the whole instance
    library by content or form. If neither search finds a fit, work from the
    confirmed direction and state the limitation.
- **Inspect selected examples** — choose instances from the search-result cover
  collages, then read each selected instance's full design description and
  inspect its images.
  Follow the tool's continuation guidance; retry or report missing visual evidence.
  - **Visual design** — look at where text and images sit, how headings differ
    from body text, and how much space separates elements.
  - **Materials and composition** — distinguish example photos and copy to replace
    from reusable textures, backgrounds and other production materials. Read the
    instance's material list and usage notes for layer order, filter combinations
    and which media each filter affects.
  - **Motion** — when borrowing animation, compare the same design at different
    timestamps to see how elements enter, move and exit. A static image shows
    the visual appearance but does not reveal the animation sequence.
  - **Fidelity** — identify the details that make the reference recognizable:
    type hierarchy, line quality, material, layering and motion order. Carry
    those into the new content. A hand-drawn annotation needs its irregular
    stroke and reveal, not just a geometric oval; a photographed or textured
    field needs suitable media or material, not an unrelated flat gradient.
    If a required material is unavailable, find a suitable replacement or
    explain the change instead of silently dropping it.
  - **Code, templates and batches** — before borrowing code, reusing/extending
    components or planning a batch, read
    [Instance and template reuse](references/instance-and-template-reuse.md)
    completely. When borrowing code, inspect its implementation and saved
    editable properties; do not infer property defaults from JSX or preview images.

## 4. Author and create the MG

Implement the confirmed Design Style and inspected instance as a composed,
editable MG. Use the existing decisions from steps 1–3. Use the task's text,
numbers and facts; reference labels and data are examples, not additional content.

- **Adapt the design** — borrow useful layout, typography and motion ideas,
  adapting them to the current content, confirmed project fonts, palette,
  materials and target shot. Keep the visual language consistent across the
  video. Design the readable settled frame first, then animate into it. Choose
  how type, geometry, imagery or motion explains the content; do not add filler
  labels or a default wrapper. For a new/substantially redesigned talking-head
  overlay, a cross-style layout or a complex photo/graphic overlay, read
  [Overlay composition](references/overlay-composition.md) before authoring.
- **Honor the style's rules** — implement explicit typography, material and
  motion constraints literally: a hard-cut style must not acquire fades or
  springs. Add textures, glow, grain or other effects only when the confirmed
  style or the graphic's job calls for them; preserve expressive choices as
  well as restrained ones.
- **Choose the natural box and timing** — size an overlay around its full
  animated extent, not just the settled pose. Leave generous transparent padding
  for travel, peak zoom, spring overshoot, strokes, shadows and glows so they do
  not hit the asset edges. Start with roughly 15–20% breathing room around the
  graphics and increase it when the motion needs more; padding is not a substitute
  for checking the largest animated bounds. Keep the box content-sized rather
  than timeline-sized; use timeline dimensions for an intentional full-frame design.
  Match duration, reading time and internal beats to the intended timeline span.
  For speech-synced reveals, read actual transcript/word timestamps before
  authoring and convert them to offsets from the MG's timeline start. Do not
  estimate beats or use absolute timeline frames as local animation frames.
- **Set the background** — for MGs layered over footage or images, follow
  **No Cards / Transparent Background**:
  - Keep direct text/symbol overlays 100% transparent around their graphics;
    do not add generic floating cards, frosted-glass panels or enclosing borders.
  - Preserve intentional layouts, graphic shapes, frames and masks. Media
    windows and cutouts must remain transparent; surrounding graphics may be opaque.
  - Follow explicit user or confirmed style/reference requirements. An opaque
    fullscreen MG owns its background; do not add a fallback solid underneath.
- **Plan media composition when needed** — for photos, footage or other media,
  read [Media and MG composition](references/media-composition.md) before
  authoring. Keep ordinary production media and graphic layers separate;
  embed media when the visual mechanism requires internal rendering.
- **Build editable properties** — expose visible text, primary/accent colors,
  key numbers, font choices and requested controls. Declare stable, matching keys,
  labels, types and defaults; Remotion reads `item.props`, while HTML consumes
  resolved `props` in `mount`/`update`. Do not hardcode editable content.
  Media uses image/video properties containing
  current-project asset IDs; render it only when the value is present.
  Expose a `transparentBackground` boolean when adding a background surface.
- **Use supported fonts and layouts** — keep the confirmed fonts. When choosing
  or replacing a font, use the exact family name of a Google Fonts or project
  custom font in both JSX and the font property; do not depend on a
  machine-specific font.
  For text or connected shapes/symbols, read
  [JSX layout](references/jsx-layout.md) before implementing their layout.
- **Follow the runtime contract** — read [Runtime APIs](references/runtime-api.md)
  before selecting a runtime, libraries or authoring the entry. Choose the runtime
  per graphic: consider the scene structure, animation mechanism and library
  capabilities that simplify the intended design. One project may contain both
  HTML and Remotion assets; a shared visual language does not require one runtime.
  Do not add a library or mix runtimes just to demonstrate usage. HTML exports `mount`;
  Remotion supports JS/JSX and TS/TSX, imports, exports, and relative modules.
  Export exactly one entry component (default or named); supporting modules
  may export helpers. `Sequence`, `Series`, helper components and inline JSX
  expressions are supported. There is no required root tag or component name.
  Make animation deterministic at arbitrary frames, including seeking/export.
  Use Flux's native validation; do not apply Web-only renderer restrictions.
- **Create and inspect the asset** — pass the entry's absolute `filePath`,
  `type: "motion-graphic"`, dimensions and editable property schema to `push_asset`.
  Its `duration` is integer microseconds (3000000 is three seconds). Keep the
  entry and supporting files together; do not delete them after import.
  Use the natural box, name and description established above and follow the
  current tool schema for fields.
  Call `inspect_asset` with the returned `assetId` and verify the saved property
  keys, types and defaults. Creation adds it to the project library; timeline
  placement follows in step 5 when requested.

## 5. Verify and place as requested

For a library-only request, leave the asset in the media pool and inspect its
own rendered entry, settled and exit states when available. Report any visual
verification limit. The placement and composed-frame checks below apply only
when timeline placement was requested.

- **Place the asset** — use `edit_item` with the intended track, timing and
  rectangle, chosen from the subject, captions, visual weight and speech span
  of the actual shot. Do not default to a fixed safe-zone or use fullscreen to
  avoid solving overlay placement. Scale from the asset's natural aspect ratio;
  use full-frame bounds when the design calls for them. If timing changes
  materially, update the MG so entrance, hold and exit complete within the
  placed span rather than truncating unfinished animation.
- **Assemble the layers** — preserve source footage and speech timing unless
  the user requested a replacement edit; put a full-frame visual overlay above
  the footage. Place production media with its planned crop, order, effects
  and timing. A transparent MG's standalone preview omits those external
  layers. Re-read asset and timeline state after mutations.
- **Verify the composed frames** — use `preview_timeline` with the viewer view
  to inspect entry, settled state and exit,
  including the frames with the most visible text and the largest zoom or motion
  excursion. Check that graphics and effects retain breathing room at those
  extremes, unless edge cropping is intentional. Check readability at video
  scale, longer editable copy, clipping, animated bounds, captions when present,
  media crop and effect targets. Inspect nearby frames when a transient state
  could explain an apparent defect; a successful tool call is not verification.
  Report unavailable visual checks rather than claiming they passed.
- **Check all copy against the shot**: check every visible text role, including
  secondary signatures, bylines and labels, against the actual footage behind it
  at video scale. A readable headline does not establish that smaller copy is
  readable. Sample changing backgrounds across the placed span, not only the
  standalone transparent preview. Keep brand colors as decorative accents when
  they blend into the shot rather than requiring all copy to use the accent.
  For a contrast failure, use the smallest authorized property, placement or
  localized source correction through the existing-MG revision route; preserve
  the requested palette, subject/caption clearance and overlay transparency.
  Re-render and inspect the affected composed frames after the correction,
  checking saved defaults and per-item overrides rather than assuming the edit
  reached the visible instance.
- **Correct and reuse** — fix placement with timeline edits and internal design
  with JSX/properties. Diagnose invalid payloads or asset readiness before
  retrying. If position and size cannot integrate the graphic with the shot,
  change its form or timing, or omit it. For a batch, compare composed settled
  frames and verify each form in its own shot before extending it.

## Finish: land it, then say where

Import the deliverable once, reusing an asset/item already created in this
conversation for a revision. Place it only where the request points, without
moving unrelated clips; otherwise leave it in the media pool. Re-read saved
asset state. Inspect its own rendering when left in the media pool; inspect
composed entry, settled and exit frames and timeline state when placed.
Report the project, asset, editable Motion Graphic versus rendered video,
placement (track/times or media pool), and checks actually performed. Do not
claim import, editability, transparency or source compatibility from a file
on disk or a successful submission alone. Preserve any requested source output.

When editing is authorized, complete known in-scope legibility corrections and
verify the result before the final response. Listing an available fix as
"unfinished" is not a substitute for applying it. If permissions, unavailable
tools or unresolved user constraints block correction or verification, preserve
the work and report the specific blocker and unverified result. Respect
review-only and source-only constraints; this does not authorize extra edits or
timeline placement.

## Other workflows

- **Generated narration** — when pairing an MG with TTS, voiceover or narration,
  or retiming a narrated sequence, load `voice` and read its
  `references/video-sync.md` relative to the `voice` Skill’s directory before writing the
  script, generating audio, authoring the MG or changing timeline timing.
- **Existing MG changes** — read
  [Revise an existing MG](references/revising-existing-mg.md) before choosing
  the edit scope, tools and verification steps.
- **Convert to video** — read [Convert an MG to video](references/convert-to-video.md)
  before converting an MG into a reusable video asset.


### references/convert-to-video.md

# Convert an MG to Video

Use this workflow when the user wants an existing MG as a reusable transparent
video asset in the Desktop media pool. Desktop renders locally; follow the
`export` tool description for parameters and return data.

1. **Export the MG** — use `export` with the Motion Graphic format.
   Select the media-pool MG with `motionGraphicAssetId`, or an exact timeline
   instance with `motionGraphicItemId` to include its edits. The output is a
   transparent ProRes 4444 `.mov`; MG export requires ChatCut Pro.
2. **Wait for completion** — the tool returns `outputPath` and `taskId` after
   queuing the render. Wait on that render with `track_progress`, passing the
   returned `taskId` as its description explains, before importing; a
   returned path does not mean the file is ready.
3. **Import the video** — use `push_asset` with the completed `outputPath` to
   add the video to the local media pool.
4. **Place or replace** — use `edit_item` with the imported asset ID. When
   replacing an MG item, preserve its placement, start and duration; adjust
   playback rate if needed to keep the same timeline span. Verify transparency
   and the complete composition in the timeline viewer.

This workflow uses local export and import, not cloud render IDs or
`register_converted_video`.


### references/font-matching.md

# Font matching when a language plan is missing

Reuse approved, evidence-backed plans for ordinary MG work. Read this only for
new font curation or a requested typography adaptation.

1. Reuse an effect image in the accepted style and actual on-screen language.
   When creating a missing target, use that language: Chinese, Japanese, Korean
   or Western text. Do not infer CJK letterforms from English or constrain the
   target to a previously guessed font.
2. Search available fonts and compare real specimens using the SAME target
   words. Include kana for Japanese and Hangul for Korean; a Chinese specimen
   does not establish their appearance or coverage.
3. Record the target image, selected family, weight/italic/axes, source and
   remaining differences. Distinguish original vs approximate matches and
   candidate vs specimen-compared vs MG-rendered evidence. File availability
   or glyph coverage does not establish visual approval. An MG render is not
   required for specimen comparison.
4. Check coverage for the actual text and font availability in the rendering
   runtime. For a user-owned style, save the selected language, role, family,
   weight and style in its structured `fonts` plan; retain evidence and variable
   axes in the style guide. Preserve every needed language in mixed-language
   work. Do not overwrite the full `fontRecommendations` pool or edit a public
   catalog preset merely to record a project choice.

Reopen matching only when the current text or requested style needs it; do not
repeat concept generation and font search for every MG or adopt a different
font merely because a cross-style form reference uses it.


### references/import-existing-animation.md

# Import an existing animation

Import the completed deliverable into the task project at the most editable
level verified to work. Keep original source in the project workspace.

For Remotion source, read Runtime APIs first: use a composition entry rather
than its registration root, pass `item.props` to it, expose editable properties,
and use the composition's real width, height and duration. Only registered
modules resolve; fonts load by family name. Validate the actual entry through
`push_asset` with `type:"motion-graphic"`, inspect its saved properties and compare
composed frames with the original. An adapter is not proof of conversion.

For HTML/GSAP/canvas source, follow the HTML runtime contract and seek animation
from supplied timeline time rather than autonomous tickers. Lottie JSON needs a
supported wrapper, not a raw source import. Do not claim arbitrary animation
formats work without testing them.

If source cannot run faithfully, render with its original tool and import the
finished file after rendering succeeds. Use H.264 MP4 for opaque full-frame
pieces; for transparent overlays prefer ProRes 4444 MOV and verify alpha over
footage. Do not promise WebM/HEVC alpha or animated SVG/APNG support without a
verified composed result. Describe a rendered asset as video: its internal
text/layers are not editable in ChatCut. Offer the preserved source separately.

Import only the deliverable, never its folder, previews or earlier drafts.
Reuse the existing asset/item for a revision when supported; do not assume
`push_asset` deduplicates or that overwriting source automatically refreshes an
open project. Verify after each update and report any unresolved refresh.


### references/instance-and-template-reuse.md

# Instance and template reuse

Read this before borrowing implementation code, reusing components or planning
a batch. Select and inspect the instances through
[step 3 of the main skill](../SKILL.md#3-inspect-instances).

## Use the references when authoring

Read the selected instance's `code` together with its saved property schema
and defaults when borrowing its implementation. Use `templateInspection` or
`manage_template list_assets` for template properties; `get` reads metadata
only. Use the source in the [main skill's code workflow](../SKILL.md#4-author-and-create-the-mg)
while preserving the project style. Adapt the code and schema together, and
resolve embedded media to current-project assets as described in
[Media and MG composition](media-composition.md). A template asset ID or code
snapshot is not an editable asset in the current project.

When a result includes `codeFile`, its code and saved properties are already in
the workspace. To borrow that implementation, copy the file and rework the copy
for this graphic: its layout, content, timing and properties. Keep the type
treatment, materials and motion that make the reference recognizable; a version
retyped from memory usually loses them.

## Plan a related batch

Before authoring a batch, map each MG's viewer job, actual content, chosen form,
target shot, speech span, reading time and internal motion beats. Mark which
forms intentionally recur. An accepted direction defines the visual language;
it does not make one layout suitable for every moment.

For a new custom direction, create and check one composed result before
expanding it across the video. Reuse one asset with item-level properties only
when the viewer job, information structure and visual form recur. Use distinct
assets when those differ, while keeping typography, palette, materials and
motion coherent. A shared color or card treatment alone is not a reuse reason.

When the user asks for more variety, revisit the viewer jobs and visual
mechanisms before changing decoration. Compare composition, information
structure, material and motion across the batch. A different border, circle,
color or number size alone does not establish a new form. Inspect references
for the missing forms and preserve the confirmed visual language. Do not force
variety into intentionally recurring chapter markers or status components.

Before extending a component, review it in its actual shot at entry, full
readability and exit. Judge both its fit to the reference and whether its
visual mechanism explains the content; readable text alone is not sufficient.


### references/jsx-layout.md

# JSX layout

Read this before implementing text or connected shapes/symbols in an MG.

## Text layout

For text-bearing MGs, design the settled frame as a real layout before animating. Use flexbox or grid, `gap`, `padding`, `maxWidth`, `lineHeight`, and natural wrapping for related text blocks. Do not stack readable text with independent hardcoded `top` values unless the text is intentionally decorative or typographic art.

Editable text may become longer than the default. Reserve space for plausible longer copy, allow wrapping with `whiteSpace: "normal"` and `overflowWrap: "break-word"`, and reduce hierarchy, size, density, or change form when the content cannot fit cleanly.

Animated transforms do not affect layout. If text scales, pulses, slides, or staggers near other text, leave visual headroom for the largest animated state. Intentional overlap may be used for graphic layers, shadows, marks, or decorative typography; ordinary readable text must not collide.

Avoid forced `<br>` or manual line breaks for dynamic text unless each line is deliberately fixed. Prefer width-constrained wrapping.

For a Remotion entry, an exported component can use this shape. HTML entries
follow the lifecycle in [Runtime APIs](runtime-api.md) instead.

```javascript
import { useCurrentFrame, useVideoConfig } from "remotion";

export default function Component({ item }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const props = item.props || {};
  const accentColor = props.accentColor;

  const rootStyle = {
    position: "absolute",
    inset: 0,
    backgroundColor: "transparent",
  };

  return <div style={rootStyle}>{/* content */}</div>;
}
```

## Connected shapes

A character, illustration, or compound shape is one visual entity. A shared SVG
coordinate space and named anchors can keep connected parts aligned. Other
structures are valid when their parts stay aligned throughout the animation.

## Export-safe symbols

Never use Unicode arrows, triangles, emoji, dingbats, or icon-font glyphs as required visual elements (for example `→`, `➔`, `➜`, `▶`, or `➤`). Font availability can differ between preview and the target export renderer. Draw arrows and other symbols with CSS geometry or an inline SVG path/polygon. Keep an arrow shaft and tip in one SVG and one coordinate system. If using `<marker>`, define it in that SVG, give it a unique ID, and verify every `marker-start`/`marker-end` reference resolves. Do not rely on external SVG files, stylesheets, or fonts for critical visual content.

## Renderer fonts

Motion Graphics must use fonts available to ChatCut's renderer so preview and export stay consistent. Do not rely on machine-specific system fonts such as `STKaiti`, `PingFang SC`, `Microsoft YaHei`, `Arial`, `Helvetica`, `Comic Sans MS`, `system-ui`, `-apple-system`, or generic CSS families as the primary rendered font; availability differs between machines and may cause fallback.

When choosing or replacing a font, use the exact family name of a Google Fonts or project custom font as the `fontFamily` value and matching `font` property `defaultValue`. If a requested machine-specific font is not available, explain that consistent rendering cannot be guaranteed, choose a supported alternative with a similar feel, and use it unless the user explicitly accepts font fallback.


### references/media-composition.md

# Media and MG composition

Use this workflow when an MG includes or is composed with photos, footage or
other production media.

One reference instance may describe a complete composition made from several timeline items. It does not imply one self-contained MG asset. Keep reference screenshots, production materials, and current-project footage distinct.

Default to separate items when the design combines ordinary media with graphics:

- Reusable paper/texture/background: an image or video item behind the composition.
- Current-project photo, product image, or footage: its own media item. The agent selects/replaces, crops, positions, and applies supported effects to it; the user is not expected to assemble the layers manually.
- Typography, shapes, and animated decoration: transparent MG item(s). Split background decoration from foreground text when media must sit between them.

Plan layer order, target media rectangle, start/duration, and entrance timing before authoring. State in the code scope which layers already exist outside the MG, so the reference's photo or paper is not generated again. Apply black-and-white/color/grain to the intended media item rather than accidentally affecting foreground text. Verify effect support on the actual playback/export surface; splitting layers does not by itself prove Web/Desktop parity.

1. Reuse assets from `browse_assets` in the **current project**. Import only production files needed in the output into the Media Pool. Use `push_asset` for Desktop local files; follow the current tool contract for other sources. Registering project media does not publish it to the public resource library.
2. Place normal production media through `edit_item`, using the returned current-project asset IDs. The agent handles replacing example people, copy, and data with the current task's content. Do not use the reference's complete effect screenshot as a background.
3. Embed media inside an MG only when its visual mechanism needs it, such as image-filled lettering or a tightly synchronized internal mask that available timeline tools cannot express. For this exception, bind `image` / `video` property defaults and overrides to **full current-project asset IDs**, never URLs, local paths, or reference-library IDs. Read via `item.props`, guard empty values, and let the runtime resolve the source. Declaring an image property does not import the file.

Library `hero` / `motion` images are study inputs and need no project import merely to be viewed. Missing production files must be reported or replaced with suitable available materials; never silently omit a required layer.

## Text behind a speaker

Prefer inverse body coverage on the graphics: render the original video once,
erase the body-covered pixels from a transparent behind-text group, and draw
front text normally. Feather the body matte rather than repainting the speaker
with several independently playing videos; those clocks can drift in playback.
Face tracking can anchor words but cannot replace a body silhouette.

Desktop does not install the Web `body_outline_v1` reader. Use this technique
only with frame-matched matte/contour data available through the active runtime
or a supported prepared matte workflow; do not invent a tracking hook or injected
mask texture. Map the source crop, rotation and MG-local geometry once. If no
supported matte path exists, report the missing capability and use ordinary
foreground typography. Verify movement on both sides of cuts, forward/backward
seeking and export; a paused preview alone cannot establish alignment.

## Verify media

Inspect the complete timeline composition for crop, effect targets, layer order
and timing. For intentionally embedded media, a correct thumbnail is not enough:
check registration, ID binding and byte readiness when dependencies disappear.
Report missing production layers instead of silently dropping them.


### references/overlay-composition.md

# Adapt an overlay reference to the shot

Use the instance selected in [step 3](../SKILL.md#3-inspect-instances).
The search-result collage compares several instances; each selected instance
represents one design. Inspect that design's hero, not the whole search grid.
Read source context if its relationship with footage is unclear. Reference
photos can stand for current A-roll; their subjects and positions do not
determine the current shot's framing.

Carry useful hierarchy, alignment, spacing, proportions and reveal structure
into the actual content. A color swatch or an adjective alone is insufficient.
Use the confirmed project fonts, palette and materials, including when borrowing
a form from another style. An instance's typography/effect notes explain its
construction; membership in one pack does not make all examples visually identical.
Avoid adding generic panels, shadows or decoration absent from the chosen style.

Follow the background and transparency requirements in [step 4](../SKILL.md#4-author-and-create-the-mg).

For Chinese or longer copy, adjust widths and line breaks while preserving
hierarchy. Keep quotes accurate and replace example faces, logos, facts and
attributions with current content. Keep ordinary footage/backgrounds and MG
layers separate as described in the main skill. Use the inspected images while
writing JSX; an ID, URL or text description alone does not replace the visual input.

Review the complete timeline at entrance, the settled frame with most content,
and exit when relevant. Compare structure with the instance and appearance with
the fixed project style. Check subject/subtitle overlap, reading time, media crop,
spacing and legibility at viewing size. Adjust placement for composition problems
and the graphic for internal design problems. Report missing references or
unavailable visual checks rather than claiming they were inspected.


### references/processing-capabilities.md

# Motion Graphic native processing inputs

Use named native processing declarations when Motion Graphics or caption templates need source cutouts, depth, segmentation, landmarks, object/face tracking, camera motion or audio beats. HTML and Remotion share these inputs. Flux owns model preparation, processing, caching and source-time sampling; no separate analysis scheduler is needed.

Read the live tool parameter help for the installed consumer's supported types: `push_asset.capabilities` for assets, or `edit_captions.json` for caption templates. The list comes from the installed Flux runtime, not this guide. Use only admitted types. A capability available to Pixel Effects or source processing is not automatically admitted for MG/captions.

```json
{
  "filePath": "/absolute/project.chatcutproject/assets/motion-graphic/follow/entry.html",
  "type": "motion-graphic",
  "name": "Source Follow",
  "width": 1920,
  "height": 1080,
  "duration": 3000000,
  "properties": [],
  "capabilities": [{ "id": "subject", "type": "face-tracking" }]
}
```

The chosen `id`, not the capability type, names the runtime result. HTML reads `render(ctx)` → `ctx.subject`; Remotion reads the root component's `item.subject`. `item.props` remains editable property values. Declare every dependency at import so validation, preparation, playback, capture and export see the same demands. `processingCapabilities:string[]` is obsolete. IDs must be unique JavaScript identifiers and must not collide with runtime fields. An optional `condition` is a boolean expression over declared static property keys; condition properties cannot be animated.

## Bind original sources

For a confirmed person or custom target, declare `{id:"subject",type:"camera-tracking"}` and bind `{id:"subject",trackId,selection}` on the MG Item. Reuse a confirmed camera-follow effect's `propertyOverrides.selection`, or obtain a seed from target discovery. It contains `contentSha256`, exact source `timestamp` and either `part` plus `personId`, or `part:"custom"` plus `rect`. Use `ctx.subject.rect` (HTML) or `item.subject.rect` (Remotion) with `sourceToViewport`. Hide the graphic when the rectangle is null. This is the selected target's trajectory, independently of the global camera-motion capability.

Place the MG above compatible original footage, or select a source track explicitly for each dependency:

```text
edit_item({adds:[{type:"motion-graphic",assetId:"<mg-asset-id>",trackId:"<overlay-track-id>",startFrame:0,durationFrames:90,capabilities:[{id:"subject",trackId:"<video-track-id>"}]}]})
```

The asset holds declarations `{id,type,condition?}`; the placed Item holds source bindings `{id,trackId?}`. Source binding never belongs in `processing`, which configures Video/Audio source treatments. An update's `capabilities` array replaces all instance bindings, so preserve sibling entries; `[]` restores automatic selection, and omission preserves bindings. An explicit track with no compatible active clip gives unavailable results. Automatic selection scans the MG track and lower tracks for each capability independently. No inference runs on the rendered MG itself. Importing an asset without a placed consumer does not start source analysis.

The source clock follows placement, source trim, speed and cuts. Geometry is normalized to the display-oriented original source; map it through that source clip's crop and composition placement. The MG's canvas coordinates are not source coordinates. Analysis is independent of preceding Effect warps. Do not cache a previous subject or invent a trajectory during unavailable samples.

## Consume current results

| Type                  | Use and current result at the declared ID                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `portrait-matte`      | Person cutout / captions behind a presenter: `matteImage`, `matteWidth`, `matteHeight`                                         |
| `smart-object-matte`  | Selected-object cutout: the same matte fields; requires a confirmed source-bound seed                                          |
| `depth-matte`         | Depth-aware layers: `depthImage`, `depthWidth`, `depthHeight`; packed relative depth, not alpha                                |
| `person-segmentation` | Person category masks: `analysisImage`, `maskRects`, observation dimensions/timestamp                                          |
| `hair-segmentation`   | Hair masks: the same probability-atlas fields                                                                                  |
| `object-tracking`     | Follow a selected object: `{rect}` in source UV, or `rect:null` when lost; requires a seed rectangle                           |
| `planar-tracking`     | Perspective placement on a selected Video/GIF plane: `status`, `quad`, row-major 3×3 `homography`, `score`, `targetId`         |
| `face-tracking`       | Fast face-follow graphics: `{faces}` with normalized bounds, confidence, trajectory ID and five named keypoints                |
| `face-analysis`       | Dense facial geometry: `{landmarks,matrices,width,height,timestamp}`                                                           |
| `pose-analysis`       | Pose-driven graphics: `{landmarks,worldLandmarks,width,height,timestamp}`                                                      |
| `hand-analysis`       | Hand-driven graphics: the same landmark fields plus `handedness`                                                               |
| `beauty-analysis`     | Appearance observations: nullable `faces`, each with `id` and 106 normalized `[x,y]` points; optional atlas data               |
| `body-analysis`       | Appearance observations: nullable `bodies`, each with `id` and 18 `[x,y,confidence]` points; optional atlas data               |
| `camera-motion`       | Scene-locked graphics: `{pose,observation}`; `pose.transform` maps a scene point's identity-frame UV to its current UV (below) |
| `beat-tracking`       | Beat-synchronized graphics: `null` or `{beats:[{beat,timestamp}]}` in integer microseconds of the consumer clock               |

`landmarks` groups use `[x,y,z,visibility,presence]`; world landmarks use metres. Face matrices are column-major 4×4 metric camera transforms. Do not treat these as the five named keypoints from Face Tracking or the 106 points from Beauty.

When the live catalog lists `planar-tracking`, declare a named input such as `{id:"surface",type:"planar-tracking"}`. Users click the surface's four corners on the source frame in the Inspector. In `edit_item`, the same binding takes `{id,trackId?,selection:{contentSha256,timestamp,quad,sampleRate?}}`: read a source frame with `inspect_asset` `sourceTimes`, pass that source time in microseconds (snapped to the decoded frame) and the four corners as normalized upright `{x,y}` on that frame, in any order. Tracking runs forward from that selection time and has no data before it, so pick the earliest frame where all four corners are visible; a late seed leaves the earlier frames untracked. `inspect_item` `sourceInputProcessing` reports the tracking status. Preserve other bindings when replacing the array.

Draw the label only while `ctx.surface.status === "tracking"` (Remotion uses `item.surface`). `ctx.surface.quad` is the surface's current corners in source UV; map each through `ctx.surface.sourceToViewport` (it lives on the input, not on `ctx`) to get viewport pixels, or apply the row-major `homography` to your own seed-UV points. The seed and cached observations belong to the source; a short missing interval can recover, and a lost track needs a new seed. A minimal HTML label pinned to the surface:

```js
// Unit square -> quad (Heckbert); returns a CSS matrix3d for a w×h element.
function pin(q, w, h) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2,
    dy2 = y3 - y2,
    dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det,
    k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1,
    b = x3 - x0 + k * x3,
    d = y1 - y0 + g * y1,
    e = y3 - y0 + k * y3;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${x0},${y0},0,1)`;
}
export default function mount({ root }) {
  const label = root.querySelector(".label"); // width 800px, height 450px, transform-origin 0 0
  return {
    render(ctx) {
      const s = ctx.surface,
        m = s?.sourceToViewport;
      const pinned = s?.status === "tracking" && s.quad && m;
      label.style.visibility = pinned ? "visible" : "hidden"; // not `hidden`: CSS display overrides it
      if (!pinned) return;
      const q = s.quad.flatMap(({ x, y }) => [
        m[0] * x + m[2] * y + m[4],
        m[1] * x + m[3] * y + m[5],
      ]);
      label.style.transform = pin(q, 800, 450);
    },
    dispose() {},
  };
}
```

For HTML, reconstruct each frame from the current result:

```js
export default function mount({ root }) {
  const marker = root.querySelector(".marker");
  return {
    render(ctx) {
      const face = ctx.subject?.faces?.[0];
      marker.hidden = !face;
      if (!face) return;
      const { leftEye, rightEye } = face.keypoints;
      marker.style.left = `${(leftEye.x + rightEye.x) * 50}%`;
      marker.style.top = `${(leftEye.y + rightEye.y) * 50}%`;
    },
    dispose() {},
  };
}
```

This example assumes the source fills the same viewport. For Remotion, read `const faces = item.subject?.faces` inside the root and return a deterministic empty/fallback graphic when unavailable. Select a subject consistently, handle empty arrays, and check body-point confidence. Keep animation tied to supplied frame/time and avoid playback-history state. A disabled declaration supplies the runtime's unavailable result; an undeclared namespace is absent. Successful empty analysis is distinct from unavailable analysis.

Beauty's 106 landmarks differ from Face Tracking's five keypoints. Flux derives another 88 auxiliary facial points through its geometry helper; raw `extra` is not that derived array. Plain custom Beauty/Body declarations request base detection. Optional skin/retouch/blemish/flow/fitting outputs remain nullable or empty and are not guaranteed by base detection. Built-in appearance settings determine extra model demands; there are no general `skin`/`retouch`/`fitting` switches in `push_asset.capabilities`. MG tracking does not enable the clip's Beauty controls.

## Lock a graphic to the scene with camera-motion

`pose.transform` `[a,b,c,d,e,f]` moves a scene point from its source UV on the identity frame to where it appears now: `u'=a*u+b*v+c`, `v'=d*u+e*v+f`, with UV from the source's top-left corner. It describes the picture, not the camera: when the camera pans right, scene points move left and `c` decreases. `translation` is only `(c,f)`; scale and rotation act about the top-left corner, so a centred 1.6× zoom with no pan already gives `c≈-0.30`. Map the anchor through the whole transform, then size and rotate the graphic by `pose.scale` and `pose.rotationRadians` (screen-space). `observation` is the same mapping from the previous analysed frame.

The identity frame is the first frame of the continuously analysed source range. For a clip that plays its source from the beginning it is the clip's first frame. On a trimmed clip, an earlier analysis of the same media (a wider placement, a probe or stabilization) can move it before the visible range, so the same timeline renders the graphic offset; render the first frame to check. A frame without usable evidence returns a null `pose` and the next stretch restarts at identity, so hide the graphic while `pose` is null.

```html
<div
  class="title"
  style="position:absolute;left:0;top:0;font:900 160px sans-serif;color:#fff"
>
  出发
</div>
<script type="module">
  const ANCHOR = { u: 0.5, v: 0.45 }; // title centre in source UV on the identity frame
  export default function mount({ root }) {
    const title = root.querySelector(".title");
    return {
      render(ctx) {
        const pose = ctx.cam?.pose; // declared as {id:"cam",type:"camera-motion"}
        const m = ctx.cam?.sourceToViewport;
        title.hidden = !pose || !m;
        if (title.hidden) return;
        const [a, b, c, d, e, f] = pose.transform;
        const u = a * ANCHOR.u + b * ANCHOR.v + c;
        const v = d * ANCHOR.u + e * ANCHOR.v + f;
        const x = m[0] * u + m[2] * v + m[4];
        const y = m[1] * u + m[3] * v + m[5];
        title.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${pose.rotationRadians}rad) scale(${pose.scale})`;
      },
      dispose() {},
    };
  }
</script>
```

Camera Motion fits one global 2D similarity to the whole frame (measured 2026-11-14). Pans and zooms of a flat or distant scene stay within 1–4 px over several seconds. It cannot represent parallax: when the camera moves around nearby objects, near and far points move differently and a locked graphic drifts by tens of pixels within a second; `pose.confidence` dropped to about 0.2–0.7 on such a shot, versus 0.8 or more on a clean one. A textured foreground that moves with the camera and covers about half the frame or more takes over the estimate while confidence stays high; a foreground covering up to about a third of the frame did not. To attach a graphic to one surface (wall, floor, sign), use `planar-tracking`, which is anchored to its seed frame. Combine with `portrait-matte` to put the person in front.

## Caption templates: declare in edit_captions

For a custom caption treatment, author or revise project-owned source with the caption-template workflow. Bind it with one `edit_captions` call; declarations and source bindings travel together in `style.template.capabilities`. No `push_asset`, published catalog ID or user-provided example is required.

```json
{
  "action": "set_track_style",
  "json": "{\"trackId\":\"<caption-track-id>\",\"revision\":\"<read_captions revision>\",\"mode\":\"merge\",\"style\":{\"template\":{\"path\":\"/absolute/project/workspace/caption.jsx\",\"runtime\":\"remotion\",\"capabilities\":[{\"id\":\"portrait\",\"type\":\"portrait-matte\"}]}}}"
}
```

Use `set_card_style` only for an intentional Card exception; item-wide `style` applies the same binding to all captions. Caption declarations accept `{id,type,trackId?,enabled?,selection?}` without `condition`. Omitted `enabled` means true. Omit the capability's `trackId` for automatic original-media selection across visible source tracks; an explicit value selects a media Track, not the caption Track identified by the outer `trackId`. The usual unambiguous ID prefixes returned by tools are accepted and resolved before persistence. Each declaration resolves independently. Captions still receive actual words/timings through `caption_v1` or HTML's caption properties.

A declaration requests an input; authored source consumes it to produce the visual treatment. For text behind a presenter, draw the actual caption into an owned Canvas, then erase only the current portrait's alpha. Declaring `portrait-matte` alone does not restyle ordinary captions. The Agent authors this source as part of fulfilling the request; it must not ask the user to provide implementation code.

```js
function erasePortrait(context, portrait) {
  const matrix = portrait?.sourceToViewport;
  const crop = portrait?.sourceCrop;
  if (
    !portrait?.matteImage ||
    !Array.isArray(matrix) ||
    matrix.length !== 6 ||
    !matrix.every(Number.isFinite) ||
    !Array.isArray(crop) ||
    crop.length !== 4 ||
    !crop.every(Number.isFinite)
  )
    return;
  context.save();
  context.globalAlpha = 1;
  context.globalCompositeOperation = "destination-out";
  context.setTransform(...matrix);
  context.beginPath();
  context.rect(crop[0], crop[1], crop[2] - crop[0], crop[3] - crop[1]);
  context.clip();
  context.drawImage(portrait.matteImage, 0, 0, 1, 1);
  context.restore();
}
```

Call this after drawing each frame's text, using `item.portrait` in Remotion or `ctx.portrait` in HTML. When its image is unavailable, the current text remains in front. An owned inverse CSS mask can preserve a DOM text layout instead. Keep any derived Canvas/mask/texture under the controller's normal disposal; never mutate borrowed native image elements.

To cancel a template at the target scope, use `style:{template:null}`. To keep its typography and only disable analysis, preserve the binding and set that declaration's `enabled:false`; source must render its unavailable-input fallback. Re-enable it or reapply the binding to reuse completed cached results. Absent `template` inherits from the parent; `template:null` stops inheritance, and an omitted field in a merge preserves the old override. The template, including all declarations, inherits atomically Item → Track → Card.

## Source mapping, image formats and selections

Every non-audio MG/caption input also supplies nullable `sourceItemId`, `sourceTimestamp`, `sourceCrop` and `sourceToViewport`. The timestamp is microseconds in the original source; trim, speed, cuts and seeking are resolved by Flux. `sourceToViewport:[a,b,c,d,e,f]` maps complete oriented source UV to local viewport pixels as `(a*u+c*v+e,b*u+d*v+f)`. Clip to `sourceCrop:[left,top,right,bottom]`; do not stretch a matte directly into a caption box. Remotion's local viewport is `item.width` × `item.height`, which may differ from `useVideoConfig()` composition dimensions. The native mapping accounts for source/Card affine placement and crop, not arbitrary preceding warps or other composited Items.

Matte images contain premultiplied white with foreground alpha, including a successful all-zero mask. Depth images are opaque packed data: R is the high byte and G the low byte of 16-bit relative depth. Segmentation uses an opaque probability atlas: each `maskRects` entry identifies a category plane in pixel coordinates; its red channel is probability. Using opaque depth/atlas alpha as a subject mask would erase the whole caption.

Image handles are valid for the current invocation only. Read the fresh image/mapping on every frame, never persist handles or reuse a previous sample when missing. `null` observations mean unavailable; empty arrays or a zero mask can be successful analysis. While native preparation is pending, Preview can hold its last complete composition; once a missing result is confirmed, authored fallback must be deterministic. Completion invalidates frames automatically. Capture/export wait for required processing and report required-result failures; Preview fallback is not export-success evidence.

Object Tracking selection is `{rect:{x,y,width,height},timestamp,contentSha256}`; rectangle coordinates are normalized to the full oriented source and timestamp is source microseconds. Smart Object selection retains `{id,itemId,assetId,contentSha256,sourceIn,timestamp,point,points?}` from the confirmed source seed; points use normalized `x,y` and optional `positive,step`. Preserve the exact returned source IDs, hash and seed after source inspection/selection; never invent them. Smart Object remains bound to that source Item, even if another Item reuses its Asset. A missing or mismatched seed is unavailable/rejected, not permission to choose an arbitrary object. Explicit source selection with no compatible active media never falls back to another Track.

## Validation and evidence

Import validation receives unavailable synthetic results and checks fallback execution, not source analysis. After a successful import, inspect the asset to verify declarations, place it on compatible media, and inspect its source bindings. Verify native processing progress or a job start with the consumer ID and capability ID before claiming the dependency runs. Preview representative frames and backward seeks when visual quality is requested. A successful `push_asset` or `edit_item` response alone proves neither processing readiness nor output quality.


### references/revising-existing-mg.md

# Patch An Existing Asset

For property, placement or localized source changes, reuse the accepted style
and references; no new style selection or catalog scan is needed.

Asset code and defaults are shared by all items that reference that asset.
Item property overrides and source references belong to one placed item.
On Desktop, an edited local copy can be imported as a distinct asset with `push_asset`; changing
one Motion Graphic item's `assetId` with `edit_item` leaves other references on
the original source. Local code editing/importing is separate from image, video,
music and voice generation jobs.

Route an existing-MG change before choosing tools:

1. Position, size, timing, crop, or layer order of one placed instance: use `edit_item`. Do not read source code.
2. Text, color, font, media, boolean, or numeric value already exposed by the asset schema: use `edit_item propertyOverrides` for one instance or `edit_asset propertyDefaults` for the asset default. Do not read source code.
3. Internal animation, easing, layout, element order, or a new editable property: use the Desktop workspace-file workflow below.
4. A fundamentally different visual mechanism, information structure, or overall design: create a new direct-authored asset rather than forcing the old structure to fit.

For a linked multi-file MG whose source you are already editing, keep the entry
and relative module layout together, edit those files in place, and verify the
linked asset on the timeline. Submitting a copied entry alone does not copy its
siblings. Use the following workspace-copy workflow for single-file assets.

Desktop workspace-file workflow for updating the shared asset:

1. Call `inspect_asset` with the MG `assetId` and `includeCodeFile:true`. It materializes the source in the active Desktop agent workspace and returns its path, revision, byte size, and property schema without putting source in the tool result.
2. Read the returned path once, then use native `Edit` for the smallest localized source change while preserving unrelated behavior, property keys, and timeline timing.
3. Call `edit_asset` with `action=update`, the same `assetId`, `codeFile`, and the returned revision as `expectedRevision`. Do not put the full source in `json.code`; ChatCut Desktop reads the workspace file directly and rejects a stale managed revision. This adapter reads one file; sibling modules need a source-set-aware submission path or a self-contained module.
4. If the source has changed since inspection, materialize it again and reapply the localized change instead of overwriting newer edits.
5. Re-read asset state and use `preview_timeline` with the viewer view for entry, settled state, and exit before claiming the visual change is complete.

When exposing a new editable value, update its code and property schema in the
same call; preserve existing keys and defaults, and migrate item overrides if
a key must change. A per-item override cannot introduce a schema key. Expose
missing text/font/color/transparency controls instead of hardcoding them.

When replacing an MG on the timeline, keep the previously accepted asset
in the media pool unless the user requested cleanup.


### references/runtime-api.md

# Desktop Motion Graphic runtime APIs

## Frame-rate-independent animation (required)

For Remotion animation, read both `useCurrentFrame()` and `fps` from
`useVideoConfig()`. A graphic that uses `useCurrentFrame()` without reading
config `fps` is invalid and must be rewritten before creation or update.
Reading `durationInFrames` alone is insufficient; do not hardcode a 30/60 fps
fallback. Static graphics that do not use `useCurrentFrame()` need no fps read.

Express delays, durations, easing, loops and exit timing in seconds. Normalize
with `const time = frame / fps`; when an API needs frames, use `seconds * fps`.
For example, replace `interpolate(frame, [0, 30], [0, 1])` with
`interpolate(time, [0, 1], [0, 1])`, or use `[0, fps]` as the frame range.
Pass the config `fps` to `spring`. Keep `frame / durationInFrames` for motion
intentionally tied to total progress. For HTML, use the supplied timeline time
in seconds rather than assuming a frame rate.

```jsx
const frame = useCurrentFrame();
const { fps, durationInFrames } = useVideoConfig();
const time = frame / fps;
const durationSeconds = durationInFrames / fps;
const enter = interpolate(time, [0.2, 0.7], [0, 1], {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
});
const exit = Math.min(1, Math.max(0, (durationSeconds - time) / 0.3));
```

Merely reading `fps` does not make hardcoded frame timing correct. At the same
elapsed second, 30fps and 60fps must produce the same animation state (allowing
for sample rounding), including entry, loops and exit. Check reused reference
code too. On a validation error, rewrite the timing; do not suppress the check.

## Choosing a runtime

The entry determines the runtime: `.html` uses HTML; `.js`, `.jsx`, `.ts` or `.tsx` uses Remotion. Both support editable properties, timeline seeking, native preview and export. Choose for the scene structure and revision needs, not a presumed quality ranking.

- **Remotion:** declarative React composition, reusable components, SVG and frame-derived layouts. Its familiar component model can make text/layout sequences and parameterized diagrams easier to revise.
- **HTML:** direct DOM/SVG/Canvas composition and imperative library lifecycles. Consider it for D3 graphics, p5 drawing, Three.js scenes or GSAP choreography. HTML can also be an excellent choice for typography; Remotion can also draw complex graphics.

### Available library capabilities

Choose a library for the work it simplifies, not as a quality requirement. These modules are registered by Flux's V8 runtimes; no npm install or CDN script is needed. A simple composition may need none of them.

| Creative/implementation need                 | Remotion imports                                                                           | HTML imports                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Reusable geometric shapes and SVG paths      | `@remotion/shapes`, `@remotion/paths` for geometry, path measurement, drawing and morphing | `d3` for generated geometry; `gsap/DrawSVGPlugin`, `gsap/MorphSVGPlugin` for SVG choreography        |
| Data-driven diagrams and charts              | `d3` for scales, layouts and path data rendered through React/SVG                          | `d3` for DOM/SVG data binding and layouts                                                            |
| Text fitting and responsive composition      | `@remotion/layout-utils`, `@remotion/rounded-text-box`                                     | DOM/SVG layout and measurement                                                                       |
| Coordinated motion                           | `@remotion/animation-utils`, `@remotion/gsap`, `@remotion/motion-blur`                     | `gsap` and its registered SVG plugins                                                                |
| Procedural drawing and variation             | `@remotion/noise`, `p5`, `roughjs`, `paper`                                                | `p5`, `roughjs`, `paper`, `pixi.js`                                                                  |
| 3D geometry, materials, lighting and cameras | No registered Three.js import                                                              | `three`, `three/tsl`, `three/webgpu`, `three-bvh-csg`, `three-mesh-bvh` and selected Three.js addons |
| Existing Lottie animation data               | `@remotion/lottie`, `lottie-web`                                                           | `lottie-web`                                                                                         |
| Mathematical and chemical notation           | Registered MathJax TeX/MathML-to-SVG modules                                               | The same registered MathJax modules                                                                  |

For example, compare data with D3 scales instead of maintaining unrelated bar widths; use path utilities for an evolving contour instead of hand-writing intermediate paths. Choose HTML when an imperative scene or drawing library makes the composition and revisions simpler. D3 and p5 are available in both runtimes, so their use alone does not determine the runtime. Library availability does not imply that every upstream API or renderer backend works in Flux: validate the actual technique.

Only registered bare specifiers resolve. Import D3 from `d3`, not an assumed `d3-*` subpackage; Remotion's `@remotion/gsap` does not imply that raw `gsap` is registered there. HTML's selected Three.js addons include `GLTFLoader`, `SVGLoader`, `FontLoader`, `TextGeometry`; `OrbitControls` is **not** registered. Check a specific addon with native validation rather than assuming the whole upstream addons tree is available.

Keep local helpers beside the entry. The runtime does not install packages during rendering; remote module imports and stylesheets are unavailable. Do not assume Node APIs, external network access or arbitrary npm packages. A missing specifier is an import-availability problem, not evidence that the entire visual technique is unsupported.

Verified HTML import forms include `import * as THREE from "three"`,
`import * as d3 from "d3"`, and `import { gsap } from "gsap"`.
Use the named GSAP export: neither the module namespace nor a default import
is the GSAP animation object in this runtime.

## Additional drawing, animation and notation modules

- **Paper.js (`paper`, both runtimes):** vector paths, curves, path operations and geometric construction. Use an owned PaperScope and canvas when drawing, or feed computed geometry into the composition. Disable independent playback and reconstruct the requested frame.
- **Lottie:** Remotion registers both `@remotion/lottie` and `lottie-web`; HTML registers `lottie-web`. Use available animation data when it fits the brief. For imperative Lottie playback, disable autoplay, seek from the supplied frame/time, wait for setup, and destroy the instance on disposal. A registered import does not guarantee every upstream rendering mode; validate the native result.
- **MathJax (both runtimes):** compose actual mathematical or chemical notation as SVG rather than approximating it with plain text. Registered entry specifiers include `@mathjax/src/js/mathjax.js`, `@mathjax/src/js/input/tex.js`, `@mathjax/src/js/input/mathml.js`, `@mathjax/src/js/output/svg.js`, `@mathjax/src/js/adaptors/liteAdaptor.js`, `@mathjax/src/js/handlers/html/HTMLHandler.js`, and `@mathjax/mathjax-tex-font/js/svg.js`. Registered TeX configuration modules under `@mathjax/src/js/input/tex/` include `ams/AmsConfiguration.js`, `newcommand/NewcommandConfiguration.js`, `configmacros/ConfigMacrosConfiguration.js`, `mathtools/MathtoolsConfiguration.js`, `color/ColorConfiguration.js`, `cancel/CancelConfiguration.js`, `mhchem/MhchemConfiguration.js`, `bbox/BboxConfiguration.js`, `textmacros/TextMacrosConfiguration.js`, and `boldsymbol/BoldsymbolConfiguration.js`. Use these exact registered paths; a bare `mathjax` or arbitrary submodule is not implied.

HTML's registered Three.js addons also cover DRACO and RGBE loading, NURBS curves/surfaces/volumes, convex/parametric/teapot geometry, CCD inverse kinematics, skeleton and buffer-geometry utilities, room lighting and selected stereo/ASCII effects. Use the exact registered addon path and validate the chosen technique. A module such as `three/webgpu` being registered does not establish that a WebGPU renderer is usable on the running native host.

## Typography and font availability

Use CSS `font-family` in HTML and `style.fontFamily` in Remotion. Flux resolves installed system fonts and its Google Fonts / ChatCut hosted-font catalogs. For a catalog family that is not available locally, the host requests and caches the font; do not add a Google Fonts stylesheet, CDN import or `@remotion/google-fonts` dependency. For example, `fontFamily: '"Noto Serif SC", serif'` selects a registered Chinese serif family, while `"Noto Sans SC"` provides a Chinese sans family. These are availability examples, not prescribed design defaults.

Choose a family whose glyph coverage includes the actual copy. A Latin family name such as Georgia does not itself specify the appearance of Chinese characters; those glyphs can come from fallback. Set the intended weight and inspect the rendered letterforms, spacing and wrapping with the real text. Naming a typeface in the brief is not evidence that it rendered.

Playback, export and frame capture wait for pending font requests. A failed request may still render with fallback, and an unknown family is not automatically downloadable. Cached remote fonts persist across restarts. Do not promise a particular face based solely on successful source validation; review the native output. Font choice supports the composition and subject, and does not replace either.

Native source analysis is declared with `push_asset.capabilities`; read [processing capabilities](processing-capabilities.md) for consumer support, source bindings and nullable results. HTML receives each declared ID in `render(ctx)`; Remotion receives it on `item`.

## HTML entry and lifecycle

Use exactly one module script, inline or referencing a local JS/TS file; local stylesheet links and relative module imports stay inside the source directory. The module default-exports `mount({ root, props, timeline, viewport })`, which may be async and returns `render`, `dispose`, and optionally `update`:

```html
<!doctype html>
<html>
  <body>
    <h1 class="title"></h1>
    <script type="module">
      export default function mount({ root, props }) {
        const title = root.querySelector(".title");
        let values = props;
        return {
          update({ props }) {
            values = props;
          },
          render({ timeSeconds }) {
            title.textContent = values.title;
            title.style.color = values.color;
            title.style.opacity = String(Math.min(1, timeSeconds / 0.4));
          },
          dispose() {},
        };
      }
    </script>
  </body>
</html>
```

For fixed structure, put markup in the HTML body and styles in a style block or local stylesheet; Flux installs them before calling `mount`. Query those elements through `root` and bind editable text with `textContent`. Generate repeated or data-dependent elements when useful, but do not wrap an otherwise static document in a large JavaScript template string merely to initialize it. A local module can hold substantial animation logic separately. This keeps layout, animation and later text edits easier to change without nested string escaping.

Query and attach content through `root`, not the shared document body. Entry styles are scoped to the item. `render({ frame, progress, timeSeconds })` must synchronously reconstruct the requested frame, including backward and out-of-order seeks. Await asynchronous setup in `mount`. Pause GSAP timelines and seek them from supplied time; disable autonomous library tickers, D3 timers/transitions and animation loops. For p5, use instance mode, stop the automatic loop with `noLoop()` and draw the requested state explicitly. For Pixi, stop the ticker and render explicitly; for Lottie, disable autoplay and seek to the requested frame. Seed procedural randomness and derive it from stable inputs. Stop simulations and dispose owned resources in `dispose`. Precompute or deterministically reconstruct simulations instead of depending on previous playback frames. CSS `@import` and `url()` resources are unavailable. For a fixed photographic or generated image in a Three.js scene, use [local raster textures](#local-raster-textures-in-html-threejs).

## Local raster textures in HTML Three.js

Image routes differ by surface. Remotion `Img`/`Video` and native SVG `<image href>` use project asset IDs, as described in [Embedding real media in Remotion](#embedding-real-media-in-remotion); that rule still governs Remotion media. CSS `url()` resources remain unavailable. An HTML Three.js scene can use a fixed local PNG as a texture through an imported JSON module that holds the image as a data URL.

Relative raster URLs such as `TextureLoader.load("./sky.png")` or `img.src = "assets/sky.png"` do not resolve to files beside the entry, and `file://` is not supported. Do not work around this with a remote fetch, a local HTTP server, a file-protocol URL, a patched Three.js loader or internal media DOM attributes.

Keep the original PNG in the authored source package. Outside the runtime, encode its exact bytes into a JSON module beside the entry, for example with Node:

```js
// node encode-texture.mjs sky.png sky.texture.json
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [input, output] = process.argv.slice(2);
const bytes = readFileSync(input);
writeFileSync(
  output,
  JSON.stringify({
    sha256: createHash("sha256").update(bytes).digest("hex"),
    dataUrl: `data:image/png;base64,${bytes.toString("base64")}`,
  }),
);
```

Import the JSON with a literal relative path and await the decode in `mount`:

```js
import * as THREE from "three";
import sky from "./sky.texture.json";

export default async function mount({ root, viewport }) {
  const texture = await new THREE.TextureLoader().loadAsync(sky.dataUrl);
  texture.colorSpace = THREE.SRGBColorSpace;

  const renderer = new THREE.WebGLRenderer();
  renderer.setSize(viewport.width, viewport.height, false);
  root.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 1;
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const plane = new THREE.Mesh(geometry, material);
  scene.add(plane);

  return {
    render({ timeSeconds }) {
      plane.scale.setScalar(1 + 0.05 * timeSeconds);
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
```

- Finish loading before `mount` returns so the first requested frame already shows the image. Let a load failure reject `mount`; do not render a placeholder while an unawaited load completes. `render` stays synchronous.
- Set `SRGBColorSpace` for color imagery such as photos and artwork; leave data maps such as normal or roughness maps linear.
- Dispose the texture with the other resources the controller owns.
- The imported JSON, not the PNG, is the source dependency the runtime watches. Re-encode it whenever the PNG changes.
- The JSON counts toward the source set's module loading budget, and base64 adds about a third to the image's size. Size the image for its on-screen use and keep the encoded string out of animation logic.
- This embeds a fixed image in source. It is not an editable image property, and ordinary project photos or footage still belong on the timeline as described in [media composition](media-composition.md). Generating the image follows its generation skill's own approval and pricing rules.

## Embedding real media in Remotion

A visual reference and an image that must appear in the graphic are different requirements. For embedded project media, use the registered **asset ID** in Remotion `Img` or `Video` `src`; native SVG `<image href>` accepts the same media ID. The parent imports a local file with `push_asset` and supplies the returned ID. Do not substitute an invented drawing for required artwork, copy base64 image data into source, or use an inaccessible original filesystem path.

```tsx
import { Img } from "remotion";

export default function Graphic({ item }) {
  return (
    <Img
      src={item.props.imageId}
      style={{ width: 480, height: 320, objectFit: "contain" }}
    />
  );
}
```

Define `imageId` as an editable property with the actual imported ID as its default, or use the supplied ID directly when no control is required. `staticFile("image.png")` resolves relative to the MG entry directory; it only works when that file actually exists there. It does not download or import a reference.

`Video` uses frame-based `trimBefore`/`trimAfter`, and `loop` requires
`trimAfter`. A video asset ID identifies the complete source file; it does not
carry a timeline clip's source in-point, duration, ordering, or speed. When the
requested embedded footage comes from an edited timeline clip, inspect that
clip and preserve its mapping explicitly. Given a composition frame rate
`fps`, a clip `sourceIn` in microseconds, an output `durationInFrames`, and a
constant `playbackRate`, use:

```tsx
const trimBefore = (clip.sourceIn * fps) / 1_000_000;
const trimAfter = trimBefore + clip.durationInFrames * clip.playbackRate;
const sequenceFrom = clip.startFrame - motionGraphicStartFrame;

<Sequence from={sequenceFrom} durationInFrames={clip.durationInFrames}>
  <Video
    src={clip.assetId}
    trimBefore={trimBefore}
    trimAfter={trimAfter}
    playbackRate={clip.playbackRate}
  />
</Sequence>;
```

Use the clip's offset relative to the Motion Graphic for `Sequence.from`, not
an absolute project frame. Represent every discontinuous edit with its own
`Sequence` and `Video`, even when several clips share one asset ID. Do not drop
`trimBefore` to zero at a cut. A single `playbackRate` represents only constant
speed; do not approximate a speed curve with it. Keep speed-curved footage as
separate timeline media or use an explicitly rendered intermediate asset until
the runtime exposes a per-frame source-time map.

Validate with the real binding and inspect native frames on both sides of every
cut to verify that the image/video appears, its crop is correct, and its source
time does not restart. Successful source compilation alone is insufficient.

## Editable property definitions

Pass matching definitions to validation/import. Types are UI property kinds, not JSON Schema or TypeScript types:

```json
[
  { "key": "title", "label": "Title", "type": "text", "defaultValue": "Hello" },
  {
    "key": "color",
    "label": "Color",
    "type": "color",
    "defaultValue": "#ffffff"
  }
]
```

Use the current tool/schema contract for other control types. Remotion reads resolved values from `item.props`; HTML reads `props` from `mount` and `update`. Confirm that edits reach the rendered output. Do not substitute a fallback that hides a disconnected control.

## Remotion modules and entry components

JavaScript/JSX and TypeScript/TSX are supported. Prefer an explicit default or
named export of the entry component; the entry module must have one unambiguous
export. Supporting modules may export reusable components and helpers.

Relative imports resolve within the MG source set, including `.tsx`, `.ts`,
`.jsx`, `.js`, `.json`, `.css`, and directory index files. Keep imports within
that source root and deliver all referenced files with the entry.

The current Remotion runtime registers `react`, `remotion`, `d3`, `p5`, `roughjs`, `paper`, `lottie-web`,
the registered MathJax modules, and
Remotion toolkit packages such as `@remotion/shapes`, `@remotion/paths`,
`@remotion/layout-utils`, `@remotion/animation-utils`, `@remotion/noise`,
`@remotion/rounded-text-box`, `@remotion/motion-blur`, `@remotion/lottie`, and `@remotion/gsap`.
Use `import * as d3 from "d3"`, not `import { d3 } from "remotion"`.
Prefer D3 calculations feeding React elements over competing DOM ownership.
Derive animation from `useCurrentFrame()`; p5 or other stateful drawing must
reconstruct that frame, clean up on unmount, and not run an independent clock.
The helpers below are convenience globals, not the complete package surface.
Verify import resolution and the intended API with native validation when using
another package or addon; do not reduce a library to a hand-maintained list of helpers.

## Entry props and editable values

Flux calls the exported entry with `{ item }`. Property definitions registered
with the asset supply defaults; instance overrides supply the edited values.
Read the resolved values from `item.props`. They are not spread onto the entry's
top-level props: `function Title({ title })` does not receive the editable title.

```tsx
import React from "react";
import { AbsoluteFill } from "remotion";

type TitleValues = { title: string; color: string };

export default function Title({ item }: { item: { props: TitleValues } }) {
  const { title, color } = item.props;
  return <AbsoluteFill style={{ color }}>{title}</AbsoluteFill>;
}
```

Register matching `title` and `color` property keys and their `defaultValue`
values. Pass these values explicitly to helper components. If a fallback is
needed, apply it after reading `item.props` and use `??` when empty text, zero,
or false is a valid user choice. Adding hardcoded defaults to an incorrectly
declared entry can make it visible while leaving its controls disconnected.

When creating or changing a property binding, check both the default output
and a visibly different override using the available preview tools. Successful
execution alone does not prove that a control affects the result. If override
rendering is unavailable, inspect the binding and report that limit rather than
claiming it was visually verified.

## Spring animation and diagnosis

Desktop's `spring({ frame, fps, config, from, to })` supports `from` and `to`,
defaulting to 0 and 1. For example, `from: 0.9, to: 1` is a valid scale animation;
mapping the default spring output with `0.9 + progress * 0.1` is also valid.
Use `useVideoConfig().fps` for the current composition's frame rate.

For missing text or unexpected geometry, inspect the actual property values
and animation output before attributing the failure to an API. Distinguish an
observed rendering problem from a suspected cause. If multiple changes fix the
image, do not claim one caused the failure without isolating it.

## Source delivery

Create source files in the active workspace and call `push_asset` with
`filePath` pointing to the entry module. Its exported component is the render
entry; relative imports resolve from the linked entry path. Keep the source
set available for playback/export. Importing creates an asset, while
`edit_item` places it on the timeline.

### Optional Remotion-compatible source

ChatCut's Remotion runtime implements its own registered modules and host-driven
frame context. A component that renders in ChatCut is not automatically a
standalone Remotion project. `export format:"motion_graphic"` renders ProRes
4444 video. `inspect_asset includeCodeFile:true` copies stored asset source
into the agent workspace; it does not generate a Remotion project or collect
all supporting files. Keep the original authored source set.

Honor a request for native Remotion source as the primary deliverable. When the
user also wants a ChatCut asset, adapt the source for that runtime and validate
both outputs separately. Reuse the actual graphic source and preserve its
visual behavior; do not substitute a different animation. A standalone package
needs an explicit Remotion entry/registration wrapper, composition dimensions,
fps and duration, dependencies and all referenced source/media files. Supply
the graphic's `item.props` values through the wrapper. Resolve ChatCut-specific
globals, asset IDs, font loading and native processing inputs explicitly;
those host services are unavailable in a normal Remotion project.

Only call the source Remotion-compatible after the actual package resolves its
dependencies and renders in the target Remotion runtime. Compare representative
entry, settled and exit frames with the ChatCut result, including a visible
property override when controls are included. ChatCut import validation and
native frame capture establish the ChatCut result only. If standalone rendering
or faithful adaptation is unavailable, preserve the requested framework source
and progress, continue available authorized recovery, and identify the unverified
rendering or compatibility. Include ChatCut source only as an additional requested
or useful artifact; it does not replace the native deliverable goal. Do not present
a wrapper, planned adaptation or rendered video as verified source conversion.
Do not promise automatic HyperFrames or Manim source export.

## Preloaded helpers

<!-- BEGIN generated:mg-injected-globals -->
<!-- Generated by scripts/generate/gen-motion-graphic-globals.ts from Desktop's installed @chatcut/flux/motion-graphic-globals. Re-run: pnpm gen:motion-graphic-globals. DO NOT EDIT BY HAND. -->

These helpers are preloaded by the installed Desktop Flux runtime. This list describes convenience globals; it is not an import allowlist.

`AbsoluteFill`, `Arrow`, `Callout`, `CaptionText`, `Circle`, `createRoundedTextBox`, `culori`, `cutPath`, `d3`, `Easing`, `Ellipse`, `evolvePath`, `extendViewBox`, `fillTextBox`, `fitText`, `FitText`, `fitTextOnNLines`, `getBoundingBox`, `getLength`, `getPointAtLength`, `getSubpaths`, `getTangentAtLength`, `Heart`, `Icon`, `Img`, `interpolate`, `interpolateColors`, `interpolatePath`, `interpolateStyles`, `Loop`, `makeArrow`, `makeCallout`, `makeCircle`, `makeEllipse`, `makeHeart`, `makePie`, `makePolygon`, `makeRect`, `makeSpark`, `makeStar`, `makeTransform`, `makeTriangle`, `Math`, `measureText`, `noise2D`, `noise3D`, `noise4D`, `normalizePath`, `parsePath`, `Pie`, `Polygon`, `random`, `React`, `Rect`, `resetPath`, `reversePath`, `scalePath`, `Sequence`, `Series`, `Spark`, `spring`, `Star`, `staticFile`, `Trail`, `Transform`, `translatePath`, `Triangle`, `useCallback`, `useCurrentFrame`, `useEffect`, `useGsapTimeline`, `useLayoutEffect`, `useMemo`, `useRef`, `useSpecialEffects`, `useState`, `useVideoConfig`, `Video`, `warpPath`

<!-- END generated:mg-injected-globals -->


---

## motion-graphic-gen

---
name: motion-graphic-gen
description: |
  Generate, revise, and place Motion Graphics with the built-in ChatCut Agent
  in ChatCut Desktop. Use for MG, title cards, lower thirds, animated overlays,
  full-frame graphics, browsing/recommending MG styles and visual references
  without production, requests to modify an existing MG, and newly generated
  MG combined with TTS, voiceover, or narration. Uses submit_motion_graphic and
  is not for ACP or local CLI agents.
user-invocable: true
---

# Motion Graphics Generator

## MG brief workflow

For a new or substantially redesigned MG, follow these six steps. Preserve
the current Desktop tool contract and reuse decisions already made by the user.

1. **Gather inputs** — inspect the content, target frames, timing and placement constraints.
2. **Confirm the visual direction** — reuse the accepted style or follow the user's preference for choosing or delegating a new one.
3. **Inspect useful instances** — study references when they help; keep the brief and user intent authoritative.
4. **Write the brief** — describe content, visual mechanism, background and production layers.
5. **Submit generation** — submit the brief and selected references, then wait if the edit depends on the result.
6. **Place and verify** — compose the completed asset and review entry, settled state and exit before extending a batch.

## 1. Gather inputs

Read the active timeline, relevant source media and representative target frames
to establish canvas, content, duration, subject/caption relationships and the
graphic's job. Reuse prior evidence and ask only for missing high-leverage inputs.

## 2. Confirm the visual direction

### Browse and confirm a visual direction

For production, reuse an accepted project style or user-supplied brand/reference.
Use `manage_design_style get` when its full spec is not already known. Routine
text/placement edits need no new style selection or catalog rescan.

If the user explicitly says to proceed without questions and no style is
confirmed, choose a temporary direction from the content and footage. Do not
persist an unconfirmed guess as the project's Design Style.

Browse the style library when the user asks to explore options or a visual
reference would materially help. Read enough returned material to make an
informed choice; routine generation does not require an exhaustive catalog scan.
Use `manage_design_style list_presets` and follow `nextBrowse` when more options
are useful. For Chinese, Japanese or Korean content, use
`applicableLanguages: ["cjk"]`; use `western` for Western-language content.
`locale` localizes labels, not language suitability.

Reference results carry JSON in text content, followed by labeled image blocks;
`get` may prepend a spec summary. When calling tools from code, parse the JSON
text block and forward each image block with the host's image helper instead of
printing the whole result. Use returned `thumbnailUrl` values unchanged for
catalog previews and follow the host's `widget-forms` display contract.

For speech-led video, understand the spoken content and inspect representative
video frames before shortlisting styles. Reuse transcript and frame evidence
already in context. Consider the topic, delivery tone, on-screen language, and
the footage's color, subject framing and background alongside the style previews.

When the user wants to choose a visual direction, show a small set of actual
previews and wait for their choice. When the user delegates the choice, pick a
fitting direction and continue without adding a confirmation step.
Use returned names and `thumbnailUrl` previews with the host's `widget-forms`
skill. Keep each choice mapped to its Design Style UUID; the form's Other
branch returns to discovery and is not style acceptance.

### Apply the selected style

Use `manage_design_style apply_preset` with the selected catalog UUID; do not
clone or update it merely to save reference metadata. For an existing saved
user style, use `apply` with its `designStyleId`. Use `create` only for a custom
user identity, saving its confirmed palette, fonts and reusable visual rules.
Save source associations in `designSpec.referenceSources` when available.
A custom style's `thumbnailUrl` is its cover; include the image in
`designSpec.images` as well only when it should guide generation.

After applying, call `get` for the fresh full spec, reference preview, related
instances and `nextReferenceSearch`; do not carry over the previous style's
cached rules. For a new custom style, verify that its palette, fonts, source,
cover and intended reference image were saved. A source ID alone does not
save an image.

Reference images are visual evidence, not footage/backgrounds to embed or
example copy to reproduce.

Use `fontRecommendations["zh-Hans"]` / `.en` according to the actual on-screen
text, including bilingual text and Latin numbers. Reuse an accepted font plan;
an empty language group is unresolved. Match the reference's typographic character
and heading/body hierarchy, and check glyph coverage and runtime availability.
Save selected families, roles, language, weight and style in `designSpec.fonts`,
and required variable-font axes in `styleGuide`. A cross-style form example
cannot replace
this plan. Only when curating missing fonts or explicitly adapting typography,
read [Font matching](references/font-matching.md); Chinese matching starts from
a generated Chinese effect image, not English letterforms.

## 3. Inspect instances

Use the spoken content and target frames to decide what the graphic needs to do.
Instance references can help with composition or motion, but they are optional;
use your design judgment when the brief is clear or a useful reference is not
available. When browsing, follow `nextReferenceSearch` where useful:

- With related members, browse `kind: "instance", styleId: "<Design Style UUID>"`
  or read relevant member IDs.
- If a search has no useful match, broaden it when more references would help.
- Compare the cover collage, then read selected IDs with `parts: ["summary", "hero"]`.
  Add `motion` for animation and `code` for implementation. If a code-backed
  reference returns `templateInspection`, use its read-only call for saved
  property schema/defaults; JSX may read props without declaring their values.
  `templateRefs` are template IDs: `manage_template get` reads metadata,
  and `list_assets` reads MG properties. Neither applies or copies a template.
  `inspect_asset` is for current-project media/MGs, not catalog source IDs.

Adapt any selected reference to the content, style and footage. Do not let a
reference override the user's brief.
Follow `pendingIds` for split responses; `known` may include only returned versions
and parts still in context. Each motion sheet is ONE design at real timestamps;
a montage is not one layout, and a static image does not establish animation.

For a new/substantially redesigned talking-head overlay, read
[Overlay composition](references/overlay-composition.md). Import only production
files from `materials` that will appear in the result; use their project asset
IDs. Review the MG composed with the target footage.

### Deliver references to the maker

When references help, pass selected source IDs through the matching reference
fields and say what qualities to borrow. Use the accepted project Design Style
when one exists; a new reference search is not required for every submission.
For code, template or batch reuse, read
[Instance and template reuse](references/instance-and-template-reuse.md).

This skill is only for the built-in ChatCut Agent. ACP and local CLI agents use
`create-motion-graphics` with `push_asset` and the entry file’s `filePath` instead.

For MG code generation, use `submit_motion_graphic`; do not substitute
the external file-authoring workflow. A successful submit starts a background job
and later creates an editable motion-graphic asset in the project library.

## MG with generated narration

When a request combines newly generated MG with TTS, voiceover, or narration,
load `voice` together with this skill before production.

If narration drives a new MG sequence, split the confirmed script into semantic
and visual beats, generate the TTS segments first, and use the completed audio
assets' actual durations to set the MG segment windows and
`durationInSeconds`. Estimated narration durations are planning budgets only:
do not freeze timeline windows or submit dependent MGs from estimates.
Deliberate gaps or visual holds are fine when they are explicit. Place MG and
TTS on separate tracks, then verify each segment's semantic and timing
alignment.

If an existing visual sequence drives narration timing instead, follow the
visual-target sync workflow in `voice`; do not replace its confirmed visual
windows with narration estimates.

## 4. Write the brief

Create ordinary MG assets with `submit_motion_graphic`, never `delegate_task`.
The backend maker receives the brief and produces the code. Wait once using
`track_progress target=generation action=wait` with the returned jobIds.
Caption polish uses `read_captions` / `edit_captions` and published presets,
including animated treatments, rather than MG generation. For a requested
custom caption treatment absent from the catalog or an existing custom-template
revision, load `caption-template-impl` and author/bind source in the main agent.
Follow its caption-specific creative workflow rather than the ordinary MG
style-picker and generation steps.

Describe what the viewer should understand and what visually demonstrates it.
When narration explains the concept, the picture should show its mechanism,
not repeat the script as panels of text. For a silent short clip, narrow the
idea to a visible transformation and a few essential words. Preserve the user's
style requirements; do not invent navy backgrounds, glow or glass cards as a
default. A compound-interest clip can show newly earned coins joining the pile
that produces the next return; it does not need a financial dashboard.

The generator receives `prompt` and explicit style/reference payloads, not the
surrounding chat. Include exact visible content, the user's design requirements,
transparent/opaque background, intrinsic size/shape and relevant shot context.
Use `designStyle` for the full active spec without retyping it. Keep confirmed
font, material, layout and motion constraints; let the maker resolve open details.
Final `left`/`top` coordinates belong to timeline placement, not the brief.

For speech-synced reveals, give concrete per-element seconds relative to the MG
start from transcript timestamps. The timeline start is absolute;
`durationInSeconds` is the total duration. Do not copy example text from a reference.

For repeated components or code/template reuse, read
[Instance and template reuse](references/instance-and-template-reuse.md).

For overlays, follow **No Cards / Transparent Background**: keep unused areas
and media windows transparent, without generic backing cards, frosted-glass
panels or enclosing borders. Preserve content-bearing shapes, masks and frames
required by the user or confirmed style/reference. An opaque fullscreen MG owns
its background; do not add a fallback solid underneath.

New MGs should expose visible text, key colors and requested controls through
the normal editable-property system. For complex photo/graphic layering, read
[Media and MG composition](references/media-composition.md) before submitting.
When a concrete brief example would help, read
[Brief examples](references/brief-examples.md).

## 5. Submit generation

Choose `overlay` or `fullscreen` and its intrinsic canvas; fullscreen uses the
timeline dimensions, while an overlay can be bounded or full-frame as the
design requires. Call `submit_motion_graphic` with the complete brief and selected
references. Omit `designStyle` or pass `"core"` to inject the active project style.
If the edit depends on completion, use `track_progress target=generation
action=wait` with the returned `jobIds`; otherwise report that generation started.

## Asset inputs

Use the current `submit_motion_graphic` tool description as the source of truth for exact field names, accepted values, and return data. Distinguish assets that must appear in the output from assets used only as visual references.

When the user supplies a project image or SVG as visual direction, inspect it
with `inspect_asset` before writing the brief, then pass its asset id through
`referenceAssetIds` (or `availableAssetIds` only when it must render inside the MG, rather than in a separate timeline item).
Desktop-local assets are valid generation inputs even without a `remoteUrl`:
the submit flow resolves their bytes, so do not ask the user to upload them
manually.

### Compose separate media and MG items by default

A reference instance can describe several timeline items. For ordinary photo/footage plus graphic layouts, keep reusable backgrounds/textures, current-project media, and transparent MG typography/decoration as separate items. The agent chooses/replaces and assembles these layers; do not ask the user to do that manually. Use additional MG items when media must sit between background decoration and foreground text.

- Before submission, plan layer order, media rectangle, start/duration, and motion alignment. Tell the generator which background/photo layers the agent will place separately, and request only the transparent graphic components; the reference hero still shows the intended final composition.
- Reuse `browse_assets` results or import missing production files through the host's asset-import workflow (Desktop local files use `push_asset`). Place them with `edit_item` using current-project IDs; registering project media does not publish to the public resource library. Apply supported black-and-white/color/grain effects to the intended media item. Check actual surface support before claiming Web/Desktop/export compatibility.
- `referenceExamples` delivers selected catalog hero/motion images for study. `referenceAssetIds` is for current-project assets studied as references. Neither means those assets must be embedded. Do not put separately placed media in `availableAssetIds` merely because it appears in the final composition.
- Reserve `availableAssetIds` for deliberate internal media rendering, such as image-filled text or a tightly coordinated mask that available timeline tools cannot express. Supply **full current-project asset IDs** and explain each role. Never substitute URLs, local paths, another project's IDs, or reference-library media IDs. For one embedded instance, change media through `edit_item.propertyOverrides` using its declared image/video property.
- Inspect entrance and settled frames of the **complete timeline composition**, including photo crop, effect target, layer order, and timing. A transparent MG's standalone preview omits external media by design. A correct thumbnail is insufficient evidence for intentionally embedded media: check registration, ID binding, and readiness if those dependencies disappear. Report missing production layers instead of silently dropping them.

## Revising an existing MG

Before revising or regenerating an existing MG, read
[Revise an existing MG](references/revising-existing-mg.md) completely for
scope, preservation and verification rules. For existing exposed values, read
[Property changes](references/property-changes.md).

Route the change before choosing tools:

1. Position, size, timing, crop, or layer order of one placed instance: use `edit_item` without reading source.
2. A value already exposed by the asset schema: use `edit_item propertyOverrides` for one instance or `edit_asset propertyDefaults` for the asset default.
3. Internal animation, easing, layout, element order, or a new editable property: call `inspect_asset` with `includeCodeFile:true`, edit the returned Desktop workspace path with native `Edit`, then call `edit_asset` with `codeFile`.
4. A fundamentally different visual mechanism, information structure, or overall design: use `submit_motion_graphic` to redesign it.

Do not put full replacement source in `json.code` for the file-native path. If the revision is stale, materialize the latest source and reapply the localized edit.

## 6. Place and verify

Generation creates a library asset; it does not place it on the timeline.
After `track_progress` returns `outputAssetId`:

- Place it on the correct video track with `edit_item`.
- Use the completed `outputAsset` dimensions (or `inspect_asset`) as the
  source aspect ratio, not the generation request dimensions. Overlays may
  return a tighter canvas. For an aspect-locked resize, pass one dimension;
  use `fit:"contain"` when placing inside a target box.
- Preserve the intended source footage: a fullscreen visual overlay normally
  goes on an upper video track unless the user explicitly wants a replacement
  edit that changes timing.
- Match item duration to the generated animation's useful span.
- Inspect a settled frame and an entrance/exit frame when motion timing matters.
- Fix timeline geometry with `edit_item`; regenerate only when the asset's
  design or internal animation is wrong.

For a batch or recurring component, read
[Instance and template reuse](references/instance-and-template-reuse.md)
before choosing anchors or submitting generation jobs.

Before converting an MG to a reusable video asset, read
[Convert an MG to video](references/convert-to-video.md).


### references/brief-examples.md

```text
# ✅ Good — Content + Brand + Direction (unspecified execution details are Gemini's)

"Content: Title 'Smart Analytics', subtitle 'Real-time insights'.
Brand: #6C5CE7 primary, #A8E6CF accent (from website).
Direction: dashboard editorial.
Background: opaque."

# ✅ Good — adds Other context when it actually affects Gemini's design

"Content: Speaker name 'John Doe', role 'Senior Engineer'.
Direction: broadcast lower-third, restrained.
Other context: sits over a fast-paced product demo — keep the overlay simple, not competing with the footage.
Background: transparent; no generic backing card or enclosing panel."

# ✅ Good — Size & shape directs Gemini to fit a safe rectangle from talking-head analysis

"Content: Speaker name 'John Doe', role 'Senior Engineer'.
Size & shape: narrow lower-third-style name tag, fitting a safe rectangle roughly bottom-band proportions without assuming final canvas placement.
Direction: broadcast lower-third, restrained.
Other context: dark interior scene — keep the design bright/light enough to read clearly.
Background: transparent; no generic backing card or enclosing panel."

# ✅ Good — internal Timing with concrete timestamps from real speech
# submit_motion_graphic durationInSeconds: 7.5, name: "Three feature list"

"Content: Three product features: 'Stability', 'UI Redesign', 'AI Motion Graphics'.
Timing:
  - 'Stability' at 0s (speaker starts the list)
  - 'UI Redesign' at 2.3s (when speaker says it)
  - 'AI Motion Graphics' at 4.8s (when speaker says it)
  - All three remain visible together by 6.5s, hold for the last second.
Direction: Warm Creator Studio.
Background: transparent; no generic backing card or enclosing panel."

# ✅ Good — user named the style; pass verbatim, no Direction guessing

User said: "做一个 editorial 杂志风的，大字排版，强烈对比"
Prompt:
"Content: Title 'Quarterly Report'.
User's words: editorial 杂志风, 大字排版, 强烈对比.
Background: opaque."

User said: "做个 80s 复古印刷风的，颗粒质感"
Prompt:
"Content: Title 'Vol. 7'.
User's words: 80s 复古印刷, 颗粒质感.
Background: opaque."

# ❌ Bad — agent invented micro-execution

"Product launch opening title. Show 'Checkout' as main product name in large bold display type, 'New Version' as secondary line below. Dark background with subtle gradient, sharp white typography, thin horizontal accent line between the two text lines. Text animates in with precise upward reveal — product name first, then subtitle slides in 0.3s later. Direction: premium product launch."

  Why bad: layout ("below", "between two lines"), animation ("upward reveal", "0.3s later", "slides in"), specific type ("large bold display", "sharp white", "thin accent line"), specific colors ("dark with subtle gradient") — all Gemini's job unless the user, brand, inspected reference, template, or a real technical constraint supplies them. The real brief here is Content (Checkout / New Version) + Direction (premium product launch) + Background.

# ❌ Bad — generic empty filler in Direction

"Title 'Smart Analytics'. Direction: modern professional, clean minimal."

# ❌ Bad — stacked aesthetics with ×

"Quote card. Direction: editorial pull-quote × printed-ink feel × historical proclamation."

# ❌ Bad — content needs rhythm but Timing missing

"Three product features appear one by one in sync with speech:
  - 'Stability'
  - 'UI Redesign'
  - 'AI Motion Graphics'
Direction: dashboard editorial."

  Why bad: the content clearly needs internal rhythm ("one by one in sync with speech"), but the Timing field is missing per-element appearance times. Gemini knows there are 3 items but not the cadence — it'll invent an evenly-spaced rhythm that won't match real speech.

# ❌ Bad — Timing too vague to act on

"Three features fade in sequentially during the speech, evenly paced."

  Why bad: "sequentially" / "evenly paced" describe rhythm but aren't actionable. Gemini will divide the duration evenly, but real speech isn't evenly paced. Give concrete timestamps in Timing (look them up via `find_transcript`).
```


### references/convert-to-video.md

# Convert an MG to Video

Use this workflow when the user wants an existing MG as a reusable transparent
video asset in the Desktop media pool. Desktop renders locally; follow the
`local_export` tool description for parameters and return data.

1. **Export the MG** — use `local_export` with `format: "motion_graphic"`.
   Select the media-pool MG with `motionGraphicAssetId`, or an exact timeline
   instance with `motionGraphicItemId` to include its edits. The output is a
   transparent ProRes 4444 `.mov`; MG export requires ChatCut Pro.
2. **Wait for completion** — the tool returns `outputPath` and `taskId` after
   queuing the render. Check completion in Export History before importing;
   a returned path does not mean the file is ready.
3. **Import the video** — use `push_asset` with the completed `outputPath` to
   add the video to the local media pool.
4. **Place or replace** — use `edit_item` with the imported asset ID. When
   replacing an MG item, preserve its placement, start and duration; adjust
   playback rate if needed to keep the same timeline span. Verify transparency
   and the complete composition in the timeline viewer.

This workflow uses local export and import, not cloud render IDs or
`register_converted_video`.


### references/font-matching.md

# Font matching when a language plan is missing

Reuse approved, evidence-backed plans for ordinary MG work. Read this only for
new font curation or a requested typography adaptation.

1. Reuse an effect image in the accepted style and actual on-screen language.
   When creating a missing target, use that language: Chinese, Japanese, Korean
   or Western text. Do not infer CJK letterforms from English or constrain the
   target to a previously guessed font.
2. Search available fonts and compare real specimens using the SAME target
   words. Include kana for Japanese and Hangul for Korean; a Chinese specimen
   does not establish their appearance or coverage.
3. Record the target image, selected family, weight/italic/axes, source and
   remaining differences. Distinguish original vs approximate matches and
   candidate vs specimen-compared vs MG-rendered evidence. File availability
   or glyph coverage does not establish visual approval. An MG render is not
   required for specimen comparison.
4. Check coverage for the actual text and font availability in the rendering
   runtime. For a user-owned style, save the selected language, role, family,
   weight and style in its structured `fonts` plan; retain evidence and variable
   axes in the style guide. Preserve every needed language in mixed-language
   work. Do not overwrite the full `fontRecommendations` pool or edit a public
   catalog preset merely to record a project choice.

Reopen matching only when the current text or requested style needs it; do not
repeat concept generation and font search for every MG or adopt a different
font merely because a cross-style form reference uses it.


### references/instance-and-template-reuse.md

# Instance and template reuse

Read this before borrowing implementation code, reusing components or planning
a batch. Instance discovery and ordinary visual-reference delivery belong to
[steps 3–5 of the main skill](../SKILL.md#3-inspect-instances).

## Code sources

- For a project MG, inspect its editable properties first. Property-only changes
  use per-item `propertyOverrides`; internal changes follow the existing-MG
  revision workflow.
- An instance's `code` part contains the reference JSX. For its saved property
  schema and default values, follow `templateInspection`, or call
  `manage_template {action: "list_assets", templateId: "<templateId>"}` and
  match `referenceAssetId` in `motionGraphicAssets`. `get` reads template
  metadata only. Do not infer defaults from the hero or from prop names in JSX.
  Design Style template refs are normal template IDs. For now, use them as
  generation references rather than applying or copying them by default.
- A code reference may come from the selected instance, a template or an
  accepted project MG. Read its code when borrowing the implementation.
- Use an accepted role anchor for the same recurring visual job. For a new role,
  use a matching template or the selected style/instance references.
- Template asset IDs are not project asset IDs. A code snapshot alone is not
  an editable project asset.

## Pass code to the maker

Keep `designStyle: "core"` and the chosen visual references. For a library
instance, add `"code"` to its `referenceExamples.parts`, alongside `hero`
(and `motion` when relevant). For project MG or template code, use
`referenceAssetIds: ["<asset-or-template-ID>:template"]` or `:style` instead.
Use at most ONE code source across both inputs; images can accompany it.

Choose the mode explicitly:

- `template`: same structure, canvas role and visual identity. Preserve layout,
  typography, colors, spacing and motion; replace old copy/data and describe
  the required changes.
- `style`: adapt the source structure or visual identity to the current content
  and fixed project Design Style. Preserve useful code without forcing the
  content/count into existing slots. A fullscreen chapter and a chapter lower
  third have different canvas roles.

For same-style instance code use `role: "style"`. A same-structure payload is:

```json
{
  "id": "mg-reference:instance:<UUID>",
  "parts": ["hero", "code"],
  "reuseMode": "template",
  "role": "style"
}
```

Use `role: "form"` only for cross-style structure; the backend forces `style`
reuse mode for that role, even if `reuseMode: "template"` was requested.

A template ID can go directly to generation; applying/copying it first is
unnecessary for code reference alone. Use `copy_assets` only when generated
output must embed/remap template media as project-local assets. Passing code
still starts generation of a new asset; it is not direct template application.

## Recurring components

Before a batch, map each MG's viewer job, content, form, target shot, speech
span, reading time and internal beats. Keep one visual language while choosing
a form for each job; a shared color or panel treatment alone is not a reuse reason.

For a new custom direction, check one composed result before extending it
across the video. Reuse an accepted asset with item properties when the viewer
job, information structure and visual form recur and its schema expresses the
differences. Otherwise use the accepted role anchor with the appropriate reuse
mode above, or choose a new instance for a different form. Verify each recurring
form in its own shot before expanding it.


### references/media-composition.md

# Media and MG composition

Use this workflow when an MG includes or is composed with photos, footage or
other production media.

## Asset inputs

When media is involved, distinguish assets that must appear in the rendered MG from images that Gemini should only study as visual references. If required media is not yet a project asset, register or import it first; use the tool fields described for these two purposes rather than hardcoding URLs in MG source.

When the user supplies a project image or SVG as visual direction, inspect it
with `inspect_asset` before writing the brief, then pass its asset id through
`referenceAssetIds` (or `availableAssetIds` only when it must render inside the MG, rather than in a separate timeline item).
Desktop-local assets are valid generation inputs even without a `remoteUrl`:
the submit flow resolves their bytes, so do not ask the user to upload them
manually.

## Compose separate media and MG items

A reference instance can describe several timeline items. For ordinary photo/footage plus graphic layouts, keep reusable backgrounds/textures, current-project media, and transparent MG typography/decoration as separate items. The agent chooses/replaces and assembles these layers; do not ask the user to do that manually. Use additional MG items when media must sit between background decoration and foreground text.

- Before submission, plan layer order, media rectangle, start/duration, and motion alignment. Tell the generator which background/photo layers the agent will place separately, and request only the transparent graphic components; the reference hero still shows the intended final composition.
- Reuse `browse_assets` results or import missing production files through the host's asset-import workflow (Desktop local files use `push_asset`). Place them with `edit_item` using current-project IDs; registering project media does not publish to the public resource library. Apply supported black-and-white/color/grain effects to the intended media item. Check actual surface support before claiming Web/Desktop/export compatibility.
- `referenceExamples` delivers selected catalog hero/motion images for study. `referenceAssetIds` is for current-project assets studied as references. Neither means those assets must be embedded. Do not put separately placed media in `availableAssetIds` merely because it appears in the final composition.
- Reserve `availableAssetIds` for deliberate internal media rendering, such as image-filled text or a tightly coordinated mask that available timeline tools cannot express. Supply **full current-project asset IDs** and explain each role. Never substitute URLs, local paths, another project's IDs, or reference-library media IDs. For one embedded instance, change media through `edit_item.propertyOverrides` using its declared image/video property.

## Text behind a speaker

When frame-matched matte data is available, brief this as transparent graphics
with separate behind/front groups: erase body coverage from behind text, leave
front text unmasked and feather only the body matte. Keep the original footage
as one ordinary video item; do not request embedded copies merely to repaint the
speaker. Face tracking can position words but cannot supply body occlusion.

Desktop does not install the Web `body_outline_v1` reader. Confirm a supported
prepared matte or runtime data path before promising the effect; do not ask the
generator to invent tracking APIs. If none exists, report the limitation and
use ordinary foreground typography. Verify crop/rotation mapping and moving
frames around cuts, forward/backward seeks and export, rather than only a paused
preview.

## Verify media

Inspect the complete timeline composition for crop, effect targets, layer order
and timing. For intentionally embedded media, a correct thumbnail is not enough:
check registration, ID binding and byte readiness when dependencies disappear.
Report missing production layers instead of silently dropping them.


### references/overlay-composition.md

# Use visual references for overlays

Use the instance selected in [step 3](../SKILL.md#3-inspect-instances).
The search-result collage compares several instances; each selected instance
represents one design. Inspect its hero, not the whole search grid. Read source
context if its relationship with footage is unclear. The example photo may
stand for the current A-roll; it need not be imported, and its subject position
does not determine the current shot's framing.

## Make the reference guide the actual design

Carry the chosen layout, type hierarchy, line lengths, alignment, spacing,
proportions, colors and relevant motion into the current content. Borrowing only
an accent color or writing "modern editorial card" is insufficient. Avoid
replacing the reference with a generic rounded panel or adding unreferenced
shadows, gradients and decoration as polish.

State which features to retain and which must change for this task. Deliver
the inspected images with the brief as described in
[step 5](../SKILL.md#5-submit-generation).

Use the confirmed project fonts, palette and materials. An instance's
font/effect notes explain its construction; membership in one pack does not
make all examples visually identical. Adapt Chinese or longer copy by
reworking line breaks and width while preserving the visual hierarchy. Avoid
squeezing the English layout or shrinking all text. Keep supplied quotations
accurate; do not copy example faces, logos, facts or attribution into the output.

Follow the background and transparency requirements in [step 4](../SKILL.md#4-write-the-brief).

## Check it in the actual shot

Keep footage, production backgrounds and MG graphics in separate items as
specified in the main skill. Then inspect the composed timeline at entrance,
the settled frame with the most content, and exit. Compare the result with the
chosen instance: does it retain the useful hierarchy, spacing and proportions,
with readable text and enough reading time? For a cross-style instance, compare
structure against that instance and appearance against the fixed project style. Check the subject and
subtitles at the intended viewing scale.

Fix placement when the composition is the problem, and revise the graphic when
it has drifted from the reference. A successful tool call or a transparent
thumbnail does not demonstrate visual quality; report unavailable visual checks.


### references/property-changes.md

# Motion Graphic Property Changes

Read this whenever a task touches editable Motion Graphic properties — adding, renaming, or removing a property key; changing a default; promoting a hardcoded value; or updating one item's override.

## Data Model

Three layers, in strict order:

1. `asset.properties` — editable property **schema** on the asset. Declares every key (type, label, default, and `min`/`max`/`step` or `options`). Source of truth.
2. `item.propertyOverrides` — per-item overrides. Sparse: only non-default values are stored.
3. `item.props` — runtime object passed into the MG component. Built at render time by merging schema defaults with the item's overrides.

Motion Graphic property types are: `text`, `font`, `color`, `number`, `boolean`, `select`, `image`, `video`. Shader properties are also arrays, but use a different type set — do not use shader-only types such as `vec2` for Motion Graphics.

**Prerequisite rule:** a key must exist in `asset.properties` before anything else works. If code reads `props.x` and `x` isn't declared, code validation fails. If an item sets `propertyOverrides.x` but `x` isn't declared, the value is stored but never reaches the runtime props and no UI control shows up.

Image and video property overrides store asset IDs — runtime resolves them to URLs.

## Decision Table

Use `edit_asset` when:

- code starts reading a new `props.key`
- a property key is added, renamed, or removed
- a property type, label, options, or default changes

Use `edit_item` with an `updates[]` entry carrying `propertyOverrides` when:

- the key already exists on the asset
- one item's current value should change, or multiple items should reuse the same asset with different values

Do not use `propertyOverrides` to add schema. Do not use `edit_asset` for one-off instance values.

## UI Surface for Editable Properties

When a user selects an MG item on the canvas, a floating toolbar appears above the item (or below if there's no room). This is the only place users adjust properties — no side panel.

Which control shows depends on property `type`:

| Property type                                   | Where it appears                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| `text`                                          | Pencil icon on the toolbar → popover with text inputs                 |
| `font`                                          | Direct font picker button (single) or font list popover (multi)       |
| `color`                                         | Direct color picker button (single) or color list popover (multi)     |
| `number`, `boolean`, `select`, `image`, `video` | Behind the `...` (ellipsis / "more") button at the end of the toolbar |

After adding or changing a property, tell the user where to find it in one line: select the MG on canvas — the floating toolbar appears above the item. Use the {color|font|pencil} button for the relevant type, or open `...` for other properties.

## Promoting Hardcoded Values to Properties

When the user asks to adjust a hardcoded value (font size, color, spacing, text, duration, anything tweakable), in the same turn both make the change AND promote the value to a property. That way they can self-serve next time from the floating toolbar.

Skip promotion when:

- user explicitly frames it as one-off ("just this once", "only for this item")
- the value is structural — timing constants, transform origins tied to layout math, keyframe offsets other code depends on
- the asset is a locked template the user doesn't own

Workflow (one turn):

1. `inspect_asset(assetId=..., includeCodeFile=true)` — materialize current code in the Desktop workspace and return its path plus properties
2. Read the returned code path once and locate the hardcoded literal
3. Replace it with `props.<key>` and declare the current value as the property default so existing items render identically
4. Add a matching entry inside the `properties` array with sensible `min`/`max`/`step` (or `options`)
5. `edit_asset` with `codeFile` and `json` containing only the updated `properties` array
6. If the user also asked for a specific new value, apply it either as the new `defaultValue` (baseline) or as a `propertyOverride` on the specific item (just this item for now)
7. Tell the user where the control lives (see UI Surface table)

Example — promoting `fontSize: 180`:

```
const fontSize = props.fontSize;
```

```json
"properties": [
  {
    "key": "fontSize",
    "label": "Font Size",
    "type": "number",
    "defaultValue": 180,
    "min": 40,
    "max": 300,
    "step": 2
  }
]
```

For Motion Graphic assets, `asset.properties` is always an array. The object above is one editable property entry inside that array.

## Asset-Level Changes

When the schema changes, update the asset's `code` and `properties` in the same `edit_asset` call. Cross-validation runs: if code reads `props.x` and `x` isn't in properties (or vice versa), the call fails.

1. `inspect_asset(assetId=..., includeCodeFile=true)`
2. Read and locally edit the returned code file to use the target key from `item.props`
3. `edit_asset` with `codeFile` and `json` containing the new `properties` array
4. If a key was renamed, migrate affected item overrides to the new key

Keep keys stable when possible — renames create migration work.

## Item-Level Changes

Prerequisite: the key must already exist on `asset.properties`. If it doesn't, do not use `edit_item` for this — go to "Promoting Hardcoded Values" or "Asset-Level Changes" first.

`edit_item` updates carrying `propertyOverrides` use **PATCH semantics**: the object is merged with the item's existing overrides. You do NOT need to read the item first.

- Send only the keys you want to change
- A value of `null` removes that key (falls back to the asset default)
- `propertyOverrides: null` on the whole field clears all overrides

```json
{ "propertyOverrides": { "titleText": "Episode 3" } }
```

```json
{ "propertyOverrides": { "accentColor": null } }
```

```json
{ "propertyOverrides": null }
```


### references/revising-existing-mg.md

# Revise an existing MG

For property, placement or localized source changes, reuse the accepted style
and reference evidence; no new style confirmation or catalog scan is needed.

Any time you're about to edit an asset's editable properties, a placed item's property overrides, or promote a hardcoded value the user wants to tweak, read [Property changes](property-changes.md) completely before choosing the edit scope.

When modifying existing code, preserve property keys and expose missing
text/font/color/transparency controls instead of hardcoding them.

**NEVER write MG code from scratch.** Use `submit_motion_graphic` for new MG generation. This workflow is ONLY for modifying existing project MG code.

Before modifying existing MG source code, read [Runtime code rules](runtime-code-rules.md) completely. When the code validates but the visual result is wrong, or you are stuck on a tricky pattern, also read [Debug workflow](debug/workflow.md) completely. For a known failure class, read its directly linked case completely as well: [Font debugging](debug/fonts.md) for font mismatches, [Masking](debug/masking.md) for cutouts and mask-like transitions, or [Compositor promotion](debug/compositor-promotion.md) for flicker, missing geometry, or stale-looking frames.

Asset code and defaults are shared by all items that reference that asset.
Item property overrides and source references belong to one placed item.
On Desktop, an edited local copy can be imported as a distinct asset with `push_asset`; changing
one Motion Graphic item's `assetId` with `edit_item` leaves other references on
the original source. Local code editing/importing is separate from image, video,
music and voice generation jobs.

Route an existing-MG change before choosing tools:

1. Position, size, timing, crop, or layer order of one placed instance: use `edit_item`. Do not read source code.
2. Text, color, font, media, boolean, or numeric value already exposed by the asset schema: use `edit_item propertyOverrides` for one instance or `edit_asset propertyDefaults` for the asset default. Do not read source code.
3. Internal animation, easing, layout, element order, or a new editable property: use the file-native workflow below. Do not start a generation job.
4. A fundamentally different visual mechanism, information structure, or overall design: use `submit_motion_graphic` to redesign it.

File-native revision workflow for updating the shared asset:

1. `inspect_asset` with the MG `assetId` and `includeCodeFile: true`. It materializes the source in the active Desktop agent workspace and returns its path, byte size, and property schema.
2. Read the returned path once, then use native `Edit` for the smallest localized source change while preserving unrelated behavior and editable properties.
3. `edit_asset` with `action=update`, the same `assetId` and `codeFile`. Do not put the full source in `json.code`; the Desktop tool reads the edited workspace file and validates the update.
4. If the source has changed since inspection, materialize it again and reapply the localized edit instead of overwriting newer changes.
5. Use `preview_timeline` with the viewer view for entry, settled state, and exit (or the exact user-reported failure frame) before claiming the visual change is complete.

When replacing an MG on the timeline, keep the previously accepted asset
in the media pool unless the user requested cleanup.

When replacing an old transparent-MG-plus-solid fallback with an opaque MG,
remove both obsolete timeline items. Use the MG's editable background properties.
If generation fails, retry, use a suitable existing MG or report the blocker.


### references/runtime-code-rules.md

# Desktop MG runtime and revision rules

Preserve the inspected asset's source format, confirmed Design Style, dimensions,
property keys and unaffected behavior. Change them only when the requested edit
requires it. New generation uses `submit_motion_graphic`; this reference covers
localized revisions of existing assets.

Load `create-motion-graphics` and read `references/runtime-api.md` relative to
that Skill’s directory before selecting libraries or changing the entry interface. Desktop uses Flux's
native validation, not the Web export validator. HTML exports its lifecycle and
reads resolved `props`; Remotion supports JS/JSX, TS/TSX, imports, exports and
relative modules. Preserve a working legacy injected-globals component rather
than converting its format for an unrelated edit. Do not impose Web-only bans on
imports, `Sequence`, `AbsoluteFill`, inline expressions or root elements.

Keep animation deterministic at arbitrary frames, including seeking and export.
For Remotion, read frame from `useCurrentFrame()` and editable values from
`item.props`. Match schema keys and declared defaults, expose user-editable text
and colors, and bind media properties to current-project asset IDs. Handle empty
media selections. Use supported fonts and check longer copy and animated bounds.

When the user has provided or approved an image of a subject (character, product, logo, or photograph), use that image as an image asset in the Motion Graphic and display it with `<Img>`, cropping or masking as needed. Do not redraw it with shapes or code. If it cannot be used as is, tell the user before making a new version.

For linked multi-file assets, edit the entry and supporting modules together in
their existing source layout. `edit_asset codeFile` reads one file; a copied
entry alone does not include its siblings. Keep source files available for
playback and export.

Apply changes through [Revise an existing MG](revising-existing-mg.md), updating
code and schema together when necessary. See [Property changes](property-changes.md)
for defaults versus per-item overrides. Inspect the composed entry, settled
state and exit; a successful update or thumbnail does not prove playback.


---

## create-pixel-processor

---
name: create-pixel-processor
description: |
  Apply effects, color, masks and transitions to existing footage in ChatCut (特效/转场/调色/蒙版/抠像/去背景). Use for built-ins and custom pixel code.
---

# Create Pixel Processor

Pixel processors are programmable treatments of existing frames: reshape, recolor, mask, reveal or decorate the live footage using explicit rules, time and editable controls. Their strength is a controllable, repeatable treatment of the existing picture. A Pixel Effect can also consume supported native analysis, such as tracking, landmarks, mattes, depth or audio beats, supplied separately by the host.

Choose from the intended result and available inputs:

| Example request                                                          | Useful starting route                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Adjust exposure, apply a LUT, use an ordinary mask or named preset       | Existing Color controls or built-in treatment; follow the live Library/tool result.                                                                                                                                                          |
| Make this clip look like a reference image or another shot               | Color Match on the clip (`edit_item` colorMatch, the Inspector's Color Match) with the reference from the media library or another clip on the timeline (`referenceItemId`); one call can match several clips to the same shot.              |
| Design a distinctive distortion or reveal around this footage            | Author a Pixel Effect that transforms the live input. Ordinary looks such as scanlines can use a fitting built-in.                                                                                                                           |
| Keep a blur or decoration attached to a moving face/object               | Use a fitting built-in, or a Pixel Effect consuming supported native analysis/selection. A Motion Graphic can use tracking when the decoration needs editable text.                                                                          |
| Recolor only one region, such as the sky, a face or the background       | A Color correction with its own Mask on the clip (`edit_item` color.corrections[].mask, the Inspector's local layer); inspect_item module "color" explains it.                                                                               |
| Design a transition between these two shots                              | Author a Pixel Transition using both current inputs and their source handles.                                                                                                                                                                |
| Repair a thin line on a smooth wall with known clean neighbouring pixels | A confined local Pixel Effect may suffice; inspect the repaired region through motion.                                                                                                                                                       |
| Replace a person, invent a location or fill complex unseen scenery       | Use video-gen for synthesized content, or composite supplied or generated replacement imagery, such as a background behind a cutout, when it supports the task. An arbitrary missing scene is not reconstructed merely by applying a filter. |
| Trim/reorder speech, change timing or set a fixed crop/reframe           | Use Script/timeline edits and existing clip controls. A crop that follows a moving subject can be a Pixel Effect driven by native tracking.                                                                                                  |
| Create an editable 3D title or standalone animated scene                 | Use create-motion-graphics. A Pixel Effect can later treat that rendered image.                                                                                                                                                              |

These routes can be combined. Judge what needs to be generated, what can be treated from existing inputs, and what must remain editable. The wall-repair example is conditional on a usable surface; it is not an automatic wire-removal capability. Custom effects are source-code assets; reuse existing library assets when they fit.

For a custom processor, write a local Web (`.ts`/`.js`) or HTML (`.html`) entry and supporting files. Import it with `push_asset`, then apply it with `edit_item` when the user wants it on footage. This runs authored code in Flux/Blink without submitting a generation job.

Create and revise pixel processors directly in the main agent, including when `delegate_task` is available. Own the design, source, import, placement and review in the same context. Do not delegate ordinary pixel effects or transitions. Audio processors and caption templates follow their separate workflows.

## Choose the treatment

Choose the route from the user's intent before browsing:

- Ordinary polish, named presets and parameter adjustments: use built-ins. Search the relevant category/query directly; returned `use` instructions are sufficient to apply a match. Read detail only for missing information, not as a mandatory step for every candidate.
- A request to design a distinctive entrance, exit, or chapter transition is a creation task even if the user never says HTML or "custom". Use the live footage as the material for an original design; do not reduce it to a stock zoom plus fade simply because those are available. Load this skill, inspect representative footage and author the processor directly. Existing-input entrance/exit animation is a pixel effect; connecting two shots is a pixel transition.
- A request merely to add a transition can still use a fitting built-in. Do not treat every mention of animation or "smooth" as a mandate to author code. Honor a named preset or an explicit request to reuse built-ins.

For Desktop Color, zoom, Mask Portrait/Smart Object and LUT file resources, read [Desktop built-in recipes](references/builtins.md) before applying them. For cutout, discover Mask in the live Library and follow its advertised placement and input shape. Other hosts may use different IDs, resource types and placement fields. Segmentation should reuse the host's native cutout when available. For original design, start from the request and footage; catalog enumeration is not a required creative phase.

When one imported video contains baked-in cuts, use `detect_scene_cuts` on its placed video item before actor tracking, smart cutout, or shot-specific grading. Review doubtful boundaries, pass the returned `splitItemArguments` to `split_item`, then use its `newIds` to treat each shot separately. Do not estimate hard cuts from sparse screenshots or track across unrelated shots. The detector analyzes every decoded frame; motion, flashes, dissolves, and similar-looking cuts can still need review.

- A **pixel effect** transforms one live input. It can target a clip or a track range.
- A **pixel transition** combines two adjacent clips at a cut. It needs both endpoint item IDs and available source handles.
- A standalone scene without input footage belongs in the Motion Graphic workflow.

Choose the runtime before authoring. Use Web for shader-based image processing, especially when a tracking observation drives a crop, mask, warp, or decoration. Use HTML when DOM, Canvas 2D, text layout, or browser libraries materially simplify the treatment. Read the matching [Web processor contract](references/web-contract.md) or [HTML processor contract](references/html-contract.md). When the treatment needs native analysis or mattes, also read [processing capabilities](references/processing-capabilities.md). Extend the examples to the intended visual treatment, rather than substituting a pre-rendered video or unrelated overlay.

## Design intent

Before implementation, briefly state the intended viewer experience and how it serves the user’s request and available footage. Use this intent to guide composition, motion, timing, and the relationship between the inputs. Make these choices form a coherent whole; choose the visual language to suit the request, without assuming a preferred style or a required set of techniques.

Treat the first implementation as a draft. Compare rendered output with the stated intent, identify concrete gaps, and revise the source and validate again. Successful execution alone does not establish that the design works. When reference footage is unavailable, state that limitation rather than inventing observations about it.

For an entrance built from newspapers, cards, posters or frames, make the live input part of the main composition: put the current footage inside its principal picture area and animate that surface into the final shot. Do not replace the subject with a drawn silhouette or placeholder portrait, or count a full-screen input hidden behind unrelated overlays as integration. Draw the current input each frame through the intended crop, mask and transform. Review the intermediate composition, not only whether the original shot returns at the end. Apply this when the treatment calls for picture-bearing surfaces; it is not a requirement that every effect use cards.

### Bad case: decorative flash mistaken for a designed entrance

In a software-update talking-head video, a slatted reveal added lime outlines, blur/zoom and a bright lime sweep merely because the subtitles used lime. The user rejected the flash as cheap-looking. Matching an accent color does not justify a light effect, and “cool / 炫酷” is not a request for glow or a sweep. Build the entrance around the live picture's composition, reveal order and settling. Omit decorative flashes by default unless the requested aesthetic or a clear compositional purpose supports them; this is not a blanket ban on expressive lighting.

## Source organization

Keep the processor **self-contained as a directory**, with a clear entry and local dependencies. Web source is import-free; HTML may use local modules and resources. Prefer focused files when distinct responsibilities emerge, so the entry remains easy to read and individual concerns can be revised independently. Choose boundaries from the implementation rather than a fixed file list or file-count target. A small processor may remain in one file.

Keep related implementation together, make dependencies explicit through local imports, and avoid duplicating state or introducing abstractions only to split files. Validate and review through the entry after changes to any supporting file.

## Author, import, apply

The Agent working directory is `<project>.chatcutproject/workspace`. Write reusable effect source under `<project>.chatcutproject/assets/pixel-effect/` and transition source under `<project>.chatcutproject/assets/pixel-transition/`, using the actual open project path from the runtime context. Choose your own descriptive subdirectory and entry filename (for example `face-focus/effect.ts` or `panel-fold/transition.html`); neither must be a UUID or `index.html`. Keep related resources together and avoid overwriting existing processors. These are authored source files, not the asset metadata JSON files managed by Project tools. `push_asset` generates the asset UUID independently and records the path without moving files. Do not create an asset UUID yourself or rename the directory after import. A Web entry defines an `EffectProcessor` or `TransitionProcessor` subclass; an `.html` entry must contain exactly one module script that default-exports `mount`.

```json
{
  "filePath": "/absolute/MyProject.chatcutproject/assets/pixel-effect/prism/effect.html",
  "type": "pixel-effect",
  "name": "Prism",
  "capabilities": [{ "id": "subject", "type": "face-tracking" }],
  "properties": [
    {
      "key": "strength",
      "label": "Strength",
      "type": "number",
      "defaultValue": 0.25,
      "min": 0,
      "max": 1,
      "step": 0.01
    }
  ]
}
```

Call `push_asset` with that object. Use `type: "pixel-transition"` for a transition. Desktop selects `{kind:"web"}` from a `.ts`/`.js` path and `{kind:"html"}` from an `.html` path, then keeps that source linked. Width, height and duration are supplied by the target composition, not import parameters. Import runs matching native Flux validation before registering the asset. Check each returned result for success before using its asset ID. On validation failure, use the returned diagnostics to fix the source and retry `push_asset`; no asset is created for the failed entry.

`capabilities:[{id,type,condition?}]` declares native dependencies on the asset. The chosen `id` names the render context field (`subject` above means `ctx.subject`); it is not inferred from the capability type. Optional conditions are static boolean expressions over declared editable properties. Declare every dependency the source consumes. Pixel Transitions do not accept capabilities. Read [processing capabilities](references/processing-capabilities.md) for supported types, instance source bindings, base face/body observations and unavailable results. The legacy `processingCapabilities:string[]` field is rejected. Never simulate tracking with hard-coded coordinates, sparse screenshots, or many static clip splits when a native tracking capability matches the request.

Desktop pixel effects can attach directly to visual items, including `motion-graphic` and `svg`, using `targetItemId`. A block effect processes the underlying track composite, so do not substitute it for an item effect merely because the item is a Motion Graphic. Effect-specific target restrictions still apply. On other hosts, use the placement fields and supported targets in their live tool schemas.

For application, read the affected timeline with `preview_timeline` and inspect the relevant items. Use returned IDs, not guessed ones:

```text
edit_item({adds:[{type:"pixel-effect",assetId:"<asset-id>",targetItemId:"<clip-id>",propertyOverrides:{strength:0.35}}]})
edit_item({adds:[{type:"pixel-effect",assetId:"<asset-id>",trackId:"<track-id>",startFrame:90,durationFrames:60}]})
edit_item({adds:[{type:"pixel-transition",assetId:"<asset-id>",outgoingItemId:"<outgoing-id>",incomingItemId:"<incoming-id>",durationFrames:24}]})
```

A failed transition placement may require a shorter duration or more clip handles. Do not silently move unrelated clips. Importing a reusable asset alone is enough when the user only asks to create an effect.

## Properties and revisions

`asset.properties` is an array defining controls. Pixel processor property types are `number`, `boolean`, `color`, `select`, and `vec2`; do not use Motion Graphic-only property types. Resolved defaults plus the applied item's `propertyOverrides` arrive as `props` in `update({props, revision})`. Read them there, with sensible fallbacks, and render using the latest values.

Use `edit_asset` to update the asset's property schema and `edit_item` for a particular instance's overrides. Edit the linked source and supporting files directly for code changes. Do not send HTML through `edit_asset.code` / `codeFile`, which follows the legacy TypeScript source-materialization path. Inspect the asset path before changing an existing asset, and preserve its runtime.

## Verify what the viewer sees

A successful import proves registration, not visual correctness. Apply the effect to representative footage and use the available timeline/asset frame preview tools to inspect the beginning, middle, and end; seek backward as well. For transitions, check that the endpoints exactly match outgoing and incoming frames without flashes or residual layers. Check both live-input motion and editable-property changes. Judge visual fit as well as correctness: if removing a flash, sweep or glow leaves the intended entrance intact and makes the subject clearer, remove it instead of treating extra activity as polish.

When native Flux validation is available, validate the matching runtime kind and path through `validation.validatePixelEffectCode` or `validation.validatePixelTransitionCode`. This uses the native processor and deterministic probes; it does not replace visual review. Surface actual import/render errors, fix the source, and verify again. If native execution is unavailable, label browser-only previews as such rather than claiming the effect works in Desktop.

Assess motion and timing through continuous playback when available. Sampled frames support visual inspection but do not prove temporal quality; report what was actually observed and leave unverified aspects explicit.


### references/builtins.md

# Desktop built-in pixel processing

These examples use ChatCut Desktop contracts. Other hosts should follow their live Library results and tool schemas rather than reuse these IDs or placement fields.

### Zoom on a clip

For a whole-clip effect, pass `targetItemId`; it follows that clip. For part of the clip, also pass its absolute timeline `startFrame` and `durationFrames`.

```text
# Zoom on the entire video clip
edit_item({adds:[{type:"pixel-effect",assetId:"builtin:effect-zoom",targetItemId:"<clip-id>",propertyOverrides:{magnification:1.5,shape:"hold"}}]})

# Zoom on a sub-range of the clip (e.g. frames 90–150 only, a punch zoom on a beat)
edit_item({adds:[{type:"pixel-effect",assetId:"builtin:effect-zoom",targetItemId:"<clip-id>",startFrame:90,durationFrames:60,propertyOverrides:{magnification:2,shape:"punch"}}]})
```

Use `preview_timeline({views:["timeline"],tracks:["V1"]})` to obtain track item ids and timeline-frame ranges. Use `inspect_item({itemId:"..."})` when exact item detail is needed.

| Key             | Type   | Range / values                             | Default | Notes                                        |
| --------------- | ------ | ------------------------------------------ | ------- | -------------------------------------------- |
| `magnification` | number | 1–4                                        | `1.5`   | Zoom factor; 1 = no zoom, 2 = 2× in          |
| `focalPointX`   | number | 0–1                                        | `0.5`   | Horizontal focal point (0 = left, 1 = right) |
| `focalPointY`   | number | 0–1                                        | `0.5`   | Vertical focal point (0 = top, 1 = bottom)   |
| `shape`         | select | `punch` / `hold` / `slow-push` / `instant` | `hold`  | Animation curve                              |
| `easeInFrames`  | number | 0–60                                       | `8`     | Frames to ramp in                            |
| `easeOutFrames` | number | 0–60                                       | `8`     | Frames to ramp out                           |

Omit `propertyOverrides` entirely for default zoom. Send only the keys you want to change — patch semantics.

Zoom uses the supplied focal point; it does not infer a face target. Discover
current video source processors through
`inspect_item` rather than assuming a fixed catalog.

### Native clip stabilization

Video and GIF Items use the existing native clip settings:

```text
edit_item({updates:[{id:"<clip-id>",stabilization:{enabled:true,strength:0.7,smoothingDurationSeconds:0.5,cropPolicy:"auto"}}]})
```

Patch only fields you intend to change. Omitted fields keep saved values or native
defaults; `enabled:false` bypasses while retaining settings, and `stabilization:null`
clears them. `cropPolicy:"transparent"` keeps uncovered edges instead of auto-cropping.
Use `inspect_item` for the saved settings and available processing state, then
review the actual preview/export. A configured setting does not by itself prove
acceptable shake reduction, framing or source fidelity. This route transforms the
original source; it does not submit a paid generative recreation.

### Mask on a visual Item

Search `browse_library({category:"effects",query:"mask"})` and follow the Mask entry's use instructions. On Desktop with inline Mask, inspect `builtin:item-mask` for templates. Attach Portrait to a video or image with an Item update:

```json
{
  "updates": [
    {
      "id": "<video-item-id>",
      "mask": { "nodes": [{ "kind": "portrait" }] }
    }
  ]
}
```

The new node inherits its owner's range and intersects the default opaque
coverage. To keep a stationary prop alongside Portrait, add a Pen or Rectangle
node with `operation:"union"` and a source-normalized selection. Use explicit
node IDs when adding several shapes of one kind. Sparse node updates preserve
other nodes. Inspect the item for current IDs, parameters and selection.
Each Mask supports one node of each generated kind (Portrait, Smart Object and
Depth). One Smart Object node can retain multiple prompted objects.
For older Desktop versions that advertise a standalone Mask effect, use the
placement and schema returned by their own Library.

For Chroma Key, add a `chroma` node with `invert:true` to keep the pixels outside
the selected screen color. Sample the actual screen. Adjust the color range,
softness and spill against the replacement image, checking that the subject
stays opaque and the rim holds through movement.
On uneven backing, intersect inverted keys sampled from the lit and shaded
areas. Use distinct IDs for the keys. Chroma spill correction can change colors
throughout the retained foreground, including a green garment restored by
another node. Turn it off when it changes a color that belongs in the shot.

For a moving prop, add a `smart` node and use `select_matte_object` with the owning
`itemId` and the absolute timeline `frame` used to choose the points. Inspect the
original source frame at the corresponding source time before choosing them.
Normalize positions against the source dimensions before any crop or transform.
Use separate increasing `step` values for separate selection strokes and add
exclusion points where a selection includes background. Review each intended
object, since the model can group nearby surfaces. Reuse the live tool schema
when targeting a different Desktop version.

Portrait starts automatically, and the Smart Object response may report
processing. Review the actual composited frames after preparation, including
the subject's edges and any props through motion. A saved node or a selection
preview alone does not establish the result.

### Desktop Color

Color, including Film Effects such as grain and vignette, is a fixed setting on each visual Item, not an Effect or Asset. Searching the Library for a control (`browse_library({category:"effects",query:"grain"})`, or exposure, temperature, curves) returns its `color:*` section; the entry's `fields` give accepted ranges and defaults. `inspect_item` reports the Item's current `colorGrade`. Patch only the fields you change:

```json
{ "updates": [{ "id": "<clip-id>", "color": { "exposure": 0.3 } }] }
```

`highlights` and `shadows` lift or deepen bright and dark areas without flattening their local contrast. `clarity` changes midtone local contrast; a negative value softens the crisp, over-sharpened texture of generated video while strong edges stay. All three run from -1 to 1.

New Color starts neutral (`inputProfile:"none"`, `coreLook:"neutral"`). Changing a non-false value enables its containing switches unless the patch explicitly disables them. Writing false leaves containing switches unchanged; reapplying an unchanged/default value can be a no-op. To enable grain at its defaults, explicitly set `color:{enabled:true,filmEffectsEnabled:true,grainEnabled:true}`. Camera input remains independent of Creative Look. Grade visual Items, including a placed nested Timeline; the Timeline itself has no Color.

### Desktop LUT library

Import a `.cube` or `.3dl` file with `push_asset`:

```json
{ "filePath": "/absolute/look.cube" }
```

The import registers a standalone file-backed pixel effect and adds the file to the shared local LUT collection. Use the returned `library.id` content hash for Color; the project `assetId` identifies the standalone effect. Existing shared LUTs and built-in looks can be found through `browse_library({category:"luts"})`; a listed built-in look is installed on first use. An ID that is not listed is rejected.

```json
{
  "updates": [
    {
      "id": "<clip-id>",
      "color": { "lookLut": "<library-id>", "lookLutIntensity": 0.8 }
    }
  ]
}
```

Use `sourceLut` for the input LUT and `lookLut` for the creative LUT, each a LUT ID from `browse_library({category:"luts"})`; `inspect_item` reports them with the other `colorGrade` fields and defaults. Replace or clear the relevant reference to change a LUT while preserving the rest of the grade.

### Desktop effect placement

- Clip effects use `targetItemId` and follow that item. Optional range fields limit coverage within the clip.
- Track effects use `trackId`, `startFrame` and `durationFrames`; they process the composition below that track during their range.


### references/html-contract.md

# Flux/Blink HTML pixel processor contract

This is the HTML runtime contract, not the Web shader processor contract. HTML uses DOM image inputs; it does not provide `inputTexture`, `outgoingTexture`, or a shader `renderPass` context.

## Lifecycle and inputs

- Effect: `export default function mount({root, input, props, timeline, viewport})`.
- Transition: `export default function mount({root, outgoing, incoming, props, timeline, viewport})`.
- Return a controller (or a Promise for one) with `render({frame, progress, timeSeconds})`, `dispose()`, and optionally `update({props, revision})`.
- `viewport.width` / `height` are logical viewport dimensions; input `naturalWidth` / `naturalHeight` describe the bound frame raster. `timeline` supplies `fps`, `durationFrames`, and `durationSeconds`. Frame and time are local to the effect/transition. Progress spans its duration.
- Inputs are host-owned `HTMLImageElement`s, refreshed before each `render`, and invalid during `mount`. They are hidden outside `root`. Draw them with Canvas `drawImage`; never remove them, set `src`, change their attributes, or replace current input with an earlier snapshot.
- Only the authored `root` is captured. Query within `root`, size output to the viewport, and draw the input explicitly when it should remain visible.
- Reconstruct each frame from the supplied time/progress. Avoid accumulated transforms, wall-clock time, requestAnimationFrame loops, unseeded randomness, or playback-history dependence. Seeking backward must reproduce the same image.
- Use `update` for resolved properties. Mount receives an initial object that must not be relied on for all later values.
- Inputs/output are encoded SDR sRGB. Pixel Effects may declare native processing capabilities at asset import; see [processing capabilities](processing-capabilities.md). Pixel Transitions do not receive them.

## Organizing the implementation

The examples below are deliberately compact demonstrations of the lifecycle, not a preferred visual style or a requirement to use one file. For a larger processor, keep the HTML entry readable and move independent responsibilities into focused local files. “Self-contained” means the resource directory contains its dependencies; use the local module support described below rather than packing everything into the entry.

## Canvas effect entry

This minimal example modifies live input saturation. Use it as a structural reference for more distinctive visual treatments.

```html
<!doctype html>
<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
<canvas></canvas>
<script type="module">
  export default function mount({ root, input, viewport }) {
    const canvas = root.querySelector("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D unavailable");
    let strength = 0.25;
    return {
      update({ props }) {
        strength = Math.max(0, Math.min(1, Number(props.strength ?? 0.25)));
      },
      render({ timeSeconds }) {
        const { width, height } = canvas;
        ctx.resetTransform();
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.filter = `saturate(${1 + strength})`;
        ctx.drawImage(input, 0, 0, width, height);
        ctx.restore();
      },
      dispose() {
        canvas.remove();
      },
    };
  }
</script>
```

## Two-input transition entry

This example wipes to the incoming frame. Clear inside the clipped incoming area so input alpha remains correct. Progress zero is exactly outgoing; one is exactly incoming.

```html
<!doctype html>
<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
<canvas></canvas>
<script type="module">
  export default function mount({ root, outgoing, incoming, viewport }) {
    const canvas = root.querySelector("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D unavailable");
    return {
      render({ progress }) {
        const { width, height } = canvas;
        const p = Math.max(0, Math.min(1, progress));
        const eased = p * p * (3 - 2 * p);
        ctx.resetTransform();
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(outgoing, 0, 0, width, height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width * eased, height);
        ctx.clip();
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(incoming, 0, 0, width, height);
        ctx.restore();
      },
      dispose() {
        canvas.remove();
      },
    };
  }
</script>
```

## DOM, modules and WebGL

The entry contains markup, scoped styles and exactly one module script, inline or referencing a local path. Local JS/TS, JSON, CSS and GLSL imports resolve within the resource directory; relative GLSL imports yield source strings. Bare imports must come from the bundled HTML module registry (for example Three.js or GSAP); arbitrary npm, remote scripts and remote stylesheets are unavailable. Bundle local assets beside the entry and avoid runtime network dependencies.

DOM overlays, clipping, Canvas 2D and WebGL may be combined within the root. Native image inputs have no ordinary response URL and cannot be passed directly to `gl.texImage2D`. For WebGL, draw each live input to a staging Canvas during every render, then upload that Canvas as the texture source. Transitions need separate staging surfaces for their two inputs. Reuse allocations; release owned GL textures, programs, buffers and listeners in `dispose`.

If using an animation library, keep it paused and seek it to the supplied frame/time. Native mounting/font readiness can be asynchronous; return the mount Promise rather than drawing before resources are ready. Throw actionable errors on initialization failure rather than silently producing a blank frame.


### references/processing-capabilities.md

# Pixel Effect processing capabilities

Pixel Effects consume native analysis of original media independently of their live pixel input. Declare dependencies at import with `push_asset.capabilities`; `processingCapabilities:string[]` is obsolete and rejected.

```json
{
  "filePath": "/absolute/project.chatcutproject/assets/pixel-effect/face-follow/effect.html",
  "type": "pixel-effect",
  "name": "Face Follow",
  "capabilities": [{ "id": "subject", "type": "face-tracking" }],
  "properties": []
}
```

The declaration `id` chooses the render namespace: this example reads `ctx.subject.faces`, not `ctx.faceTracking.faces`. IDs are unique JavaScript identifiers, at most 128 characters, and cannot collide with runtime fields such as `input`, `frame`, `props` or `processing`. Declare at most 64 dependencies. Optional `condition` is a static boolean expression over declared editable property keys, such as `followSubject === true`. Condition properties cannot be keyframed. Undeclared namespaces are absent; disabled declarations expose fresh unavailable results. Never reuse the previous frame's observations.

Use the live `push_asset` description for types admitted by the installed Flux runtime. Pixel Transitions do not accept capabilities.

| Type                                       | Current result at `ctx[id]`                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `face-tracking`                            | `{faces}` with bounds, confidence and five named facial keypoints                                |
| `beauty-analysis`                          | Appearance frame with `faces`, including 106 source-normalized `[x,y]` points per face           |
| `body-analysis`                            | Appearance frame with `bodies`, including 18 `[x,y,confidence]` points per body                  |
| `face-analysis`                            | Dense face `landmarks`, metric `matrices`, source dimensions and timestamp                       |
| `pose-analysis`                            | Pose `landmarks`, metric `worldLandmarks`, source dimensions and timestamp                       |
| `hand-analysis`                            | Hand `landmarks`, `worldLandmarks`, `handedness`, source dimensions and timestamp                |
| `person-segmentation`, `hair-segmentation` | Category probability `analysisImage` and `maskRects`, source dimensions and timestamp            |
| `planar-tracking`                          | Selected plane: `status`, current `quad`, seed-to-current `homography`, `score`, `targetId`      |
| `object-tracking`                          | `{rect}` for a confirmed selected object                                                         |
| `camera-motion`                            | `{pose,observation}`; `pose.transform` maps a scene point's source UV to the current frame       |
| `beat-tracking`                            | `null` or `{beats:[{beat,timestamp}]}`; timestamps are microseconds relative to the Effect start |
| `portrait-matte`, `smart-object-matte`     | HTML `matteImage` / Web `matteTexture`, plus `matteWidth`, `matteHeight`                         |
| `depth-matte`                              | HTML `depthImage` / Web `depthTexture`, plus `depthWidth`, `depthHeight`                         |

Camera Motion's `pose.transform` `[a,b,c,d,e,f]` moves a scene point from its source UV on the identity frame (the first frame of the continuously analysed source range) to where it appears now: `u'=a*u+b*v+c`, `v'=d*u+e*v+f`, with UV from the top-left corner. When the camera pans right, scene points move left and `c` decreases. `translation` is only `(c,f)` and includes the offset caused by scale and rotation about the corner, so it is not the pan. To follow the scene, map a point through the whole transform; to hold the scene still (camera lock), draw the input through its inverse. The create-motion-graphics processing reference shows a scene-locked title and the accuracy limits.

## Face and body observations

`faces:null` / `bodies:null` means unavailable. `[]` means analysis completed and found no subject. Face Tracking supplies five named keypoints; Beauty's face `points` supplies 106 landmarks and is a different contract. Body points carry individual confidence, which the authored treatment must check. Coordinates use the display-oriented original source, not the canvas or a preceding Effect's warped output. Convert through the clip crop/placement yourself and account for Effect ordering.

```js
render(ctx) {
  const faces = ctx.subject?.faces;
  const face = Array.isArray(faces) && faces.length
    ? faces.reduce((best, candidate) => {
        const area = (v) => Math.max(0, v.bounds.right - v.bounds.left) *
          Math.max(0, v.bounds.bottom - v.bounds.top);
        return area(candidate) > area(best) ? candidate : best;
      })
    : null;
  // Draw the current input first; absent analysis leaves that input unchanged.
  canvasContext.drawImage(input, 0, 0, width, height);
  if (!face) return;
  const x = (face.keypoints.leftEye.x + face.keypoints.rightEye.x) / 2;
  const y = (face.keypoints.leftEye.y + face.keypoints.rightEye.y) / 2;
  drawDecoration(x * width, y * height);
}
```

Declare Beauty as `{id:"people",type:"beauty-analysis"}` and read `ctx.people?.faces?.[0]?.points`; Body similarly uses `ctx.pose?.bodies?.[0]?.points` for a declaration named `pose`. Select subjects deterministically by returned identity/geometry. The 88 auxiliary facial points are derived by Flux's geometry helper; do not expect them in raw `extra`. Treat optional `skin`, `retouch`, `blemish`, `flow`, `fitting` and fitting-camera fields as nullable/empty. A plain custom declaration requests base detection; it does not activate built-in Beauty settings, makeup, skin segmentation or fitting. Those extra demands depend on the engine's appearance settings contract and are not general declaration options. Do not invent `skin:true` or `fitting:true` fields on `push_asset.capabilities`.

Seek behavior must be deterministic. Do not accumulate smoothing or author fake coordinates when observations are unavailable.

## Source selection and binding

Each capability selects its own original compatible source. An Item target prefers that Item when compatible; otherwise the normal compatible-source scan starts at its track and proceeds downward. A track target scans that track and lower tracks. Bind a specific source track on the placed Effect with:

```text
edit_item({updates:[{id:"<effect-id>",type:"pixel-effect",capabilities:[{id:"subject",trackId:"<source-track-id>"}]}]})
```

The binding `id` must match an asset declaration. The array replaces all bindings; preserve sibling entries. `[]` restores automatic selection. An omitted array preserves existing bindings. An explicitly chosen track without compatible active media gives unavailable analysis, with no fallback to another track. Beauty, Body, Portrait, Depth and Smart Object impose the installed engine's target restrictions; in the released SDK these Pixel capabilities require an Item target. Use Video/Image/GIF for Beauty/Body, Video/Image for Portrait/Depth, and Video/Image/GIF for Smart Object. Camera Motion needs Video; Beat Tracking needs decoded Audio or Video sound.

When the installed Pixel Effect catalog lists `planar-tracking`, declare `{id:"surface",type:"planar-tracking"}`. Users click the surface's four corners on the original Video/GIF frame in the Inspector. The instance binding for `edit_item` is `{id,trackId?,selection:{contentSha256,timestamp,quad,sampleRate?}}`: read a source frame with `inspect_asset` `sourceTimes`, pass that source time in microseconds (snapped to the decoded frame) and the four corners as normalized upright `{x,y}` on that frame, in any order. Draw from `ctx.surface.quad` only while its status is `"tracking"`. Preserve the input image for unavailable, missing or lost frames.

Object Tracking and Smart Object Matte additionally need a confirmed source-bound selection on the instance; follow their selection tools rather than guessing a rectangle or trajectory. Source analysis is independent of preceding spatial Effects and is not automatically warped into their output.

## Images, unavailable results and verification

A `camera-tracking` declaration follows a selected head, torso, wrist or custom box on original video. Bind its named instance to the confirmed `selection` (the camera-follow effect exposes it at `propertyOverrides.selection`): `contentSha256`, exact source `timestamp`, and either `part` plus `personId` or `part:"custom"` plus `rect`. For `id:"subject"`, `render(ctx)` receives `ctx.subject.rect` in source UVs, plus nullable `rotationDegrees` and `subjectExtent`. Return the unmodified input or another deliberate fallback when the target is lost. Applying the framing effect is optional.

HTML matte carriers contain premultiplied white with matte alpha. For Canvas 2D, draw the current input into an owned canvas, use `destination-in` with the current matte, then composite. Depth is opaque packed relative depth (R high byte, G low byte), not foreground alpha. Segmentation is an opaque category atlas; use the red-channel probability of each `maskRects` plane, not the atlas alpha. Native-bound images are owned by the current render invocation; do not change their attributes or retain them across frames. Web matte textures carry foreground probability in the red channel. Read `texture(u_matte, uv).r` for `portrait-matte` and `smart-object-matte`, matching native matte processors. Texture alpha can be opaque across the whole image. Use the current `matteWidth` and `matteHeight` to establish availability and sample neighboring texels.

Native import validation receives deterministic unavailable observations. Passing it verifies source and fallback execution; it does not prove that analysis started. Place the Effect on compatible media. Call `inspect_item` with the placed Effect ID and `module:"processing"` to read the native consumer status and per-declaration `capabilityProgress`. Wait for the relevant capability to complete, preserve any source errors, then inspect representative frames and backward seeks when visual quality is in scope. An `unobserved` result supplies no evidence of preparation or completion. Missing inputs must keep a deterministic fallback rather than stale observations or a thrown exception.


### references/web-contract.md

# Web pixel processor contract

Use a Web Pixel Effect for GPU image processing. Its `.ts` or `.js` entry is import-free and defines an `EffectProcessor` subclass. Compile shaders once in `initialize`; render exclusively from the supplied current-frame context so seeks and export are deterministic.

```ts
const shader: ShaderDefinition = {
  id: "passthrough-fragment",
  source: `#version 300 es
precision highp float;
uniform sampler2D u_input;
in vec2 v_texCoord;
out vec4 fragColor;
void main() { fragColor = texture(u_input, v_texCoord); }`,
};

export class Passthrough extends EffectProcessor {
  async initialize(ctx: ShaderInitContext): Promise<void> {
    ctx.compileShader({ id: "passthrough", fragmentShader: shader });
  }

  protected render(ctx: EffectRenderContext): WebGLTexture {
    return ctx.renderPass({
      id: "passthrough",
      textures: { u_input: { texture: ctx.inputTexture, filter: "linear" } },
    });
  }
}
```

The runtime supplies `ctx.inputTexture`, dimensions, timing, resolved `properties`, and declared processing namespaces. Return `ctx.inputTexture` when an optional analysis result is unavailable. Do not retain host-owned textures across calls.

For face tracking, declare `capabilities:[{id:"faceTracking",type:"face-tracking"}]` during `push_asset`, then read `ctx.faceTracking.faces`. A different declaration ID changes that field name. Select the main face deterministically and use normalized landmarks directly as texture coordinates:

```ts
protected render(ctx: EffectRenderContext): WebGLTexture {
  const faces = ctx.faceTracking.faces;
  if (!Array.isArray(faces) || faces.length === 0) return ctx.inputTexture;
  const face = faces.reduce((best, candidate) => {
    const area = (value) =>
      Math.max(0, value.bounds.right - value.bounds.left) *
      Math.max(0, value.bounds.bottom - value.bounds.top);
    return area(candidate) > area(best) ||
      (area(candidate) === area(best) && candidate.confidence > best.confidence)
      ? candidate
      : best;
  });
  const center = [
    (face.keypoints.leftEye.x + face.keypoints.rightEye.x) / 2,
    (face.keypoints.leftEye.y + face.keypoints.rightEye.y) / 2,
  ];
  // Pass center into the shader with ctx.renderPass(...).
}
```

For a declared Portrait or Smart Object Matte, read its `matteTexture` probability from the red channel, `texture(u_matte, uv).r`. Use its positive `matteWidth` and `matteHeight` to check availability.

Properties are read from `ctx.properties`. Web effects also receive `frame`, `time`, `progress`, `fps`, `durationFrames`, and `durationSeconds`. Output is encoded SDR sRGB. Prefer premultiplied-alpha-safe math when changing alpha.

## Animation time

For effect-local animation across Web and Desktop runtimes, compute elapsed seconds from `progress * durationSeconds`. `progress` is the elapsed fraction, clamped to 0–1 across the placed effect's duration. `fps` is the timeline frame rate. The effect duration is described by `durationFrames` and `durationSeconds`. The host samples native analysis through the timeline and source mappings before supplying its current observations.

The Web renderer and Desktop development runtimes containing the local-clock fix expose effect-local `frame` and `time`. Desktop SDK 1.6.16 and 1.6.17 expose absolute timeline values for those two fields. The progress-based calculation below works with both clock conventions.

An entrance or reveal that begins with the effect can use its elapsed seconds directly.

```ts
const elapsedSeconds = ctx.progress * ctx.durationSeconds;
const reveal = Math.min(
  1,
  Math.max(0, (elapsedSeconds - startSeconds) / revealSeconds),
);
```

This timing follows the placed effect when it moves along the timeline. Verify at a placement after frame zero and seek back to its beginning. A two-second effect at timeline second 175 starts with elapsed seconds zero. The HTML runtime supplies its own effect-local `frame` and `timeSeconds` through `render`, as documented in the HTML contract.

Web Pixel Transitions subclass `TransitionProcessor` and consume the runtime's outgoing and incoming textures. Processing capabilities belong only to Pixel Effects, not transitions.

Maintained examples live in Blink's processing Pixel Effects examples; `effect_face_tracking_scope.ts` is the reference for a tracking-driven magnifier. Blink's Pixel Effects documentation owns the engine contract.


---

## audio-processing-gen

---
name: audio-processing-gen
description: |
  Create custom audio effects and transitions (音效处理/均衡器/混响/交叉淡化) as reusable source in a ChatCut project: EQ, filters, saturation, delay and reverb. Use even when ChatCut is unnamed. Speech cleanup and generated speech or music use their own skills.
---

# Audio processing generation

Write the processing module directly. This creates a reusable audio processor, not a backend generation job and not a generated music or speech clip.

First use `browse_library` when a built-in audio effect or transition matches the request. For custom processing, read [the audio runtime contract](references/audio-contract.md), then write a `.ts` or `.js` module in a durable project workspace. Audio processors do not use the HTML pixel runtime.

## Built-in Agent delegation

For a simple change to an existing exposed parameter, the main agent should act directly: change timeline property overrides for a placed instance, or inspect the asset and use `edit_asset` with `action:"update"` and `json.properties` to change asset defaults. Preserve the other property definitions and the same asset ID. Do not rewrite source fallbacks or delegate solely to change a default. When `delegate_task` is available, use it for new processor creation or changes to rendering/audio logic, animation or structure; delegate when unsure how to implement a code change. Pass `request: {action:"start", agent, name, task}`. Set `agent` to the requested `pixel-effect`, `pixel-transition`, `audio-effect`, or `audio-transition`, provide a descriptive `name`, and a self-contained `task` with the goal, media context, timing and controls. The specialist writes source, validates, and calls its restricted `publish_output` tool. Pixel specialists accept their latest rendered output in the publication observations unless review was explicitly skipped; audio specialists require the native synthetic export and may publish without visual observations. Synthetic audio validation is not an audition. Start/revise/resume return `status:"started"` and a `taskId` immediately; this does not mean the asset is ready. Different assets run independently, including after the parent chat is interrupted. Use `track_progress({target:"subagent",action:"wait",taskIds:taskId})` once to obtain the final outcome before claiming completion or placing an asset. The call waits until completion, pause or failure; do not poll. `track_progress` with `action:"status"` checks without waiting and `delegate_task` with `action:"stop"` cancels only that task. Successful completion returns an already imported `assetId`. Use that ID for placement and verification; do not call `push_asset` again. It does not modify the timeline. Native probes do not replace review on representative footage or audio audition. A `status:"paused"` result preserves the source, original SDK session and asset placeholder. Decide whether further work is justified: call `delegate_task({request:{action:"resume",taskId,feedback}})` with a concrete correction plan, or `delegate_task({request:{action:"stop",taskId}})`. Ask the user when intent, tradeoffs or additional cost need their judgment. Do not blindly repeat resumptions. Never bypass a paused task with a direct `push_asset` or a duplicate start. External agents without this tool use the direct author/import workflow below.

External ACP agents do not receive this tool. When it is absent, write and verify the source directly using this skill.

## Declare the asset kind

Call `push_asset` with an explicit `audio-effect` or `audio-transition` type. Desktop identifies the source format; do not supply runtime or ask it to infer the effect/transition kind.

```json
{
  "filePath": "/absolute/project-workspace/audio/telephone.ts",
  "type": "audio-effect",
  "name": "Telephone",
  "properties": [
    {
      "key": "cutoff",
      "label": "Low-pass cutoff (Hz)",
      "type": "number",
      "defaultValue": 3200,
      "min": 200,
      "max": 10000,
      "step": 10
    }
  ]
}
```

`properties` is an array; audio properties support `number`, `boolean`, and `select`. The module receives frozen resolved values as `properties`. Use asset defaults for reusable settings and applied-item overrides for instance settings. Keep linked source files available and edit them directly for revisions.

Check the returned import result before using the asset ID. Import creates a library asset; it does not attach a processor. Audio effects have an item, track, or master target and no independent timeline range. Audio transitions need adjacent audio-bearing clips, enough source handles, and an explicit duration.

Apply imported audio processors with `edit_item`. Audio effects accept exactly one target: `targetItemId` for audio/video, `trackId` for a track, or `target:"master"` for the timeline mix. Audio effects have no frame range. Audio transitions connect adjacent audio/video items on the same track using `outgoingItemId`, `incomingItemId`, and `durationFrames`. Use `propertyOverrides` for parameters. Updates/deletes require the attachment ID and exact `type`. Check the tool result and audition the affected audio before claiming completion.

```text
edit_item({adds:[{type:"audio-effect",assetId:"<asset-id>",targetItemId:"<audio-or-video-item-id>",propertyOverrides:{}}]})
edit_item({adds:[{type:"audio-transition",assetId:"<asset-id>",outgoingItemId:"<outgoing-id>",incomingItemId:"<incoming-id>",durationFrames:12}]})
```

## Verify by listening

Use representative speech or music and compare processed output to the original at matched loudness. Render through Flux natively: on Desktop, `preview_timeline` with `views:["sound"]` renders a timeline range without creating a user export and returns the files with their measured levels; a generic browser graph is only a preliminary check. Inspect the exported signal for non-finite samples, clipping, unexpected silence, clicks and excessive tail/latency. Listen to the result.

For transitions, export both the whole cut and a range beginning inside it. A mid-transition seek must begin at the correct mix, not restart a fade. Test the beginning/end of the clip and the actual output sample rate. Tails never extend the requested timeline/export range.

Report what was authored, whether it was imported/applied, and what was actually rendered or auditioned. Keep a clear distinction between code that looks plausible and a verified native result.


### references/audio-contract.md

# Flux Web Audio module contract

Effects default-export `mount({context, input, output, properties})`. Transitions default-export `mount({context, outgoing, incoming, output, properties})`.

- `context` is the host's `OfflineAudioContext`; input/output values are supplied `AudioNode`s, not samples, textures or DOM images.
- Mount synchronously builds and connects the graph. It must return `undefined`, not a Promise, controller or cleanup function. The runtime owns teardown and recreates the instance after seek, model replacement or output-format changes.
- Connect the supplied inputs to `output`. Do not create an AudioContext or connect to a device/destination yourself.
- `properties` is a frozen object containing defaults and overrides. Do not mutate it. Audio editable property types are `number`, `boolean`, and `select`.
- Prefer native Web Audio nodes. The bundled registry includes Tone.js; arbitrary npm, network imports, DOM/Canvas and HTML entries are not the audio contract. Use a self-contained module; do not assume the HTML local-module resolver is available.
- Bound filter frequencies below `context.sampleRate / 2`, feedback below unity, and output gain to a controlled range. Account for DC, clipping and silence. Do not market a compressor as a true-peak limiter or an EQ as AI speech denoising.
- Item effects process that item's signal before its track bus. Track and master effects process their summed signal and silent blocks while the timeline renders. Effects are ordered by `sortOrder`, then ID.

## Example: band-limited dialogue

```ts
export default function mount({ context, input, output, properties }) {
  const highpass = context.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = Math.min(context.sampleRate * 0.45, 300);
  highpass.Q.value = 0.707;
  const lowpass = context.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = Math.max(
    20,
    Math.min(context.sampleRate * 0.45, Number(properties.cutoff ?? 3200)),
  );
  lowpass.Q.value = 0.707;
  input.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(output);
}
```

## Transition timing and seeks

Transitions receive two stereo signals after item effects and before track effects. Their duration is centered on the adjacent cut and requires source handles. The host augments properties with `transitionStartSeconds`, `transitionDurationSeconds`, and `projectTimeSeconds` in root timeline seconds. `projectTimeSeconds` is the graph's first sample position, including a seek or export starting inside the transition.

Convert authored timeline times to graph-local seconds by subtracting that initial `projectTimeSeconds`. Evaluate the starting gain at that position before scheduling future automation. Do not start from outgoing gain 1 on every mount.

```ts
export default function mount({
  context,
  outgoing,
  incoming,
  output,
  properties,
}) {
  const start = Number(properties.transitionStartSeconds);
  const duration = Number(properties.transitionDurationSeconds);
  const now = Number(properties.projectTimeSeconds);
  if (![start, duration, now].every(Number.isFinite) || duration <= 0)
    throw new Error("Invalid audio transition timing");
  const gainAt = (time, incomingSide) => {
    const p = Math.max(0, Math.min(1, (time - start) / duration));
    return incomingSide
      ? Math.sin((p * Math.PI) / 2)
      : Math.cos((p * Math.PI) / 2);
  };
  for (const [source, incomingSide] of [
    [outgoing, false],
    [incoming, true],
  ]) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(gainAt(now, incomingSide), 0);
    const from = Math.max(now, start);
    const end = start + duration;
    if (from > now)
      gain.gain.setValueAtTime(gainAt(from, incomingSide), from - now);
    if (end > from) {
      const curve = Float32Array.from({ length: 257 }, (_, i) =>
        gainAt(from + ((end - from) * i) / 256, incomingSide),
      );
      gain.gain.setValueCurveAtTime(curve, from - now, end - from);
    }
    source.connect(gain);
    gain.connect(output);
  }
}
```

Equal-power crossfades suit uncorrelated signals; identical/correlated signals can gain level in the middle. Choose constant-gain curves when preserving that level is the intended result. Do not add a gain boost merely to make the processed example sound better.
