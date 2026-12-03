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
