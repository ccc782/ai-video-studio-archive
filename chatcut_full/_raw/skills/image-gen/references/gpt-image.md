# Shared GPT image constraints

Historical audit: claims about route exposure, limits, account access and prices below apply only to their cited date/source. For a current request, the parent SKILL.md, its current model guide, live tool schema/catalog and exact quote take precedence. Do not treat an old absence or account failure as a current restriction. This review did not rerun provider requests.

Reviewed 2026-10-27 for `gpt-image-2`, `gpt-image-2.5-flare` and
`gpt-image-2.5-sunburst`. Use [tool fields and reference preparation](tool-contract.md)
with the selected model's reference. These are still-image routes: text/image
input, image output; video/audio references and timed video output are not
exposed.

## Documented provider capability and exposed route

- Direct OpenAI image edits document up to 16 PNG/JPEG/WebP references; use
  ChatCut's lower cap in the tool contract. The direct 16/17 boundary was not
  proven here because both attempts failed decoding invalid image data.
- Keep prompts at **32,000 characters or fewer**. Each tested GPT endpoint
  explicitly rejected 32,001; ChatCut's reviewed schema checks nonempty text
  without prechecking this maximum. Preserve the exact provider error when
  reporting a failure.
- Custom size rules: both edges divisible by 16, each edge at most 3840,
  total 655,360–8,294,400 pixels, aspect from 1:3 to 3:1. The direct routes
  explicitly rejected violations of each rule in the saved validation
  receipts. Output above 2560×1440 is documented as experimental; this does
  not make every `2K` request experimental.
- ChatCut computes pixel sizes from `aspectRatio` and `imageSize`. At 16:9,
  its `2K` maps to **2304×1296**, and `4K` to **3776×2128**. Tier names do
  not promise a 2048/4096-pixel edge and do not mean Gemini's pixel canvas.
- The native edit API has an optional alpha mask associated with its first
  image, with no exact boundary guarantee. The reviewed `submit_image` schema
  exposes no mask field. Reference-conditioned editing alone does not
  preserve original pixels.
- No seed or identity-lock field is established by this tool contract.
  Inspect exact text, recurring identities, composition and unchanged regions.

For prompts, quote required lettering, describe relative positions, identify
reference roles and state the intended changes and preserved content. Use
`low` quality for an authorized draft when useful; a draft is a quality choice,
not a separate model or a required first render.

## What the saved dev evidence proves

All three exact model IDs completed one low-quality **1024×640** generation
with a final PNG. This establishes that exact direct dev route at that size,
not every edit mode, production deployment or final output quality. The
2304×1296 and 3776×2128 attempts reached invalid-reference decoding errors;
no actual `2K`/`4K` image was produced. Those failures establish neither
high-resolution success nor high-resolution unavailability. Use the exposed
tiers within the user's scope and inspect the actual returned dimensions.

Sources, reviewed 2026-10-27:

- [OpenAI edit API](https://developers.openai.com/api/reference/resources/images/methods/edit), [image generation guide](https://developers.openai.com/api/docs/guides/image-generation).
- [Pinned pixel mapper](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/packages/toolkit/src/generation/image-contract.ts#L23), [pinned OpenAI adapter](https://github.com/ChatCut-Inc/chatcut/blob/b3cbb24df8b42009c36e24d538d7bcbe761c7746/apps/backend/src/generation/providers/image/openai-image.provider.ts#L206). Pinned dev source is not deployment proof.
- ChatCut verification on 2026-10-27 (dev endpoints): generation receipts for `gpt-image-2`, `gpt-image-2.5-flare` and `gpt-image-2.5-sunburst` prove the small outputs. The matching 2304x1296 and 3776x2128 boundary receipts do not prove high-resolution outputs. The 32001-character prompt and minimum-pixel, maximum-pixel and ratio checks, plus the 4096x4096 and 1025x1024 boundary checks, contain explicit validations. These observations refer to the supplied 2026-10-27 audit, not a new request.
