# Video reference media: route and provider limits

Historical audit: claims about route exposure, limits, account access and prices below apply only to their cited date/source. For a current request, the parent SKILL.md, its current model guide, live tool schema/catalog and exact quote take precedence. Do not treat an old absence or account failure as a current restriction. This review did not rerun provider requests.

Checked **2026-10-27**, reconciled **2026-10-28** from saved documentation and pinned dev source. These are documented or implemented constraints; dimension, byte and fps boundaries were not measured on the supplier endpoints.

## ChatCut resource handling

Frame and reference slots accept eligible project assets or public HTTPS/`s3://` resources. Direct resources are validated and measured in managed storage without creating library assets. The public-resource fetch path caps images at **5 MiB**, video/audio at **50 MiB**. These are ChatCut preparation limits, separate from native media limits. Bare local paths, base64 and private S3 objects are not public URL references.

Source: [pinned resource preparation](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation-reference/resource.service.ts), [pinned request plan](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/generation/video-request-plan.ts). Checked 2026-10-27. A resource passing preparation still needs model-specific validation and content review.

## Native media contracts

| Provider family   | Documented media requirements                                                                                                                                                                                                                                               | Source, checked 2026-10-27                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seedance 2.0/2.5  | Images <30 MB; video ≤200 MB; audio ≤15 MB; request ≤64 MB. Image/video sides 300–6000px; aspect 0.4–2.5; video 24–60fps and width×height 407,696–8,295,044 pixels. Per-clip and aggregate duration/count budgets differ by version: use the corresponding model reference. | [BytePlus task API](https://docs.byteplus.com/en/docs/ModelArk/create-video-generation-task-api)                                                                     |
| MiniMax H3 family | Images ≤30 MB; video ≤50 MB; audio ≤15 MB; request ≤64 MB. Image/video sides 256–5760px, aspect 0.4–2.5; video 23.976–60fps. Version-specific mode restrictions remain in the H3/H3 Max references.                                                                         | [MiniMax V2 API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create.md), [guide](https://platform.minimax.io/docs/guides/video-generation.md) |

There is no shared native “300–5760px, 24–60fps” rule. Do not discard media merely because it fits one provider and not another; choose or prepare inputs for the route that will actually run. Omni's source-video constraints belong to [Omni](omni.md).

ChatCut verification on 2026-10-27 (dev endpoints). The media-boundary probes did not establish successful generation or supplier boundary enforcement.
