# Music provider and route facts

Historical audit: claims about route exposure, limits, account access and prices below apply only to their cited date/source. For a current request, the parent SKILL.md, its current model guide, live tool schema/catalog and exact quote take precedence. Do not treat an old absence or account failure as a current restriction. This review did not rerun provider requests.

This reference owns music model facts and limits for this Skill. Verified
2026-10-27 from the supplied official API research and ChatCut verification
(dev endpoints). ChatCut observations refer to the dev source snapshot
`b3cbb24df8b42009c36e24d538d7bcbe761c7746`; they do not establish production
deployment. Use the live tool contract for the running build's inputs.

## New music through ChatCut

`submit_music` creates one new audio asset per job. Instrumental mode uses
`mureka-9`; song mode uses `mureka-9.5`. Its inputs are:

| Field            | Current ChatCut route                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `generationType` | `instrumental` (default) or `song`                                                           |
| `prompt`         | Required for instrumental; optional music/vocal direction for song; at most 1,024 characters |
| `lyrics`         | Required and nonempty for song, invalid for instrumental; at most 5,000 characters           |
| `gender`         | Optional `female` or `male` song preference; not a guarantee                                 |
| `name`           | Optional asset name                                                                          |

The tool has no model selector, source-audio control, requested duration,
region edit, remix, stem or extension field. The provider generation schemas
also expose no requested-duration field or authoritative generated-duration
minimum/maximum. Returned duration is measured in milliseconds. Exact beat,
drop and lyric timestamps are not exposed controls; inspect the audio and use
timeline placement, trimming, fades, looping or ducking for editorial timing.

Sources, verified 2026-10-27: [ChatCut input schema](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/contracts/submit-music/index.desktop.ts),
[model defaults and count](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/generation/mureka-contract.ts),
[song API](https://platform.mureka.ai/docs/api/operations/post-v1-song-generate.html),
[instrumental API](https://platform.mureka.ai/docs/api/operations/post-v1-instrumental-generate.html).
Saved validation receipts rejected 5,001-character lyrics and a 1,025-character
instrumental prompt; they establish those rejection bounds, not successful
generation at the maximum. Generated-duration bounds remain unverified.

## Native generation controls beyond this tool

The native song schema lists `auto`, `mureka-7.6`, `mureka-o2`, `mureka-8`,
`mureka-9` and `mureka-9.5`; `mureka-o2` excludes `vocal_id` and `melody_id`.
The instrumental schema lists `auto`, `mureka-7.6`, `mureka-8`, `mureka-9` and
`mureka-9.5`. Those schema enums establish documented inputs, not account
generation entitlement, and do not add a model selector to `submit_music`.

The direct instrumental API accepts a text prompt or one uploaded
`instrumental_id`, as mutually exclusive control modes. The song API accepts
lyrics with a direction prompt and `vocal_id`, or `reference_id` and `vocal_id`;
`melody_id` is exclusive with the other control modes. These are individual
reference roles, not arbitrary media arrays. An uploaded vocal takes precedence
over a gender preference. `vocal_id` comes from the vocal-clone API, rather
than being a raw voice-upload ID.

Upload roles use 30-second MP3/M4A excerpts for reference/instrumental,
5–60-second MP3/M4A/MIDI for melody, and 5–15-second MP3/M4A for voice.
Ordinary uploads are at most 10 MB; longer role excerpts are trimmed by the
provider. Separate soundtrack generation can accept image/video inputs;
these are not inputs to the current `submit_music` route.

Native generation supports up to three outputs (`n`, default two), optional
streaming and failed/timeout statuses. ChatCut requests one output per job.
Charges are per generated song/instrumental including the requested count,
rather than output seconds. No public seed or draft flag, verified current
USD tariff or sample-rate guarantee was established by this audit. Use the
running ChatCut quote for a paid job. Provider download URLs are valid for
30 days, so retain the resulting media before expiry.

Sources, verified 2026-10-27: [song API](https://platform.mureka.ai/docs/api/operations/post-v1-song-generate.html),
[instrumental API](https://platform.mureka.ai/docs/api/operations/post-v1-instrumental-generate.html),
[upload API](https://platform.mureka.ai/docs/api/operations/post-v1-files-upload.html),
[billing API](https://platform.mureka.ai/docs/api/operations/get-v1-account-billing.html),
[FAQ](https://platform.mureka.ai/docs/en/faq.html).
These documented controls do not establish account entitlement or tool exposure.

## Editing, remix, stems and extension

Mureka has separate APIs for region editing, remix, stem separation,
extension and complementary tracks. Those provider abilities are broader
than the current `submit_music` route.

| Native operation | Documented capability                                                                                                                              | Saved dev-account evidence                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Region edit      | Generated/uploaded source; selected region at least 3 seconds                                                                                      | Authenticated source/region validation reached; no completed valid-source edit                              |
| Remix            | `mureka-8` accepts 10–350-second inputs; `mureka-9.5` accepts 10–480-second inputs and adds vocal-only, accompaniment-only and instrumental tracks | Account explicitly rejects `mureka-9.5` on this endpoint; `mureka-8` only reached invalid-source validation |
| Stems            | Separate endpoint with `audio-separation-1/2/3`; MP3/M4A URL or Base64, at most 10 MB                                                              | A valid one-second input returned HTTP 500 without a stem archive; successful processing remains unverified |
| Extension        | Generated/uploaded source and model-specific extension positions                                                                                   | Source validation reached; no completed valid-source extension                                              |

The remix account denial says nothing about the separate new-song endpoint.
Remix input length is not a new-song output duration guarantee. Request
acceptance, invalid-source errors and feature timeouts do not establish a
usable edited output or account access. Explain the actual missing tool route
or returned account restriction; do not describe the provider as lacking the
feature or silently substitute a new song for an edit.

Sources, verified 2026-10-27: [region-edit API](https://platform.mureka.ai/docs/api/operations/post-v1-song-region-edit.html),
[remix API](https://platform.mureka.ai/docs/api/operations/post-v1-song-remix.html),
[stem API](https://platform.mureka.ai/docs/api/operations/post-v1-song-stem.html),
[extension API](https://platform.mureka.ai/docs/api/operations/post-v1-song-extend.html),
[changelog](https://platform.mureka.ai/docs/en/changelog.html).
Account observations are from ChatCut verification on 2026-10-27 (dev endpoints),
not a claim about another account or a deployed production build.
