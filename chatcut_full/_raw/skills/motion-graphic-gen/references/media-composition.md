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
