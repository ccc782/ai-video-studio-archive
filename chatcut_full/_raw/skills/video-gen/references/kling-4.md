# Kling 4.0 (`model: "kling-4"`)

Read this reference before submitting Kling 4.0 or Kling 4.0 Flash.

## Capabilities

- Duration: integer 3-30 seconds in one clip.
- Resolution: `720p` by default, `1080p`, or native `4k`. SDR clips are
  8-bit H.264 BT.709 MP4 at 24 fps.
- `hdr: true` at `1080p` or `4k`, in ChatCut Desktop: a 10-bit HDR clip (HEVC Main 10, BT.2020,
  HLG). ChatCut previews it in SDR and exports SDR by default; exporting with
  `videoProfile: "rec2100_hlg"` (macOS) keeps it HDR. 720p and Flash are SDR
  only.
- Ratios: `21:9`, `16:9`, `9:16`, `1:1`. Without a ratio, a clip with frames
  or references follows the prompt's stated ratio, then the frames and
  videos; text-only clips are 16:9.
- Inputs, combinable in one request:
  - `firstFrame` and/or `lastFrame` (either one alone is allowed),
    `middleFrames` and `refImages`: up to 10 images in all, so a first frame,
    eight middle frames and a last frame at most. JPG/PNG, at least 300 px per
    side, width/height between 2:5 and 5:2.
  - `middleFrames`: `[{ "image": "asset-id", "atSeconds": 4 }]`, images the
    clip must show at those times, after 0 and before `durationSeconds`
    (use `firstFrame` for the start and `lastFrame` for the end). Use them when
    a storyboard fixes key moments: a pose, an entrance, a scene change.
  - `refVideos`: up to 5 MP4/MOV clips, 3-30s each and 30s in total,
    700-4553 px per side, 24-60 fps. They guide motion, style or characters;
    the output is a new 24 fps clip.
- No `refAudios`. Kling always generates native audio: describe dialogue,
  sound effects and music in the prompt.
- Prompt: up to 26,000 English characters or 11,000 in other languages.
  There is no negative prompt; write exclusions into the prompt.

## Prompt

Name each input in the prompt and say what to take from it, or Kling decides
for itself:

- `@first_frame`, `@last_frame`
- `@keyframe_1`, `@keyframe_2`, … in `middleFrames` time order
- `@image_1`, `@image_2`, … in `refImages` order
- `@video_1`, `@video_2`, … in `refVideos` order

For example: "Keep the face, hair and outfit of @image_1. Follow the fighting
rhythm of @video_1 but not its background."

With `middleFrames`, ChatCut tells Kling which frame falls at which second.
Describe what happens between them, in order: "0-4s: she rises from the chair.
4-8s: she walks to the window and ends looking out."

## Camera

There is no camera parameter: Kling rejects camera control on its current
models. Write the move in the prompt with its size, direction and speed
("slow dolly-in to a close-up", "locked-off static shot", "orbit left around
the car"), per time segment for longer clips. For an exact path, pass a clip
with that camera move in `refVideos` and write "Follow the camera path and
pacing of @video_1".

## Cost

Billed per second; 1080p costs about 1.5x 720p and 4k about 3.5x 720p. HDR
adds about 20% at 1080p and 14% at 4k, on output seconds only. With `refVideos`, Kling bills
the output plus the longer of the output and the total reference length, at a
lower per-second rate. The confirmation shows the exact price.

## Kling 4.0 Flash (`model: "kling-4-flash"`)

Same inputs, prompt rules and native audio as Kling 4.0 for about 40% less.
Only these limits differ:

- Duration: integer 3-20 seconds.
- Resolution: `720p` only, SDR.
- `refVideos`: 3-20s each and 20s in total.
- No `middleFrames`: Kling rejects them on Flash. Use `kling-4`.

## Examples

```json
{
  "model": "kling-4",
  "prompt": "A lone cyclist crosses a desert highway at golden hour, wide tracking shot, wind and distant thunder",
  "durationSeconds": 10,
  "ratio": "21:9"
}
```

```json
{
  "model": "kling-4",
  "prompt": "0-4s: the girl wakes and sits up in bed. 4-8s: she crosses to the window and opens the curtains; morning light floods in",
  "durationSeconds": 8,
  "firstFrame": "asset-id",
  "middleFrames": [{ "image": "asset-id", "atSeconds": 4 }],
  "lastFrame": "asset-id"
}
```

```json
{
  "model": "kling-4",
  "prompt": "Keep the character design of @image_1 and follow the dance moves of @video_1 on a rooftop at night",
  "durationSeconds": 8,
  "refImages": ["asset-id"],
  "refVideos": ["asset-id"]
}
```
