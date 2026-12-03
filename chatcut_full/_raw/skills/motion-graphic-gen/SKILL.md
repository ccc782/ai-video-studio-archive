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
