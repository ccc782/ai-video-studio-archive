---
name: widget-forms
description: |
  Show file inputs, structured questions and preview choices (文件输入/表单/预览选择) for another ChatCut skill using the current host's form controls. Load when that skill needs user input, not for general app or website form development.
---

# Widget Forms

Production picks and paid goes: [production decisions](references/production-decisions.md).

<!-- @surfaces external codex-external -->

### In-app screen recording

When the user wants to record a screen in ChatCut, emit `<record-screen/>` directly
in assistant text, outside a widget or code block, then end the reply. This is a
native action button, not a tool and not a form submit. The user's click selects
screen mode and opens the existing recorder. Explain that they choose the shared
surface and optional microphone/camera there; never claim capture started merely
because the button or picker is visible. Do not append another confirmation CTA.
After successful import, the host submits a follow-up with the recorded asset
references; verify those assets before continuing. Cancellation or save failure
is not completion. Use this tag only inside embedded ChatCut Desktop/Web chat;
external clients must guide the user to the timeline's screen recorder instead.

<!-- @end-surfaces -->

<!-- @surfaces builtin codex-acp claude-acp -->

## Embedded ChatCut Desktop Runtime (highest priority)

When running inside ChatCut Desktop, as the built-in ChatCut Agent or an
embedded ACP agent:

- Choose the interaction protocol from the active host, not from whether the
  agent family is Codex or Claude Code.
- Write `<choices/>` and `<widget>...</widget>` directly in the assistant
  response. They are response text, not tool calls.
- Use `<choices/>` only for one text-only decision. Use `<widget>` for
  file uploads, structured input, or when seeing or hearing a candidate is
  part of the decision.
- Do not call `ask_followup_questions`, discover `visualize`, or call
  `visualize.show_widget`.
- Provider-specific form instructions below or in another skill apply only to
  standalone hosts and do not override this embedded route.
- Emit one interaction mechanism per reply, keep visible labels in the user's
  conversation language, then stop and wait for the submitted answer.

### YouTube publication (embedded runtime only)

When the current catalog exposes `youtube_publish` with an `action` field, use
that one publication tool. For a clear user publication request with complete
metadata, `action:"publish"` freezes the export, submits it through the existing
publisher and performs bounded processing checks. Ask in the conversation only
for missing information, especially the user's `madeForKids` declaration; never
infer it. Private is the default; public and unlisted require an explicit request.
Only report public delivery when the platform confirms processed/public;
private or unlisted is not public success. Connection and selecting an
existing video never authorize a new upload. Do not render a full review form,
a second preview player or another confirmation for a complete request.

Use `action:"prepare"` only for a draft review the user requested. Follow the
same submitted request with `action:"get_publication"`, preserving its project,
chat, account revision and request/export identity. Give the actual work URL as
a Markdown link with its real processing state and visibility. Pending or unknown
is not success. Never repeat an upload after uncertain delivery. Retry a failed
thumbnail separately on the existing video.

Older clients that expose a separate prepare tool and return `reviewWidget`
retain their host review flow: render that exact widget and wait for its submit,
then read that same publication. Do not invent a widget for the unified tool.

### Desktop Instagram publication

Use the available `instagram_publish` operation after the user authorizes that exact public Reel and feed choice. It owns preparation and status follow-up; do not render publication/status forms or Check status buttons. Ask conversationally only for missing required information. Keep the original approval, request, export, account and connection revision for every continuation. `get_publication` stays read-only; only `continuationAllowed:true` permits `instagram_publish` with `action:publish` to continue that same already-authorized READY request. Reconcile an interrupted or unknown request before any new upload. Other platform instructions remain unchanged.

### TikTok required consent (embedded runtime only)

On Desktop, when `tiktok_publish` is available, use its action orchestration
instead of `tiktok_prepare_upload`. Keep export preparation, upload and status
stages internal. Emit `consentWidget` only for TikTok's required personal privacy,
interaction, disclosure and policy choices; the Agent cannot supply that consent.
An unaudited integration cannot publicly publish: report `AUDIT_REQUIRED` and
never substitute a private post. After the user's submit, use `tiktok_publish`
with `action:"get_publication"` and the complete original binding. This continuation
is read-only. Report only actual `share_url` links; no accessible public video or
link does not establish zero performance. Do not send the user to a publishing
manager or ask them to click technical prepare/status steps.

### Native `<widget>` tag syntax (embedded runtime only)

Seven components, the same field kinds a skill page asks with. Six are
self-closing `<form-xxx attr="..."/>`; `<form-visual>` is a block tag. Only
`id` is required. Every field belongs inside `<widget>...</widget>`, even a lone upload: `<widget><form-files id="product_photos" label="Product photos and brand art" accept="image/*" multiple="true"/></widget>`.

- `<form-single id="..." label="..." options='["value|Label","value2|Label 2"]'/>` —
  single choice pills. An "Other" pill is auto-injected in the user's language;
  pass `allow_other="false"` only for closed sets.
- `<form-multi id="..." label="... (multi-select)" options='["a","b","c"]'/>` — multi
  choice; the label must mark it as multi-select in the user's language.
- `<form-text id="..." label="..." placeholder="..."/>` — single-line input.
  For a link (a product page, a website) add `type="url"`.
- `<form-number id="..." label="..." min="4" max="15" step="1" default="10" unit="s"/>`
  — a number within bounds, picked from the list of its values (a typed box
  when it has no bounds). Use it for lengths, counts and amounts instead of a
  choice list of numbers.
- `<form-textarea id="..." label="..." rows="3"/>` — multi-line input.
- `<form-files id="..." label="..." accept="video/*"/>` — upload tile grid. For a character portrait, accept `image/jpeg,image/png` and ask for a clear front-facing image of one person; save the submitted project asset reference through `manage_character`.
- `<form-visual id="..." question="...">` … `</form-visual>` — visual card
  grid. **Block tag, never self-closing, and it has no `options` attribute.**
  Each card is a nested child:
  `<visual-option value="..." name="..." media="https://..."/>`.
  For Design Style catalog cards write **only**
  `<visual-option preset-id="..."/>` using real preset ids returned by
  `manage_design_style action="list_presets"` — the host fills in name,
  thumbnail, and aspect ratio from the catalog. Do not invent display names or
  copy thumbnail URLs for catalog presets. MG style discovery follows the MG
  skill's `manage_design_style list_presets` workflow, using returned catalog
  images and exact Design Style UUIDs. Do not replace the visual decision with
  `<choices/>`, `<form-single>`, `<form-multi>`, or invented prose directions.
  Retry unavailable references while retaining their IDs; report an unresolved
  failure instead of fabricating choices or claiming the catalog was read.
  For character choices use ordinary image cards with the returned `characterId`
  as `value`, the character's name as `name`, and its main image URL from
  `manage_character action="get"` as `media`. Keep a label-to-ID map. Follow
  `digital-human` to reuse a character already attached through
  **＋ → 我的资产 → 角色**; ask only when the intended character is unresolved. A concise
  text question is also valid when a preview is unavailable or unnecessary.

When a missing reference can be supplied by upload **or** link, ask only for
that reference in one widget using the two empty optional fields below. This
uses the host's existing rule that a form without required questions needs at
least one answer. Do not add unrelated choices, defaults, preferences, or a
portrait question to this reference intake: those could enable submission
without a reference. Reuse an already supplied usable reference instead.

```html
<widget>
  <form-files
    id="reference"
    label="Upload a reference video, or paste its link below"
    accept="video/*"
    required="false"
  />
  <form-text
    id="link"
    label="Or paste a reference video link"
    type="url"
    placeholder="https://..."
    required="false"
  />
</widget>
```

Use ordinary preset submission. An uploaded video or nonblank link can advance;
neither and whitespace cannot, and uploads in progress still block submission.
Both supplied values remain in the context. This does not validate URL syntax
or availability: inspect the reference using the existing workflow before
execution and ask for a targeted correction if it is unusable. Preserve known
footage, portrait, preferences and answers. After inspecting the reference, ask
only for other genuinely missing required context using the existing required
fields; do not repeat setup or start paid generation with missing material.

### Project image, video and audio candidates (embedded runtime only)

For images, videos or audio already imported into the current project's Media Pool,
use `<visual-option asset-id="FULL_ASSET_ID"/>` inside `<form-visual>`. Obtain
exact IDs from project/tool results; do not invent IDs or add `value`, `name`,
`media` or `preset-id`. The host resolves the filename and thumbnail, or for audio a
Play/seek player.
Image and video cards share a 16:9 frame, fitting portrait and square sources
without cropping. Video cards show a poster and duration, play muted on hover,
and stop/reset to the poster when the pointer leaves or enlargement opens.
The Enlarge button appears on hover or keyboard focus and opens the Media Pool's
shared preview without selecting or submitting the card. Video previews include
playback, seeking, volume, and the existing transcript sidebar when available.
Submission includes the selected asset's real ID and image, video or audio category.
Unavailable images or audio and removed/foreign assets cannot be selected; a video poster
failure still allows opening the video player. Import candidates before presenting them.

```html
<widget>
  <form-visual id="broll" question="Which shot fits this scene?">
    <visual-option asset-id="FULL_IMAGE_OR_VIDEO_ASSET_ID_FROM_PROJECT" />
  </form-visual>
</widget>
```

For a visual question that accepts several images/videos or references, set
`multiple="true"` on `<form-visual>` and explicitly say multi-select in the
question's language. Merely writing "multi-select" in the title does not enable
it. Each selected card can be toggled independently; submission includes every
selected asset ID. Omit `multiple` (or use `multiple="false"`) for one choice.
Character, voice-library, Design Style catalog, and caption-style pickers remain
single-choice. Do not mark those questions as multi-select.

```html
<form-visual
  id="broll"
  question="选择使用的 B-roll 画面（支持多选）"
  multiple="true"
>
  <visual-option asset-id="FIRST_ASSET_ID_FROM_PROJECT" />
  <visual-option asset-id="SECOND_ASSET_ID_FROM_PROJECT" />
</form-visual>
```

Images and videos can be mixed in one group. Existing Design Style image cards
also support enlargement. This native `asset-id` contract does not extend the
external `ask_followup_questions` schema.

To show a result without asking about it, add `readonly="true"` to its
`<form-visual>`: the cards keep hover, Enlarge and Play but cannot be picked,
show no Other and are never submitted, so they may sit beside a question in the
same widget, and a widget with only read-only cards shows no Submit. When the
person is choosing among media, the cards themselves are the choice; never show
them read-only and ask for the pick elsewhere.

To have the person choose between shots of takes, give each shot its own card,
`<visual-option item-id="ITEM_ID"/>` with nothing else on the option, using the
split items' ids from `preview_timeline` with `itemIds` (short ids work). The
card shows the shot's first frame and plays only that item's stretch of its take:
muted on hover, and with sound on Enlarge, which seeks only within it. These
cards are the choice; `multiple` and `readonly` work as for assets, and a pick
comes back as the item, not the take. A deleted or non-video item shows as
unavailable.

Use `default="..."` to prefill `<form-text>` or `<form-textarea>`. Before
putting dynamic text in any native component attribute, XML-escape it once:
replace `&` first, then encode `"`, `'`, `<`, and `>` as `&quot;`, `&#39;`,
`&lt;`, and `&gt;`. Do not use backslash escapes. The host decodes this attribute
layer before the component renderer performs final HTML escaping.

### Caption style previews (embedded runtime only)

Use a caption chooser when the user asks to see, compare, or choose styles. A
simple “add captions” request does not need a chooser; apply an explicit style
request directly. Load this skill before authoring preview cards.

Discover **published templates** with `edit_captions action="template"` and the
actual caption language in `json`, for example `{"languageCode":"zh-Hans"}`.
Use `json.query` to find a named treatment and the returned
`publishedNextOffset` as `json.offset` for another page. Read
`publishedTemplates`, not a legacy built-in preset list. Select available entries
with a supported language. Published entries include ordinary and
`kind:"motion-graphic"` templates; when the user asks for more expressive or
animated captions, include relevant Motion Graphic templates rather than merely
choosing ordinary presets with decorative names.

Each published template supplies `previewOptions`. Copy the selected option's
`presetId` into `caption-preset-id` and its `languageCode` into the question's
`caption-language`. The identity format is
`catalog:<published template UUID>:<variant language code>`. Do not invent an ID,
use a template name as an ID, or infer the value from an applied caption's label.
Use `en`, `zh-Hans`, `es`, `ja`, or `zh-Hant` exactly as returned. For bilingual
captions, use separate, clearly labeled questions. When targeting existing
captions, use exact `caption-track-id` / `caption-card-id` from `read_captions`;
Web also accepts `caption-source-id`. Language alone cannot distinguish two
same-language tracks or sources.

The example shows the field spelling; replace `RETURNED_TEMPLATE_UUID` with the
UUID from the selected published entry, or copy `previewOptions[].presetId`
verbatim instead of assembling the string:

```text
<widget>
  <form-visual id="caption_template" label="Choose an English caption template" caption-language="en" required="true">
    <visual-option caption-preset-id="catalog:RETURNED_TEMPLATE_UUID:en"/>
  </form-visual>
</widget>
```

The same markup selects published ordinary and Motion Graphic templates. The
host resolves their actual renderer and display name. Do not supply preview
URLs, copied renderer code, CSS approximations, or a built-in replacement. The
normal Other option accepts a typed customization request. Offer a focused set
of published templates; do not add a More/browse-library choice to the widget.

Previewing does not modify the project. Use the current host's preview result
and availability before saying a template can or cannot be previewed. If a
preview fails, inspect its reported reason, correct the ID/language or other
request error, and retry when appropriate. If the requested template remains
unavailable, report that concrete limitation and offer another **published**
template without presenting it as the same treatment. Never use “apply then
capture a still” as proof that a read-only animated preview works.

The host uses actual captions/transcript content when available and otherwise
labels sample text. An empty project alone is not evidence that previews are
unsupported. A preview or successful tool call is not proof that the user saw
animation. On submission, follow the recorded `edit_captions` application and
preparation calls for the original target, and verify the applied published
identity with `read_captions`. If the entry's revision changed, preview the new
revision before applying it. Do not reconstruct settings from the visible name
or apply to a different timeline/track. Standalone hosts use the
`ask_followup_questions` recipe below rather than raw ChatCut widget markup.

Do not write `<form-actions/>` — the host auto-injects a localized submit
button. Leave `submit_label` unset too, unless another skill explicitly
instructs otherwise (the `voice` audition flow sets it).

<!-- @end-surfaces -->

<!-- @surfaces external codex-external -->

Host scope: the `ask_followup_questions` MCP-App widget below renders in hosts that support ChatCut form widgets (Codex). Claude Code does not render MCP-App widgets — use the Claude Code recipe below for the same moments with the same content. Single-question fields and user-language labels apply to every host. The no-file-upload restriction below applies to standalone Codex forms, not the embedded ChatCut Desktop runtime, which supports `<form-files>`.

<!-- @end-surfaces -->

<!-- @surfaces external -->

## Claude Code Runtime (verified 2026-07-15)

Hard boundary: Claude Code does not render ChatCut MCP-App results. Never call
`ask_followup_questions` in this runtime. Use the host-native `show_widget` tool
on the `visualize` server:

1. Discover `visualize.show_widget`, then load its `read_me` with the
   `elicitation` module for the current desktop platform. Follow the current
   contract rather than examples remembered from an earlier session. Load it
   once and reuse it for the rest of the session; do not rediscover or reread it
   for each form. Read
   [references/elicit-recipes.md](references/elicit-recipes.md) only when the
   form contains visual or voice media cards. A plain single/multi/text form
   needs only the current `read_me` contract.
2. Infer first from the conversation, project state, and attachments. Ask only
   for information that is both necessary for the next step and not already
   known. Then render exactly one host-wired `<form class="elicit">` using the canonical header, body,
   group, footer, and fixed
   chrome from `read_me`. Put all related questions, media previews, and the
   single submit action in this one widget; never render a preview widget plus a
   second question UI. Claude Desktop already draws the outer `show_widget`
   frame, so keep the required `.elicit` structure but flatten only its visual
   wrapper with
   `style="border:0; border-radius:0; box-shadow:none; background:transparent"`.
   Do not remove or rename the form, header, body, or footer classes; they remain
   required for answer collection and submission.
3. Map single/multi choices to
   `.elicit-pills[data-name][data-multi]` containing
   `.elicit-pill[data-value]`; use the documented Elicitation controls for
   text and Other values. For an off-list answer, use exactly one
   `.elicit-pill[data-other]` and one adjacent `.elicit-other[data-for]`;
   `data-for` must exactly match the pill group's `data-name`. Visual, voice,
   cards remain selectable `.elicit-pill` controls with clean `data-value`
   attributes. Ordinary and visual choices use buttons. A voice
   choice uses one non-button `.elicit-pill` card that directly contains its
   title, description, and native audio player; current Claude Desktop wires
   selection by the `.elicit-pill` class rather than the element tag.
4. Submit only through `<button type="button"
class="elicit-submit">...</button>`. In Claude Code Desktop this fills the
   composed answer into the user's prompt box; it does not press Send. Use an
   honest fill-oriented action label such as "Fill editing brief".
   Never claim "sent" before that user message appears in chat. Stop the current
   turn and wait for the user to send the filled prompt.
5. Build canonical option tuples before reading media or writing HTML. This is
   a hard preflight gate; do not call `show_widget` until every visible media
   option has an authoritative `(id, display label, description/tags)` source:
   - MG style cards: reuse the active MG skill's shortlist and catalog previews,
     keeping each Design Style UUID mapped to its title. Do not restart discovery
     with `list_presets` when rendering these choices.
   - Explicit Design Style catalog cards: call `manage_design_style` with
     `action: "list_presets"` and `locale` matching the conversation language.
     Choose from that result and copy each returned `id` and `name` exactly.
     Never derive, translate, shorten, or improve a preset name from its image.
   - Voice cards: load the `voice` skill and call `manage_voice` with
     `action:"list"`, normally `voiceType:"all"`, plus the target narration
     language and conversation locale. Choose one returned tuple per card. Keep
     the returned `voiceRef` for official voices, or `customVoiceId` + the exact
     `previewUrl` for custom voices, together with the tuple's type, localized
     name, and summary. Never create a voice name from broad traits or a
     filename.
     Every voice recommendation/selection group also includes a label-only
     clone pill and an Other pill with its adjacent text input, as shown in
     `references/elicit-recipes.md`. Keep the existing voice players in that
     same group. Map the localized clone label to the `voice` skill's
     `clone_voice` branch; do not give clone or Other a player or a voice id.
     If either authoritative source is unavailable or times out, do not fabricate
     options and do not render a misleading form. Report the catalog problem
     concisely and retry only after the source is available.
   - Character cards: follow `digital-human`, using `manage_character action="get"`
     for each candidate's main image URL. Keep `characterId`, name, description,
     and image together. Follow the character recipe in `references/elicit-recipes.md`.
     If the current host cannot display those images, ask a concise text question
     instead of substituting a public portrait.
6. Read [references/widget-media.json](references/widget-media.json), relative
   to this Skill's directory, only after the canonical tuples exist. Desktop
   ships this file with the Skill, including standalone MCP installations; do
   not depend on `CLAUDE_PLUGIN_ROOT` or a separately installed hosted plugin.
   The manifest resolves public media, not display names. Resolve Design Styles
   with `entries["design-style/<UUID>"]` and official voices with their returned
   `sampleMediaKey`, then resolve each entry's `path` against `baseUrl`. Preserve
   the exact key, including a voice's language suffix. Missing entries use the
   exact authoritative label without a player or image; never substitute a
   different voice, language, or style. Character images come from the character's
   own `manage_character get` result, subject to the current host's media policy.
   Claude controls the widget's resource allowlist. Do not embed provider,
   ChatCut, S3, localhost, or private/runtime media URLs in the form, including
   custom voice `previewUrl`. Keep ready custom voices as label-only choices;
   audition through a supported host media surface or ChatCut before applying.
   Never download, resize, transcode, base64-encode, print, or save form media
   or build intermediate HTML/JSON files at runtime.
7. Keep visual sets focused: show 3 strong choices by default and expand toward
   6 only when the user asks to browse more broadly or the decision genuinely
   needs that range. Keep the HTML payload small; remote media bytes must never
   enter the prompt or widget arguments.
8. Write zero event handlers and zero custom scripts. Voice audition uses a
   single non-button `.elicit-pill` card with its native `<audio controls>`
   nested directly inside. Clicking the card or its player selects that voice
   through the host's delegated `.elicit-pill` handler, while playback remains
   browser-native. Do not wrap the player in a `<button>` and do not create a
   separate selector card above it. Do not use
   `sendPrompt(...)`: live testing shows that it also only fills Claude Code
   Desktop's prompt box despite its read-me wording.
9. Do not add file input to an Elicitation form: one file group currently breaks
   handoff for every answer. Ask for missing source media outside the form by
   telling the user to drag it into the chat input, then import the readable
   local path with Desktop's `push_asset` tool.
10. In the structured collection scenarios covered by this skill, do not replace
    the combined form with `AskUserQuestion`; that modal is more interruptive and
    loses the single multi-question intake experience. This does not restrict
    normal `AskUserQuestion` use in unrelated workflows. If `show_widget` is
    genuinely unavailable, ask concisely in ordinary chat.

For media forms, minimize first-render latency by starting all independent
preparation together after this skill loads: load the current Elicitation
`read_me`, read this skill's media recipe and manifest, and fetch only the
authoritative catalogs actually needed by the form. Call
`manage_voice action="list"` only for voice cards; call `manage_design_style list_presets`
only for explicit catalog-preset pickers. MG reference choices reuse the active MG
workflow's fetched shortlist and details.
Do not serialize independent reads, inspect unrelated skills, probe media URLs,
or create intermediate files. Reuse all loaded local contracts and catalogs for
later forms in the same session. Once the required option data is available,
`show_widget` is the final call.

Claude Elicitation file attachments are not ChatCut project imports. When the
attachment is available as a readable local path, use Desktop's `push_asset`.

Use user-language readable copy for `data-name` and `data-value`; the host puts
those strings directly into the filled answer line. Keep preset ids and voice
ids out of those attributes, and retain a label-to-id map from the
tool results in context. The host formats the answer as `<header> details —
<data-name>: <value> · ...`, with comma-separated multi-select values. Once that
line appears as a user message, map each visible label back to the internal id
from the candidate list and continue without asking the same questions again.

Immediately before `show_widget`, audit every media card in both directions:
the visible label must map to exactly one authoritative tuple. Its media must
resolve from that tuple's bundled manifest key for Design Styles and official
voices, or equal that character's main image URL from `manage_character get`
when the current host permits it. Custom voices have no inline player in this
public-media recipe. Use a text question for characters whose images cannot be
shown. A label copied from a different ID, an invented alias, a shortened official
voice name, or media chosen before the source lookup is a failed preflight.
Fix the tuple instead of rendering it.

<!-- @end-surfaces -->

<!-- @surfaces codex-external -->

## Codex Runtime

Hard boundary: use the ChatCut MCP Apps form tool in Codex. Do not copy Claude
Code's Elicitation HTML or `show_widget` recipe into a Codex conversation, and
do **not** output raw ChatCut native `<widget>...</widget>` HTML; Codex cannot
render that editor-only protocol.

### Runtime Rule

Call `ask_followup_questions`. This is the Codex/external-MCP equivalent of the
native ChatCut widget form protocol.

Plan the whole questionnaire before calling the tool. Send one final form, not a
trial form followed by a corrected form. The tool supports at most 12 fields; if
the user asks for more questions, merge related prompts into combined fields
before the first call.

After calling `ask_followup_questions`, stop the turn and wait for the submitted
answer to appear in chat. Do not apply a choice, create assets, or continue
planning from a recommendation until the user's selection is present in the
conversation.

### Supported Field Mapping

Build a `fields` array. Write every visible string in the user's conversation
language.

Fields are required by default. Set `required: false` only when the user may
genuinely skip that field; never make a blocker optional merely to let the form
submit. If the user selects an explicit Other option, its text entry must also be
filled before submission.

- Native `<form-single>` -> `{ type: "single", variant: "default" }`
- Native `<form-multi>` -> `{ type: "multi", variant: "default" }`
- Native `<form-text>` / `<form-textarea>` -> `{ type: "text" }`
- Native `<form-visual>` -> `{ type: "single", variant: "visual" }`
- Caption style previews -> a visual field with `captionTarget` and per-option
  `captionPreview`, as described below.
- Voice audition cards -> `{ type: "single", variant: "voice" }`

The current Codex text field supports `placeholder`, not a prefilled value.
When another skill supplies suggested text, show it as the placeholder and make
clear that the user must enter or edit the text before submitting. Do not claim
that a placeholder is already filled in, or invent an unsupported default field.

### Form Copy Tone

For form-level text (`title`, `prompt`, `fields[].label`, `submitLabel`, and
`messagePrefix`), write like ChatCut is a capable video-making partner inviting
the user to describe what they want, not like a rigid survey.

Aim for:

- Warm, open-ended, and action-oriented. The copy should imply "choose the
  closest video need or just tell me your idea; we can figure it out together."
- Short and scannable. Use one natural sentence for `prompt` and concise
  question labels.
- Honest capability framing. ChatCut can help with many video workflows, but do
  not claim unsupported abilities or guarantee a result before inputs are known.
- The user's language and local product terms. Keep "ChatCut", "B-roll",
  "Motion Graphics", "MG 动画", model/product names, and platform names in their
  established forms.
- User-facing creative wording. For early planning or creative-intake forms,
  prefer natural terms such as idea, direction, plan, story, shot list, audience,
  mood, or video need over internal production-document language.

Avoid stiff labels such as "Select video type" or "Please choose the video type
for this project" unless the host has no room for warmer copy.

Do not include file-upload questions in Codex forms. If a task actually needs
source media and the project/chat does not already have it, ask the user
separately to upload files through the Codex composer Add files flow or directly
in the ChatCut editor. File upload is not a default prerequisite for every
questionnaire; only ask for it when the next editing step depends on missing
media.

For choice fields:

- Use `id` for the internal value the next tool call needs.
- Use `label` for what the user sees.
- For ordinary single-select and multi-select cards (`variant: "default"`), keep
  options label-only. Do not add per-option `description` unless the user cannot
  distinguish the choices from labels alone.
- Use `description` mainly for voice cards. Visual style cards should usually
  use only `preview` + `label`.
- When an off-list answer is acceptable, add an explicit option with
  `id: "__other__"` and a `label` in the same language as the rest of the form,
  using the word the user would expect for an off-list answer. The widget will
  turn this option into a text entry when selected. Use `otherPlaceholder` if
  the text entry needs a placeholder.

For visual cards:

- Use real image URLs or data image URLs in `preview`.
- For character selection, follow `digital-human`. Use the returned `characterId`
  as `id`, its name as `label`, and its main image URL from
  `manage_character action="get"` as `preview` in a `type:"single", variant:"visual"`
  field. Preserve the label-to-ID mapping and use only that character's image.
  If the user already selected a character, skip the picker. If there are no saved
  characters, ask for a portrait to create one; if images cannot be shown, ask a
  concise text question. Other describes a different request and is not a character ID.
- For MG style choices, reuse the active MG skill's shortlist. Use the exact
  Design Style UUID as `id`, its returned name as `label`, and `thumbnailUrl`
  as `preview`.
- For an explicit Design Style catalog picker, map real returned preset metadata
  to `{ id: preset.id, label: preset.name, preview: preset.thumbnailUrl }`.
  `list_presets` is also the MG catalog discovery entry.
- Never hardcode catalog preset ids unless the user already selected one.

For voice cards:

- Keep existing voice auditions, a clone action, and Other in the same
  `type:"single", variant:"voice"` field. These external forms do not
  automatically add the native picker's clone or browse actions.
- After the returned voice options, always append
  `{ id: "clone_voice", label: "Clone my voice" }` (or the localized
  equivalent of "Clone another voice" when a ready clone exists), without
  `audioUrl`, and `{ id: "__other__", label: "Other" }`. Localize both labels
  and `otherPlaceholder` to the conversation language. Other opens the existing
  text input for different voice requirements. Preserve both actions even when
  there are only two candidates or the account may need an upgrade to clone.
- On submission, hand `clone_voice` or the Other text back to the `voice`
  skill's matching branch; neither is an existing voice selection for TTS.
- Use `audioUrl` for the sample file.
- Use the exact `previewUrl` returned by `manage_voice`. Do not pass localhost
  sample URLs or reconstruct an origin; MCP host iframes do not reliably
  resolve editor-local media.
- Keep user-visible descriptions provider-neutral. Describe the voice the same
  way the native ChatCut audition UI does: gender / age range / tone / use case,
  such as `Female / young / friendly, general` or `男 / 中年 / 低沉知识解说`.
  Do not show provider names like ElevenLabs or Doubao in option descriptions.
- Keep each option's type and selection fields together:
  - Official voice: use the returned `voiceId` as the option `id`, retain its
    returned `voiceRef`, and pass that `voiceRef` alone to `submit_voice`.
  - Custom voice: use the returned `customVoiceId` as the option `id`, preserve
    its exact `previewUrl`, and call `manage_voice` with `voiceType:"custom"`,
    `action:"apply"`, and that `customVoiceId` after selection. Do not require a
    custom tuple to contain an official `voiceId` or `provider`.

### Caption style previews

Use `ask_followup_questions` for a request to see, compare, or choose published
caption templates, including a showcase. A simple “add captions” request does
not require a chooser.

Read `edit_captions action:"template"` with the intended caption language in
`json`, for example `{"languageCode":"zh-Hans"}`. Search with `json.query` or
continue with `json.offset` from `publishedNextOffset`. Choose a focused set
from `publishedTemplates`; include relevant `kind:"motion-graphic"` entries
when the user requests expressive or animated captions. Do not source choices
from legacy built-in preset lists or substitute ordinary styles for MG.

For each selected published entry, copy its returned `previewOptions` data.
Use the option's `presetId` for the option `id`, the published template's exact
`name` for `label`, and the returned `captionPreview` object:

```json
{
  "id": "catalog:RETURNED_TEMPLATE_UUID:en",
  "label": "RETURNED_TEMPLATE_NAME",
  "captionPreview": {
    "kind": "catalog",
    "templateId": "RETURNED_TEMPLATE_UUID",
    "revision": 17,
    "languageCode": "en"
  }
}
```

The values above illustrate the shape; replace all identity, revision, name and
language values with the live returned option. In particular, do not guess a
UUID or revision or use `kind:"preset"` for a published template. Put these
options in a `type:"single", variant:"visual"` field, with an explicit
`{ "id":"__other__", "label":"Other" }` localized to the conversation.
Do not add a More/browse-catalog choice or invent thumbnail/video URLs.

Caption languages are `en`, `zh-Hans`, `es`, `ja`, and `zh-Hant`. If the field
has `captionTarget.languageCode`, it must equal the option's returned variant
language. Use separate fields for different languages. Copy any target
`timelineId`, `captionsItemId`, `trackId`, `cardId`, or `sourceId` from project
reads; do not invent them. A sample-only chooser may omit `captionTarget`.

The Web host renders the exact published ordinary/MG template as a labeled
sample and does not apply it on submission. Other hosts must be checked through
the same preview request and returned `available` / `unavailableReason`; do not
claim Desktop support or lack of support without that result. Inspect preview
availability before inviting review. Correct a stale revision, unsupported
language, or other reported request error and retry when appropriate. If the
host still cannot render that published template, explain the observed
limitation; offer another compatible published template or the supported Web
preview surface. Never replace an MG preview with ordinary CSS or claim that a
static capture demonstrates its animation.

Previewing does not modify the project and does not require creating an asset,
transcribing an empty project, or first applying the template. After selection,
follow any recorded application/preparation recipe for its exact original
target. For a sample choice, inspect `read_captions` and the live catalog before
applying the selected `catalogTemplateId` and `languageCode` to the intended
track. Re-preview if the published revision changed. A successful tool call or
selected sample is not proof that animation was displayed or applied.

### Current Gaps

`ask_followup_questions` is for structured answers only. It does not support native
custom HTML, timeline parameter bridges, editor item selection, or file upload
fields. For files already held by the agent runtime or attached directly to the
chat outside this card, pass the readable local path to Desktop's `push_asset`
tool. Do not upload the file through an external media-import session.

### Example

```json
{
  "title": "Your video idea",
  "prompt": "Choose or fill in what you have in mind so ChatCut can pick a good starting direction.",
  "submitLabel": "Send idea",
  "messagePrefix": "Continue with this video direction:",
  "fields": [
    {
      "id": "goal",
      "label": "What's the main goal of this video?",
      "type": "single",
      "required": true,
      "options": [
        { "id": "product_intro", "label": "Product intro" },
        { "id": "social_ad", "label": "Social ad" },
        { "id": "__other__", "label": "Something else" }
      ]
    },
    {
      "id": "elements",
      "label": "What should it include? (Select all that apply)",
      "type": "multi",
      "required": true,
      "options": [
        { "id": "broll", "label": "B-roll" },
        { "id": "logo", "label": "Brand logo" },
        { "id": "__other__", "label": "Something else" }
      ]
    }
  ]
}
```

<!-- @end-surfaces -->

<!-- @surfaces builtin codex-acp claude-acp -->

## MG Design Style choices

The MG skill owns discovery and applying the answer. Reuse its shortlist from
`manage_design_style list_presets`; render catalog cards with their exact UUIDs:

```html
<widget>
  <form-visual
    id="mg_style"
    label="Choose a Motion Graphics style"
    required="true"
  >
    <visual-option preset-id="CATALOG_DESIGN_STYLE_UUID" />
  </form-visual>
</widget>
```

For a saved custom style, use an ordinary `visual-option` with its Design Style
UUID as `value`, returned name and `thumbnailUrl` as `media`. Keep the
label-to-UUID map and whether the choice is a saved style or catalog preset.
Previewing a style requires no media import. Style pickers have no Other card:
the host appends a "More" card that opens the style library, and a library pick
arrives as hidden context with its Design Style UUID. A card picked in the grid
submits its visible name; map it back through the label-to-UUID map. Write only
real choices; voice pickers keep their host clone action. Character selection follows
`digital-human` and the ordinary image-card recipe above.

<!-- @end-surfaces -->
