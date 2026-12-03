# ADuDir element keyframes (version 1)

This is an ADuDir extension of the engine's element `overrides`. It is not an upstream keyframe format or a replacement page renderer. `composition.html` remains authoritative; native edits use the existing guarded `set overrides` operation and inverse history. Only page-element overrides (with `at`) accept `keys`.

```json
{
  "at": "#title",
  "keys": {
    "v": 1,
    "x": [
      {"id": "first", "t": 1, "value": 0, "ease": "ease-in"},
      {"id": "last", "t": 2, "value": 120}
    ]
  }
}
```

`t` is in the page's **source seconds**, not relative to the programme or a nested authored object. The instance's trim and placement determine where it appears in the programme. An authored page can hold its last frame while instance keyframes continue. The native editor snaps edited times to the project frame rate without rewriting untouched imported times.

Channels are `x`/`y` (CSS pixels), `sx`/`sy` (positive scale), `r` (degrees) and `opacity` (0–1). They use the existing independent CSS transform properties and opacity override, after the authored frame. A keyed channel controls that property; authored `transform` and unkeyed axes continue. Explicit static geometry/style remains the baseline for an unkeyed axis. Removing the last key restores the authored value. A different clip of the same page keeps its own overrides.

Each point has a stable `id`, a strictly increasing finite `t`, a bounded finite `value`, and an optional outgoing `ease`. Before the first/after the last point its value holds. The point on the left controls the segment to the next point. Supported eases: `linear` (default), `hold` (step at the next point), `ease`, `ease-in`, `ease-out`, `ease-in-out`, or CSS cubic-bezier coordinates `[x1,y1,x2,y2]`. Time is solved by inverting the curve's x coordinate, so out-of-order seeks produce the same value. Overshoot is allowed and sampled values are clamped to channel bounds.

Limits: version exactly 1; 1–256 points per populated channel; at most 4096 points across a clip's overrides; times 0–86400 seconds; IDs 1–64 ASCII word/hyphen characters, unique within a channel. Translation is ±100000px, scale .001–100, rotation ±36000°, opacity 0–1. Bezier x coordinates are 0–1, y coordinates ±5. Empty containers, duplicate times/IDs, unknown fields/properties, nonfinite values and executable expressions are rejected by the document reader before writing.

The pure sampler is `src/adudir-keyframes.mjs`, also imported by the native planner. `host.mjs` serves it beside the existing timeline/override modules. Timeline drawing, warm frames and page thumbnails use the same sampler/time contract. Geometry is restored before each authored frame so a keyed x does not freeze an authored y. Geometry previews have a bounded owner token: pointer movement is temporary, cancellation restores the previous drafts, ended tokens reject late paints, and a newer film supersedes the old preview baseline. Preview symbols/tokens never enter `composition.html`.

Native point actions join the existing field queue and save barrier. Only locally confirmed receipts newer than the displayed revision can advance a pending field baseline; foreign changes still fail the checked writer. Undo merges points by ID and their changed leaves, retaining newer external points/channels/values. A restoration that would collide with an external point's time conservatively keeps that channel intact.

Development fallback Studio retains `keys` while editing other properties and renders/exports them through the same engine. The keyframe controls live in ADuDir's native inspector and element time lanes. This document does not assert complete Canvas/WebGL internals, arbitrary 3D/percentage/calc manipulation or all product parity; those remain in the main product plan and phase reports.

Native element lanes and the inspector point strip support pointer and repeated-arrow time gestures. Candidate markers stay local; release joins the shared save barrier and writes one semantic transaction. The point ID/value/ease are retained when reordered; visible motion is bounded to the instance trim and finds a free source frame instead of replacing a neighbouring point. Selection takes hit priority when marker areas overlap. Dense multi-channel layouts remain separate work.

The native curve editor supports both control handles, repeated two-axis keys, overshoot fitting and coincident-handle selection. Its preview stays local to the graph until release; the existing checked override write then updates the programme. Precise point/curve numeric fields retain full drafts and receipts, shorten only resting presentation and select the expanded text on focus. No-op focus/blur does not change the film. Curve preview gestures in the programme, dense tracks and rapid second gestures under slow receipts remain separate work.

Native preview readiness uses the applied document watermark, requested source clock and completed draw together. In-place edits retire old geometry immediately even when the clock is unchanged; native selection responses carry an ephemeral version Symbol. Pending/timed-out work cannot start a drag, but cleanup paints and logical selection remain. Once late drawing settles, the bridge redraws the newest clock. Fresh-page cue completes before the next pose is accepted. These are preview/interaction guards, not new film fields or guarantees about arbitrary authored asynchronous side effects. Rapid second gestures and continuous intent queues remain separate work.

Native gesture/button confirmations share the native field save barrier and precede numeric confirmations made afterward. Each field snapshots only earlier actions; a later action can wait for that field without a cycle. Checked action receipts advance matching baselines, while a different field's source value remains unverified until rendered/read. External changes and failed actions keep subsequent input. This currently covers keyframe actions and following numbers; a second pointer gesture on a still-pending handle remains separate work.
