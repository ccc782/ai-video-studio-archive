---
name: replace-background
description: Replace backgrounds in fixed-camera video in ChatCut (换背景 / 多机位换背景) while keeping the real performance.
---

# Replace Background

Keep the original performance on the timeline and place an editable background
behind it. Check the source picture, camera motion, existing edit and intended
foreground before choosing a matte. If the user wants a transparent cutout, use
the native Mask workflow in Create Pixel Processor.

## Prepare the view

Use the supplied plate when available. If the user describes a room, use Image
Generation for an empty still. Match camera height, perspective, light direction
and detail to the footage. For separate fixed cameras, reuse one room design as a
reference and make a still for each physical view. Check recognisable landmarks
across cuts. A crop of one camera can use the corresponding crop of its plate.

Use the existing synced edit when available. For unsynced camera originals,
follow AI Multicam Editor. Determine which source covers each selected picture
range from the timeline. Keep existing audio continuous. For a preview on an
existing edit, work on a copy or a separate timeline. When importing audio for
picture-only work that uses no speech text, pass `skipTranscription: true` to
`push_asset`. If the user requests subtitles or translation later, use the
existing transcript or transcribe the audio then.

## Composite

Find Mask in the live Library. Read Create Pixel Processor's Desktop built-in
recipes for the current Mask contract.

- Decide which people and props belong in the foreground. For an ordinary room
  or a screen whose color overlaps the foreground, start with Portrait. Add
  Smart Object for a moving prop or a missed person. An editable shape can
  retain a fixed couch, desk, or mic arm across compatible shots of that view.
  Check how the objects meet the people and whether a selection restores the
  old room. Depth can help a local repair where the distances separate.
- For a screen whose color separates from the foreground, use Chroma Key. Sample
  the backing and check a moving hand or prop. Add a second sample if uneven
  lighting leaves a patch. Check spill against the replacement image and switch
  to the foreground masks if keying or despill alters intended colors.
- Combine overlapping keep regions in one Mask with the default set-mode union
  (pixelwise maximum). Composite the original once. Place a local subtract
  before the next keep region if a later foreground object can occlude that
  patch. Review the final edge at playback speed and on a contrasting plate.
- Place the matching still under each selected picture span. Derive its range
  from the picture item's start and duration. Batch edits where useful. When
  a cut is revised, keep both sides of the background boundary aligned to the
  picture. Verify the actual items and ranges before rendering.

A substantial camera move may need a matched moving plate. Explain visible
sliding when a still cannot follow the source and offer a short test if a
supported approach fits. Source coverage limits which real angles can be cut.

## Verify the shot

Review actual composite frames and continuous motion. Sample angle changes,
contrasty edges, occlusions, and any repaired foreground. Keep the real source
timing and audio and check synchronization on both views. For long edits, also
sample late and around camera restarts before claiming full coverage.

A queued matte or export is work in progress. Inspect the mask's processing
state when available and verify the rendered frames before reporting success.
Give the user a preview and identify unresolved frames or angles. Leave clips,
background stills, and masks addressable for further edits.
