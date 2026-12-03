"""Data-only bridges from immutable App artifacts into the frozen renderer."""
from __future__ import annotations

import json
import math
from typing import Any


def tracking_face(data: dict[str, Any], expected: dict[str, Any], total_frames: int) -> dict[str, Any]:
    if (data.get("schema_version") != 1 or data.get("timebase") != "output_frames"
            or data.get("coordinate_space") != "normalized" or data.get("total_frames") != total_frames
            or data.get("subject_id") != expected.get("subject_id")):
        raise ValueError("Tracking artifact metadata does not match the frozen narration master")
    samples = data.get("samples")
    if not isinstance(samples, list) or not samples:
        raise ValueError("Tracking artifact has no samples")
    previous = -1
    result: dict[str, list] = {"f": [], "cx": [], "cy": [], "h": []}
    for sample in samples:
        frame = sample.get("frame")
        if type(frame) is not int or not previous < frame < total_frames or (previous >= 0 and frame - previous > 60):
            raise ValueError("Tracking samples must be ordered output frames with gaps no larger than 60 frames")
        result["f"].append(frame + 1)  # upstream FACE is 1-based; convert once
        for coordinate in ("cx", "cy", "h"):
            value = sample.get(coordinate)
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 < value <= 1:
                raise ValueError("Tracking coordinates must be finite normalized numbers in (0,1]")
            result[coordinate].append(value)
        previous = frame
    if result["f"][0] != 1 or result["f"][-1] != total_frames:
        raise ValueError("Tracking must cover the first and last narration-master frames")
    return {"clip_000": result}


def subtitle_script(cues: list[dict[str, Any]], *, fps: int, total_frames: int,
                    cue_ranges: list[dict[str, Any]]) -> str:
    if [r.get("id") for r in cue_ranges] != [c.get("id") for c in cues] or len({c.get("id") for c in cues}) != len(cues):
        raise ValueError("Subtitle IDs must match the frozen master cue ranges exactly and in order")
    rows = []
    for cue, frozen in zip(cues, cue_ranges):
        start, end, text = cue.get("start_ms"), cue.get("end_ms"), cue.get("text")
        if (type(start) is not int or type(end) is not int or start < 0 or end <= start
                or not isinstance(text, str)):
            raise ValueError("Subtitle cues must have exact nonempty intervals on the narration-master clock")
        first, last = frozen.get("start_frame"), frozen.get("end_frame")
        if type(first) is not int or type(last) is not int or not 0 <= first < last <= total_frames:
            raise ValueError("Frozen subtitle display range must be nonempty and inside the master")
        rows.append({"id": cue["id"], "start": first / fps, "end": last / fps, "text": text,
                     "start_frame": first, "end_frame": last, "source_start_ms": start, "source_end_ms": end})
    # External script, never interpolated as HTML. Preserve every text character,
    # line break, cue boundary and gap; no sentence->word interpolation.
    return "window.MOTION_SUBTITLES = " + json.dumps(rows, ensure_ascii=True, allow_nan=False) + ";\n" + r'''
(() => {
  const overlay = document.getElementById('ov');
  if (!overlay) throw Error('Motion subtitle overlay is missing');
  const caption = document.createElement('div');
  caption.style.cssText = 'position:absolute;left:120px;right:120px;bottom:90px;white-space:pre-wrap;text-align:center;color:white;font:600 44px/1.25 -apple-system,"PingFang SC",sans-serif;-webkit-text-stroke:3px #111;paint-order:stroke fill;pointer-events:none';
  overlay.appendChild(caption);
  window.OVERLAY = t => {
    if (!Number.isFinite(t)) throw Error('Invalid output subtitle clock');
    const active = window.MOTION_SUBTITLES.filter(cue => t >= cue.start && t < cue.end);
    caption.textContent = active.map(cue => cue.text).join('\n');
    caption.style.display = active.length ? 'block' : 'none';
  };
})();
'''
