# GPT Image 2.5 (OpenAI)

Use `submit_image` with `gpt-image-2.5-flare` (everyday speed) or `gpt-image-2.5-sunburst` (precision editing). Honor an attached or explicitly requested model.

- Generate from text or edit/combine up to 10 references using project `referenceAssetIds` and public-resource `referenceUrls`. Resources follow project references in order and need no library import.
- `quality`: `low`, `medium`, `high` (ChatCut default), `xhigh`, `max`, `auto`. Higher quality can cost more and take longer.
- `background`: `auto` (default), `opaque`, `transparent`. Transparent generates a PNG cutout for overlays or product assets.
- `imageSize`: `1K` (default), `2K`, `4K`; only increase when the user asks for it, directly or by approving a plan that names it. Above 2560×1440 is experimental.
- `aspectRatio`: the ten ratios in SKILL.md. ChatCut maps these to valid multiples of 16 within the API pixel budget.
- `count`: 1–10; each output is a separate job and consumes credits.
- `prompt`: at most 32,000 characters; OpenAI rejects longer prompts.

For a focused edit, identify what changes and what must stay, and reference the previous result. For typography, quote the exact text and describe its placement. A new output is a new asset; the source is preserved. Transparent backgrounds require Image 2.5 or later. GPT Image 2 does not accept `xhigh` or `max`.

`track_progress` returns completed asset ids. For iterative editing, pass the latest id back to `referenceAssetIds`. For timeline placement, use `edit_item` after completion.

Billing uses actual response usage: text input $5/M tokens, image input $8/M, cached text $1.25/M, cached images $2/M, image output $30/M. Estimates price the output with the Image 2.5 calculator, not the Image 2 formula, plus the prompt and every reference image whose size is known; a URL reference's input is not in the estimate.

Source: https://developers.openai.com/api/docs/guides/image-generation (2026-09-09).

For reference stills in productions, see [character sheet](character-sheet.md), [scene plate](scene-plate.md), [products and props](product-and-props.md) and [storyboard](storyboard.md). Historical provider research is dated separately in [the provider catalog](provider-catalog.md); use this guide and the live schema for the current route.
