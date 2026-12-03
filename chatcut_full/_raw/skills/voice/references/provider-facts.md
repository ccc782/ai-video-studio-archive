# Voice provider and route facts

Historical audit: claims about route exposure, limits, account access and prices below apply only to their cited date/source. For a current request, the parent SKILL.md, its current model guide, live tool schema/catalog and exact quote take precedence. Do not treat an old absence or account failure as a current restriction. This review did not rerun provider requests.

This reference owns speech and sound model facts and limits for this Skill.
Verified 2026-10-27 from supplied official API research and ChatCut verification
(dev endpoints). ChatCut observations refer to the dev source
snapshot `b3cbb24df8b42009c36e24d538d7bcbe761c7746`; they do not establish
production deployment. The current catalog's `supportedUses` and
`capabilities.supportedControls` identify each selected voice's usable controls.

## Current build capabilities

The 2026-10-27 route audit below is dated evidence. Fresh beta
`70d7fe57ca083a4ff1f4b8666f8fcccd60b38458` now advertises model-specific
controls and text limits through `capabilities.controls.models` and returns
`modelGuidance` from voice discovery. Use those current fields rather than
assuming the old audit defines the live allowlist. The source owner is
[`elevenlabs-models.ts`](https://github.com/ChatCut-Inc/chatcut/blob/70d7fe57ca083a4ff1f4b8666f8fcccd60b38458/packages/toolkit/src/ai/elevenlabs-models.ts).

Keep the default model when it supports the request. Pass the target narration
language code to discovery and read `modelGuidance`; catalog language tags and
sample language do not guarantee that every model supports that language.
Beta guidance selects v3 or v4 explicitly for Vietnamese/Thai and rejects
numeric speed on v4/v4 Turbo. Official audio tags require an explicitly selected
model advertising them. These are current code/catalog contracts, not new
provider-output tests: beta still posts to the TTS endpoint. If an advertised
model fails there, report that route failure without assuming a dialogue
endpoint was exposed or silently changing models. Keep `locale` for display
names, independent from narration language.

## TTS models and text ceilings

The inspected ElevenLabs adapter posts one unsplit text request to
`/v1/text-to-speech/{voice_id}`. Its default is `eleven_multilingual_v2`;
`modelId` is a string field, not a promise that every provider model uses this
endpoint. The tool does not automatically split text that exceeds a model's
ceiling.

| Provider model             | Native route and documented text ceiling                       | 2026-10-27 audit / current-build distinction                                                       |
| -------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `eleven_multilingual_v2`   | TTS, 10,000 characters                                         | Current default                                                                                    |
| `eleven_v3`                | TTS, 5,000 characters; also a separate dialogue route          | Official tag route in that audit; use current model capabilities                                   |
| `eleven_flash_v2_5`        | TTS, 40,000 characters                                         | Same endpoint family; documentation alone does not verify this account's generation access         |
| `eleven_v4`                | Text-to-Dialogue, 10,000-character model ceiling               | Dialogue endpoint in that audit; beta now advertises TTS v4, without new output verification here  |
| `eleven_v4_turbo`          | Dialogue WebSocket; exact request ceiling not established here | Native realtime route; beta advertises the model with no speed, without endpoint verification here |
| `eleven_v3_conversational` | Dialogue WebSocket                                             | Separate realtime route; no ChatCut route established                                              |

Keep a request within the selected model's ceiling. For longer narration,
choose suitable supported requests and join their completed audio if the user
wants one continuous asset. Character ceilings do not promise a speaking
duration. The exact TTS boundaries and v4 account access were not live-tested
in this audit. Native dialogue allows up to ten distinct voices, but recommends
at most 2,000 total characters per request for reliability even where a model's
nominal ceiling is larger. The inspected TTS adapter estimates `durationMs`
from MP3 byte count; measure the actual media for precise placement.

Sources, verified 2026-10-27: [models](https://elevenlabs.io/docs/overview/models),
[TTS API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert),
[dialogue API](https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert),
[ChatCut schema](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/contracts/submit-voice/index.desktop.ts),
[TTS adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/voice/elevenlabs-tts.provider.ts).

## Tags, delivery and continuity controls

In the 2026-10-27 audit, an official catalog voice advertising `audioTags` required `modelId:"eleven_v3"` with the selected `voiceRef`. The adapter
did not select that model merely because the text contained tags. For the live
route, use **Current build capabilities** above. Provider v4
also supports expressive tags, through its separate dialogue route. v3/v4 do
not support SSML break tags. [Delivery guidance](delivery-controls.md) gives
text examples; use audible descriptions suited to the selected voice rather
than treating tags as guaranteed performance commands.

| Control family      | Native ElevenLabs TTS                                                                               | Inspected ChatCut route                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Speed and stability | Speed 0.7–1.2; stability 0–1                                                                        | Exposes both for compatible official voices                                         |
| Seed                | Best-effort uint32; not deterministic                                                               | No seed field; reusing a ChatCut job is not a provider seed                         |
| Pronunciation       | Up to three pronunciation dictionaries                                                              | No dictionary field                                                                 |
| Adjacent context    | Previous/next text or up to three previous/next request IDs per side; keep the same model           | No adjacent-text/request-context fields                                             |
| Language            | Model-dependent `language_code`; unsupported codes are ignored; multilingual v2 does not support it | No ElevenLabs language field; `explicitLanguage` belongs to a different voice route |
| Output format       | Codec/sample-rate/bitrate selections, some plan-dependent                                           | Fixed `mp3_44100_128`                                                               |
| Exact duration      | No exact-duration TTS field                                                                         | Inspect completed media and edit timing                                             |

Keep the same selected voice and model, preserve pronunciation and surrounding
performance context in the text, and listen across joins. Those choices help
continuity without guaranteeing identical timbre or timing. Native context,
dictionary and seed features require an exposed route before they can be
passed through ChatCut. The catalog's cloned-voice route is Fish Audio, so
its source limits and cue syntax must not be attributed to ElevenLabs.

Sources, verified 2026-10-27: [TTS API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert),
[default settings](https://elevenlabs.io/docs/api-reference/voices/settings/get-default),
[prompting guide](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices),
[ChatCut schema](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/contracts/submit-voice/index.desktop.ts),
[TTS adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/voice/elevenlabs-tts.provider.ts).

## Speech-to-speech

Native voice conversion uses `/v1/speech-to-speech/{voice_id}` with source
audio. A saved dev-key request using `eleven_multilingual_sts_v2` converted a
one-second WAV into a valid approximately 1.022-second MP3. That establishes
this key/model operation, not every model or deployment. The inspected
`submit_voice` adapter exposes only TTS; enabling conversion needs a
source-audio endpoint/tool change. A TTS `modelId` substitution cannot do it.
The separate model-list request's missing `models_read` permission does not
negate this completed conversion or establish other endpoint entitlements.

Sources, verified 2026-10-27: [speech-to-speech API](https://elevenlabs.io/docs/api-reference/speech-to-speech/convert),
[ChatCut TTS adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/voice/elevenlabs-tts.provider.ts),
ChatCut verification on 2026-10-27 (dev endpoints) (valid output inspected, not HTTP status alone).

## Sound effects

The native `/v1/sound-generation` API documents and the saved endpoint
validator confirms **0.5–30 seconds**. A capability guide's 0.1-second minimum
conflicts with that schema/validator. Its schema enumerates
`eleven_text_to_sound_v2` and `eleven_text_to_sound_v3`; neither the enum nor a
default-model generation proves entitlement to both explicit model IDs or a
model-specific higher ceiling. Native controls include optional automatic
duration, prompt influence 0–1 (default 0.3) and a seamless-loop option. The
official help guide documents a 450-character prompt limit. No reference-media
or seed input was established.

The inspected ChatCut `submit_sound` uses that same sound-generation endpoint,
with a **0.5–22-second** schema limit and an independent adapter clamp. It
exposes `prompt` (at most 450 characters), `durationSeconds`, `promptInfluence`
and `name`; the adapter defaults omitted duration to four seconds, omits
`model_id` and exposes no loop control. A ChatCut job label therefore does not
establish which upstream default model produced it. Offering 30 seconds
through this tool needs the schema and adapter changed together in the
running build.

The saved direct request for 0.5 seconds produced a valid approximately
0.480-second MP3 with `model_id` omitted. The 30-second upper bound is
validation evidence; a full 30-second output was not generated. Inspect actual
audio length when precise placement matters: the inspected SFX adapter's
`durationMs` copies the requested duration rather than measuring the MP3.

Sources, verified 2026-10-27: [SFX API](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert),
[SFX help](https://elevenlabs.io/docs/help-center/product/core-capabilities/sound-effects/what-is-sound-effects),
[ChatCut schema](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/contracts/submit-sound/index.desktop.ts),
[SFX adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/voice/elevenlabs-sfx.provider.ts),
ChatCut verification on 2026-10-27 (dev endpoints).
