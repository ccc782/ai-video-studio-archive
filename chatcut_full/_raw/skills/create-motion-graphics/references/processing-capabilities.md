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
