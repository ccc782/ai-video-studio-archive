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
