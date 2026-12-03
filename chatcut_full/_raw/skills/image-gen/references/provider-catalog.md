# Image models beyond the exposed ChatCut aliases

Historical audit: claims about route exposure, limits, account access and prices below apply only to their cited date/source. For a current request, the parent SKILL.md, its current model guide, live tool schema/catalog and exact quote take precedence. Do not treat an old absence or account failure as a current restriction. This review did not rerun provider requests.

Reviewed 2026-10-27. These entries distinguish native documentation and direct
dev-route evidence from the callable ChatCut catalog. The pinned
`b3cbb24df8b42009c36e24d538d7bcbe761c7746` contract exposes neither Nano
Banana 2 nor Seedream. A provider ID is not a `submit_image` alias. Use a model
only through an actually available route within the user's authority; do not
silently substitute Pro or invent a selector.

## Other Nano Banana identities

| Native identity                                 | Documented capability                                                                                                                                                                                                                                                                           | Saved route evidence / ChatCut availability                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Original Nano Banana / `gemini-2.5-flash-image` | Text and up to 3 image references; editing/multi-turn context; about 1K output, ten standard ratios; no thinking/search grounding.                                                                                                                                                              | Only `countTokens` succeeded; no image generation was attempted. That proves neither generation entitlement nor retirement. It is not ChatCut's `nano-banana` mapping.                                                                                                                                                                                                   |
| Nano Banana 2 / `gemini-3.1-flash-image`        | Text/images/video input, up to 14 images, up to 10 videos or one YouTube URL within context; no audio input. 131,072 input / 32,768 output tokens. `512`, `1K`, `2K`, `4K`; standard ratios plus `1:4`, `4:1`, `1:8`, `8:1`. Thinking, web/image grounding and multi-turn edits are documented. | Exact model generation on the saved Vertex `global` dev route yielded a final non-thought 512×512 PNG. Full references and higher resolution were not proven by malformed/empty-input probes. No selector exists in the pinned ChatCut contract; saved PR #5608 at `00538c527e6ff2375d1bbecefc07ade4bbec7f89` proposes one, which does not establish a deployed feature. |

Nano Banana 2's reference-role guidance says 4 character images / 10 object
images, while a limitations paragraph says 5 characters. Preserve that source
conflict rather than turning a planning recommendation into a proven hard
boundary. Reference counts do not guarantee distinct consistent characters.
Vertex documents 7 MB inline / 30 MB GCS image limits for these models;
the transport actually used determines the applicable limit.

Lifecycle is service-specific: the supplied Gemini API page announces original
Flash Image shutdown on 2026-10-02; the separate Vertex model page lists a
later retirement. Neither that announcement nor `countTokens` establishes
this Vertex project's generation availability. A guide naming a newer family
does not change either exact model identity.

Sources, reviewed 2026-10-27: [Vertex original model](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/2-5-flash-image),
[Vertex Nano Banana 2](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-1-flash-image),
[Google image guide](https://ai.google.dev/gemini-api/docs/image-generation),
[service lifecycle/pricing](https://ai.google.dev/gemini-api/docs/pricing).
ChatCut verification on 2026-10-27 (dev endpoints): Nano Banana 2 generation,
original Nano Banana token counting, Vertex routing and local contract checks. [Pinned public model set](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/generation/image-contract.ts#L1)
and [saved proposed alias](https://github.com/ChatCut-Inc/chatcut/blob/00538c527e6ff2375d1bbecefc07ade4bbec7f89/apps/backend/src/generation/providers/image/router.ts)
are source snapshots, not current PR/deployment assertions.

## Seedream

These are native BytePlus/Ark documentation claims. BytePlus and Ark use
different model IDs and credentials. The saved Ark probes for all three
models timed out connecting to `ark.cn-beijing.volces.com`, with no HTTP
response. No Seedream image, count boundary or resolution was exercised;
transport failure is not a model rejection or a permission denial. Offline
ChatCut validation rejected their names before any provider request because
the selector/adapter is absent.

| Model                                                                                            | Native documented inputs and output modes                                                                                                                                                                                                                                        | Native resolution and limitations                                                                                                                              |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seedream 4.0 — BytePlus `seedream-4-0-250828`, Ark `doubao-seedream-4-0-250828`                  | Text or up to 14 image references; single output or coherent sequence; references + generated images ≤15, up to 15 outputs without references; streaming.                                                                                                                        | `1K`/`2K`/`4K`, default 2048². Custom 921,600–16,777,216 pixels, aspect 1/16–16.                                                                               |
| Seedream 4.5 — BytePlus `seedream-4-5-251128`, Ark `doubao-seedream-4-5-251128`                  | Same documented image/sequence budget as 4.0; model-specific standard/fast prompt optimization.                                                                                                                                                                                  | `2K`/`4K`, default 2048². Custom 3,686,400–16,777,216 pixels, aspect 1/16–16. Do not copy 4.0's lower bound.                                                   |
| Seedream 5.0 Pro — BytePlus `dola-seedream-5-0-pro-260628`, Ark `doubao-seedream-5-0-pro-260628` | Text or up to 10 images → one image; interactive edits by text/coordinates/boxes/arrows. Separate layer decomposition takes exactly one image and yields a base plus up to 16 alpha layers. No sequence/batch-related generation, streaming or web search in the documented API. | `1K`/`1.5K`/`2K`, default `2K`; no documented `4K` generation tier. Custom generation 921,600–4,624,220 pixels, aspect 1/16–16. Layer mode has separate rules. |

For 4.x, documented URL/base64 inputs support JPG/PNG/WebP/BMP/TIFF/GIF/HEIC/HEIF,
≤30 MB, each side >14 pixels, total 196–36 million pixels and aspect 1/16–16.
These native input formats do not expand ChatCut's input contract. Prompt
guidance recommends ≤300 Chinese characters / 600 English words, which is a
recommendation, not a hard limit. The reviewed API exposes no public seed or
Draft→final mode for these versions. Coherent series, interactive edits and
layers do not establish exact original-pixel preservation. None of these
still-image models has video duration, fps or audio I/O controls.

Published BytePlus pricing reviewed 2026-10-27: 4.0 $0.03 and 4.5 $0.04 per
successful output image, references free; sequence outputs each bill.
5.0 Pro: first input image free, subsequent inputs $0.003 each; output ≤2.61M
pixels $0.045, above $0.09. Layer outputs bill each layer's actual pixel tier
at $0.0225/$0.045; 1.5K uses the 1K price. Native rates are neither an Ark
invoice nor a ChatCut quote. Inaccessible references, dimension/pixel errors
and moderation can fail; requesting too many layers can omit information.

Sources, reviewed 2026-10-27: [BytePlus image API](https://docs.byteplus.com/en/docs/ModelArk/image-generation-api),
[5.0 Pro guide](https://docs.byteplus.com/en/docs/ModelArk/seedream-5-0-pro),
[BytePlus pricing](https://docs.byteplus.com/en/docs/ModelArk/model-pricing),
[Ark image API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=en),
[Ark image guide](https://docs.volcengine.com/docs/ark/image-generation-tutorial?lang=en),
[pinned ChatCut selector](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/image/router.ts#L6).
ChatCut verification on 2026-10-27 (dev endpoints): Seedream 4.0, 4.5 and
5.0 Pro probes contain transport timeouts; local contract checks contain the local
unsupported-selector errors. No live supplier access is inferred.
