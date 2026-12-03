# nano-banana-2.1 (Nano Banana 2.1)

Use `submit_image` with `model: "nano-banana-2.1"`. ChatCut resolves this alias to Google's `gemini-nano-banana-2.1` on the global Vertex endpoint. Google positions it as the update to Nano Banana 2 and the main model for most image generation and conversational editing. `nano-banana` (Nano Banana Pro) and `nano-banana-2` are separate models.

## Choosing between the Nano Banana models

| Job                                                                 | Model             |
| ------------------------------------------------------------------- | ----------------- |
| Everyday Nano Banana generation and editing, or no version named    | `nano-banana-2.1` |
| Very wide or tall images: `1:4`, `4:1`, `1:8`, `8:1`                | `nano-banana-2.1` |
| Complex visual work such as brand consistency or high-fidelity text | `nano-banana`     |
| `512` output, or the user asks for Nano Banana 2 by name            | `nano-banana-2`   |

Honor the model the user attached or named.

## Supported parameters

- `prompt`: describe the result and the role of each reference in order.
- `referenceAssetIds` and `referenceUrls`: up to **14 combined images**, with project references first. Google documents up to 10 object images and up to 4 character images. Inline project references accept PNG, JPEG, WebP, HEIC and HEIF, up to 7 MiB each. URL references follow the shared image-gen resource limits (5 MiB).
- `aspectRatio`: `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `4:5`, `5:4`, `21:9`, `1:4`, `4:1`, `1:8`, `8:1`; default `16:9`.
- `imageSize`: `1K`, `2K`, `4K`; default `1K`. `512` is not available on this model.
- `complexity`: `low`, `medium`, `high`; default `medium`. See below.
- `name` and `count`: shared image-gen parameters. Each result is a separate job.

`quality` and `background` are OpenAI controls. Search grounding and video input are not exposed by this route.

## Choosing `complexity`

`complexity` sets how much the model thinks before rendering. ChatCut sends it as Google's thinking level (`low` is `minimal`). The model always thinks a little, and thinking tokens are billed.

| Job                                                       | `complexity`    |
| --------------------------------------------------------- | --------------- |
| Draft, quick variant or simple edit                       | `low`           |
| Most finished work                                        | omit (`medium`) |
| Dense text, infographics, complex layouts or many objects | `high`          |

At 16:9 1K, live runs took about 11 seconds at `low` and 17 to 19 seconds at `medium` or `high`. `low` costs about 18% less than `medium`.

## Examples

```ts
submit_image({
  model: "nano-banana-2.1",
  prompt: 'A red wooden toy train on a windowsill, with "CHATCUT" on its side.',
  complexity: "low",
  name: "Train draft",
});
```

```ts
submit_image({
  model: "nano-banana-2.1",
  prompt:
    "Keep the first reference's character and use the second reference's setting.",
  referenceAssetIds: ["<character-id>", "<setting-id>"],
  aspectRatio: "8:1",
  imageSize: "2K",
  name: "Character banner",
});
```

Wait with `track_progress`; ChatCut imports the completed image into the project. Inspect that result before any revision. Report access, quota, service or malformed-response failures with their returned diagnostics; do not silently substitute another model.

## Cost and availability

ChatCut Pro and credits are required. Use `estimate_generation` for the current price. Estimates use the requested output size, an approximate prompt token count, known reference images and typical thinking usage for the selected `complexity`. Final charges use the tokens Google reports, so they can differ slightly from the estimate.

Supplier list rates per million tokens: input $1.50, image output $30, text and thinking output $7.50. An image uses 1,120 tokens at 1K, 1,680 at 2K and 3,780 at 4K. Each reference image uses 1,120 input tokens. ChatCut charges the supplier cost × 1.2.

Official model capabilities and supplier rates were checked on 2026-11-05:

- [Gemini image generation](https://ai.google.dev/gemini-api/docs/image-generation)
- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Google Cloud model page](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/nano-banana-2-1)
