# GPT Image 2.6 (OpenAI)

Use `submit_image` with `gpt-image-2.6-flare` (default) or `gpt-image-2.6-sunburst`. Honor an attached or explicitly requested model.

References, `background`, `imageSize`, `aspectRatio`, `count` and `prompt` work as in [gpt-image-2.5.md](gpt-image-2.5.md).

## Choose settings from the job

The default is `quality: "high"` with `complexity` omitted, which means `high`. Decide from the job yourself and show the choice in the quote; ask only when the goal is unclear. An explicit user choice always wins.

| Job                                                                   | Model                        | `quality`           | `complexity`                           |
| --------------------------------------------------------------------- | ---------------------------- | ------------------- | -------------------------------------- |
| Final image with no special demand                                    | Flare                        | `high`              | omit                                   |
| Drafts, direction exploration, many variants                          | Flare                        | `low`               | omit                                   |
| Black-and-white storyboard sheets                                     | Sunburst                     | `high`              | omit                                   |
| Open brief that leaves composition to the model                       | Selected model               | `high`              | omit                                   |
| Layout, text and style already fully specified                        | Selected model               | `high`              | omit, or `low` to save time            |
| Targeted edit of one detail: a sign, a color, a background, a removal | Sunburst if accuracy matters | `high`              | `low`                                  |
| Dense text, diagrams, charts, slides, small labels                    | Sunburst                     | `high`              | omit                                   |
| Identity, product shape or reference details must survive             | Sunburst                     | `high`              | omit, or `low` if the change is narrow |
| Small lettering or texture still weak at `high`                       | Keep                         | `xhigh`, then `max` | Keep                                   |

What each setting does:

- **Model.** Flare is the smaller model for when response time matters most. Sunburst is for demanding detail, layout or edit accuracy, and took about 2 to 4 times as long as Flare at the same settings.
- **`complexity`** controls how much the model plans before rendering. Lower suits focused edits; higher helps dense text, complex layouts and relationships between objects, and gives the model room when the prompt leaves design decisions open. When the prompt already fixes layout, text and style, it may make little visible difference. Higher can take longer and can introduce unwanted changes. It does not change the price; `low` saved roughly 15 to 25% of the time.
- **`quality`** controls how much visual detail can render, such as texture and small lettering. Use `low` for drafts and compare higher settings for final assets.

Cost at the same size, relative to `high`: `low` about 0.5×, `medium` about 0.85×, `xhigh` about 1.8×, `max` about 4×. `medium` saves little, so prefer `high` unless the user asks for `medium`. Image 2.5 differs: its `low` costs about a ninth of `high`, so do not carry that assumption over. Do not use `auto`: the charge depends on the generated image and the quote can only show the ceiling.

## When the result misses

Change one setting at a time and keep the other fixed, then compare.

| Problem                                         | Change                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| Wrong layout, labels or object relationships    | Raise `complexity`, keep `quality`, and state the layout in the prompt |
| Layout right, small text or texture hard to see | Raise `quality`, keep `complexity`                                     |
| An edit changed more than requested             | Lower `complexity`, say "change only X" and list what must stay        |
| Too slow                                        | Use Flare, or lower `complexity`                                       |
| Part of the image must stay pixel-identical     | Composite the approved edit into the original instead of regenerating  |

Before delivering, check that every word is spelled as requested, that identities, product shapes and labels survived, that an edit changed only what was asked, and that a transparent result really has transparent pixels.

## GIF and SVG

Set `outputFormat` only when the user asks for one of these or the job clearly needs it.

| Job                                                                     | Use                                               |
| ----------------------------------------------------------------------- | ------------------------------------------------- |
| Sticker, animated icon, reaction or short loop                          | `gif`; add `background: "transparent"` to overlay |
| Logo, icon or flat illustration that must scale or be recolored         | `svg`                                             |
| Real motion, people, camera moves, footage, anything over a few seconds | `submit_video`                                    |
| Titles, lower thirds or animation the user will edit afterwards         | Motion Graphics                                   |

Neither takes reference images yet: ChatCut rejects a GIF or SVG request with references before any charge, while PNG output still takes them. `imageSize` stays `1K`. `quality`, `complexity` and `background` work as above; for SVG they apply to the image the vector is traced from.

**GIF.** Describe the subject, the motion and the loop, for example "returns to its starting pose". `frameCount` × `frameDurationMs` is the loop length; the default 9 × 200 ms lasts 1.8 seconds, and the API allows up to 16 frames. Frames share one sheet, so more frames means smaller frames: at 16:9, 8 frames are 1344×752, 9 are 1280×720, 12 are 1104×608 and 16 are 960×528. Any count up to 8 costs the same, so prefer 8, 9, 12 or 16. GIF has 256 colors, so soft gradients band and flat art looks cleanest. At `high` a 16:9 GIF costs about 0.5 credits. A GIF clip on the timeline cannot run longer than one loop, so add it again back to back to keep it looping.

**SVG.** The result is static vector code. Flat shapes and few colors work best; photographic detail does not. Wordmarks stay as live text, so check them where the font may differ. A text model writes the code and is billed for the tokens it uses: about 0.25 credits for a simple icon and 0.65 for a logo at `high`. The quote assumes a logo.

Markup-guided edits are not available here.

Token rates and the input-token caveat match Image 2.5.

Sources: https://developers.openai.com/api/docs/guides/image-prompting and https://developers.openai.com/api/docs/guides/image-generation (2026-11-05). Timing and cost ratios were measured on the live API the same day with a few images per setting, so treat them as approximate. GIF and SVG with references were checked on the live API on 2026-11-06.
