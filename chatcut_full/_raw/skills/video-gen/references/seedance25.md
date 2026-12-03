# Seedance 2.5

Read this document before generating with `model: "seedance-2-5"`, the default for `submit_video`.

## Capabilities

- Duration: 4-30 integer seconds via `durationSeconds` (default 5).
- Resolution: 480p, 720p (default), 1080p, or 4k. Ark encodes 1080p and 4k (3840x2160 at 16:9) as 10-bit H.265/HEVC; 4k takes longer. Ark bills about CNY 0.67/1.51/3.74/6.03 per second at 480p/720p/1080p/4k without video input; reference-video seconds are billed too.
- Ratio: `16:9`, `4:3`, `1:1`, `3:4`, `9:16`, `21:9`, or adaptive for locked frame/edit/extend tasks.
- Output: mp4 by default; set `outputFormat: "mov"` for edit/extend work where color fidelity and audio continuity matter.
- Audio generation is always enabled. Describe dialogue, music, and ambience in the prompt; a request for silence may be ignored, so mute the clip's audio after import when it must be silent.
- Native prompt/audio output languages include Chinese, English, Spanish, Indonesian, Malay, Thai, Arabic, Portuguese, Vietnamese, Japanese, and Korean.

## Inputs

| Channel           | Tool param   |                   Limit |
| ----------------- | ------------ | ----------------------: |
| Exact first frame | `firstFrame` |                       1 |
| Exact last frame  | `lastFrame`  | 1, requires first frame |
| Reference images  | `refImages`  |                      30 |
| Reference videos  | `refVideos`  |                      10 |
| Reference audios  | `refAudios`  |                      10 |

Video references must each be 2-30s and total at most 30s. Audio references must be MP3/WAV, each 2-30s, and total at most 30s. The tool validates known audio format/duration metadata before confirmation; unknown legacy metadata remains admissible.

Media bounds (Ark's own for every Seedance 2.x model; MiniMax's differ): frame images, reference images, and reference videos 300–6000 px per side with width/height 0.4–2.5; reference videos 407,696–8,295,044 total pixels (about 480p to 4K) at 24–60 fps.

Seedance 2.5 supports audio-only reference generation. A visual reference is not required when `refAudios` is the only input.

Frame mode and reference mode remain mutually exclusive. Do not combine `firstFrame`/`lastFrame` with any `refImages`/`refVideos`/`refAudios`.

Media inputs accept project asset refs from `read_project`, `asset://<id>`, same-project asset URLs, public HTTPS/`s3://` resource URLs, or, where SKILL.md's Input Resolution offers timeline input, a `timeline://` frame or range (an edit's `refVideos[0]` can be a timeline range). Pass public resources directly without `push_asset`; the backend measures their actual media metadata and keeps them outside the library. Refer to inputs explicitly as `@Image1`, `@Video1`, and `@Audio1`, then immediately identify what each reference controls.

## Task Modes

The request shape and prompt determine the task:

| Intent               | Inputs                                      | Required controls                             |
| -------------------- | ------------------------------------------- | --------------------------------------------- |
| Text generation      | prompt only                                 | chosen ratio and 4-30s duration               |
| Reference generation | any reference arrays                        | chosen ratio and 4-30s duration               |
| First frame          | `firstFrame`                                | ratio becomes adaptive; 4-30s                 |
| First/last frame     | both frame params                           | ratio becomes adaptive; 4-30s                 |
| Video edit           | source in `refVideos`, `taskMode: "edit"`   | automatic source-based timing; inspect output |
| Video extend         | source in `refVideos`, `taskMode: "extend"` | set extension duration; output is new         |

The upstream model classifies edit and extend intent from the prompt. Use explicit wording such as "Edit @Video1...", "Replace...", "Remove...", "Extend @Video1 forward...", or "Continue @Video1...". Do not accidentally use edit/extend language for a semantic reference-only request.

For edits, `submit_video` sends `ratio: "adaptive"` and `duration: -1` to request source-based framing and timing; edit sources must be 4-30s. This is not an exact frame-count or duration guarantee. Check the returned dimensions and timing before replacing or synchronizing the source. The matching [Ark Seedance 2.5 prompt guide](https://docs.volcengine.com/docs/ark/seedance-2-5-prompt-guide?lang=zh) owns the provider's current input-frame processing limits; consult it when needed without making network lookup a prerequisite for an ordinary edit. For extensions ChatCut sends adaptive ratio and the requested `durationSeconds`. Both paths output mp4 unless `outputFormat` is set, and always create a new generated asset; the original is unchanged.

## 480p Drafts and 1080p/4K Finals

Every `seedance-2-5` 480p clip is a draft, priced like any 480p clip. Offer one to check a shot cheaply before paying for the final, above all for a long or costly 1080p clip. Never drop to 480p without the user choosing it.

1. Submit with `resolution: "480p"`.
2. Show the draft to the user. If they approve, submit `{ "model": "seedance-2-5", "fromDraft": "<the draft's assetId>" }` with no prompt, references, frames, duration or ratio. The final reuses all of them, plus the seed and audio setting. It renders at 1080p; add `resolution: "4k"` for a 4K final.
3. If the user wants changes, write a new prompt and make a new 480p clip; a final cannot change the shot.

This also applies to remake drafts: create them with `submit_video_remake` and `resolution: "480p"`, then use normal `submit_video` with `model: "seedance-2-5"` and `fromDraft` set to the completed remake draft's assetId for the approved 1080p final (remake finals are 1080p only). Do not rerun `submit_video_remake` at 1080p to finalize a draft; that regenerates the remake. For content changes, revise the remake plan or images and make a new 480p remake.

Limits: drafts can become finals for 7 days. The final is close to the draft but not frame-identical, and can still fail content review. If the user only needs 720p, one normal 720p clip costs less than a draft plus a 1080p final.

## Continuing a Shot

Set `returnLastFrame: true` to also save the clip's last frame, Ark's unwatermarked full-resolution JPEG, as an image asset; the receipt names it. Pass that image as the next clip's `firstFrame` to continue the shot without extracting a frame. Skip it for one-off clips.

## Prompt Structure

For a scene of several timed shots, write the prompt with the [Seedance prompt writer](seedance-prompt-writer.md) and follow its blocks and order where they differ from the structure below. The prompt writer's examples use decimal timestamps; this model documents integer-second boundaries, and decimals are untested in ChatCut.

Prompt length is not the limit for a production scene: a 4,525-character prompt with five references ran on `seedance-2-5` 480p in ChatCut on 2026-11-15, and the route adds no length check. Keep reference lines, end states and mechanisms rather than trimming them to a shorter budget.

Prompt timing: timestamped (integer seconds)

Use integer-second boundaries. The [current BytePlus prompting guide](https://ai.byteplus.com/ark/region:ap-southeast-1/docs/seedance-2-5-prompt-guide)
documents this distinction from 2.0's ordered shots (rechecked 2026-10-29).
Timestamps express intended pacing; actual cuts require media inspection.

Describe visible shots and sound with explicit reference authority. Use this
order for production compiles; a simple clip can omit sections it does not need:

1. **References:** map every input to its role, including exactly what a guide
   controls. Do not give a reference authority beyond its declared role.
2. **Look:** format/aspect, genre, camera and lens character, depth of field,
   palette, era and relevant exclusions.
3. **Scene logline:** subject, setting and event in one sentence.
4. **Characters:** derive canonical anchor lines from native private/shared
   production definitions and exact scene/item state notes when writing tools
   are callable, retaining local binding identity and the base Voice fact. Only
   without writing tools use `production/breakdown.md`.
5. **Location:** visible set facts and spatial anchors.
6. **First frame / blocking:** starting positions and action state.
7. **Timed shots:** integer-second ranges, shot size, optics, camera movement,
   action and performance. Keep spoken lines in the final Audio block,
   identified by speaker and shot/range.
8. **Physics, then lighting:** material/contact behaviour and light authority.
9. **Locks and short exclusions:** global continuity and required limits.
10. **Audio last:** dialogue, music/reference role, ambience and effects,
    including sound exclusions. Ark’s notation uses `()` for music, `<>` for
    effects, `{}` for dialogue and `【】` for subtitles. Do not repeat this block
    inside each shot.

Use continuous timestamp ranges without gaps, for example `0-5s`, `5-12s`, `12-20s`. Do not overpack a time range; the model will omit or over-cut impossible action density.

Audio-last with line text once is a production emitter convention. No controlled
A/B here establishes that inventory-only placement outperforms inline dialogue
or prevents repeated speech. Keep the speaker and shot/range association explicit;
listen for actual words and timing before scaling a dialogue batch.

For many references, list mappings before the narrative:

```text
References: @Image1 is the hero product; @Video1 supplies camera motion only; @Audio1 supplies rhythm and vocal tone.
0-6s: ...
6-14s: ...
14-20s: ...
Locks: No subtitles. Keep the product geometry and label unchanged throughout.
Audio: @Audio1 supplies rhythm and vocal tone; ambience and effects follow the visible action.
```

Negative audio instructions are supported: "no BGM", "ambient sound only", "no dialogue", or "no sound". Say "no subtitles" when generated text is unwanted.
These request exclusions; native “no music” remains unverified without tool
measurement. Use [take review](take-review.md) for sound evidence and fallback.

## Consistency

- Reuse the same image anchors across every shot that shares a person, product, or scene.
- Carry the latest approved video in `refVideos` when motion/style continuity matters.
- Explain what to copy from each reference; do not ask the model to copy every property unless that is intended.
- After two text-only retries for identity drift, stop and add or replace a visual anchor.

## Content Review

Raw references containing real people may be rejected. Prefer authorized portrait assets or eligible trusted outputs. If content review rejects an input, surface the failure and ask for a different/authorized reference; do not blindly retry the same media.

## Example

```ts
submit_video({
  model: "seedance-2-5",
  name: "Twenty-second launch film",
  durationSeconds: 20,
  ratio: "16:9",
  resolution: "720p",
  refImages: ["product-image-id"],
  refAudios: ["soundtrack-id"],
  prompt:
    "References: @Image1 is the exact hero product; @Audio1 controls rhythm. 0-6s: macro reveal... 6-14s: orbit... 14-20s: final packshot. Preserve product geometry and label. No subtitles.",
});
```

## Production review and references

Use [take review](take-review.md) for sampled identity/action and sound evidence, and [route inputs](route-inputs.md) for dated provider research. Current capability controls and tiers above take precedence over historical audits. Retain the current root payment contract before any new call. A conditioning reference is not evidence of fidelity; inspect actual output, keep the source and do not promise unchanged pixels.

## Seedance 2.5 Flash

`model: "seedance-2-5-flash"` takes everything above (inputs, task modes, prompt rules, mp4/mov output) with these differences:

- About a third cheaper and roughly twice as fast; quality is close to 2.5, not equal. Ark lists about CNY 0.44/0.99 per second at 480p/720p without video input.
- Resolution: 480p or 720p (default) only.
- References: at most 10 images, 5 videos and 5 audios.
- No drafts: a Flash 480p clip is a normal clip and cannot become a 1080p final.

A later `seedance-2-5` run will not reproduce a Flash clip.
