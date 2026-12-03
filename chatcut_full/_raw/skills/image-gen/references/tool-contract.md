# ChatCut image tool contract

Historical audit: claims about route exposure, limits, account access and prices below apply only to their cited date/source. For a current request, the parent SKILL.md, its current model guide, live tool schema/catalog and exact quote take precedence. Do not treat an old absence or account failure as a current restriction. This review did not rerun provider requests.

Reviewed 2026-10-27. These are the exposed fields and local limits at dev source
`b3cbb24df8b42009c36e24d538d7bcbe761c7746`, not deployment proof. Read the
installed `submit_image` schema for the current surface. Tool arguments use
field names; legacy CLI switches such as `--size` and `--input` are not tool
arguments.

| Field               | Contract at the reviewed snapshot                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `model`             | Pass the selected exposed alias explicitly: `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2`, or `nano-banana`.  |
| `prompt`            | Nonempty description; quote exact on-image text. GPT's provider character ceiling is in [GPT image constraints](gpt-image.md). |
| `aspectRatio`       | `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `4:5`, `5:4`, `21:9`; default `16:9`.                                       |
| `imageSize`         | `1K`, `2K`, `4K`; default `1K`. Tier-to-pixel mapping and evidence differ by model; read its reference.                        |
| `quality`           | OpenAI routes only; values and defaults are in the selected model reference. Omit for Nano Banana Pro.                         |
| `background`        | Exposed only for Image 2.5; see [Image 2.5](gpt-image-2.5.md).                                                                 |
| `referenceAssetIds` | Project image IDs; backend resolves bytes.                                                                                     |
| `referenceUrls`     | Public HTTPS or `s3://` image resources, placed after project references in input order.                                       |
| `name`              | Short descriptive asset name.                                                                                                  |
| `count`             | Integer 1–10, default 1; each output creates a separate job and consumes credits.                                              |

Choose format and size from the requested deliverable or existing asset role
and authority. A supplied high-resolution brief needs no repeated request.
Higher size/quality can increase cost and latency; use the actual quote and ask
only about a consequential unresolved tradeoff. A stale tool description
calling every higher tier experimental does not define model capability.

## Reference inputs

| Route / transport        | Reference count                                                      | Image preparation                                                                                                                                                                                                         |
| ------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GPT routes in ChatCut    | At most 10 combined project + URL references; this is ChatCut's cap. | Prepare PNG/JPEG/WebP under 50 MB per image, as required by the direct OpenAI edit API. The pinned adapter checks `50 * 1024 * 1024` bytes; its broader shared MIME allowlist is not proof that OpenAI accepts HEIC/HEIF. |
| `nano-banana` in ChatCut | At most 14 combined references.                                      | PNG/JPEG/WebP/HEIC/HEIF; Vertex documents a 7 MB inline-image limit. The pinned adapter checks `7 * 1024 * 1024` bytes. It sends inline bytes, so Vertex's separate GCS limit is not this tool's limit.                   |
| Public `referenceUrls`   | Shares the selected route's combined cap.                            | Reviewed ChatCut resource-reference guidance specifies a separate 5 MiB limit and PNG/JPEG/WebP/HEIF, with HEIF normalized to PNG. This is a ChatCut contract statement, not a live format/byte-boundary result.          |

Rasterize SVG before submitting; the reviewed project-asset route sends stored
bytes and excludes SVG from its MIME allowlist. Import acceptance does not
prove automatic generation-time conversion. Check or convert a source only
when its format/size requires it; do not download public resources and
`push_asset` them merely to use them as references. Private objects, base64
and local paths are not public URL references. Resource use does not create a
library asset.

Offline local validation proved ChatCut's GPT 10/11 and Pro 14/15 boundaries.
Native high-count generation remains unverified: malformed-reference errors
and `countTokens` success do not establish provider acceptance. Format/byte
boundaries above are documented/code limits, not live boundary tests.

Sources, reviewed 2026-10-27:

- [Pinned tool fields](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/contracts/submit-image/index.desktop.ts), [alias/validation owner](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/image/router.ts).
- [Pinned OpenAI adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/image/openai-image.provider.ts), [Gemini adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/image/gemini-image.provider.ts).
- [OpenAI edit API](https://developers.openai.com/api/reference/resources/images/methods/edit), [Vertex Pro model](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-pro-image).
- ChatCut verification on 2026-10-27 (dev endpoints and local contract checks). URL-resource rules are retained from the reviewed [ChatCut reference guidance](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/skills/content/image-gen/SKILL.md); they are not provider-native limits.
