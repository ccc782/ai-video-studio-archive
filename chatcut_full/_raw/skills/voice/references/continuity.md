# Voice continuity across generated clips

Department handoffs apply when those specialist skills are installed. Otherwise use the current brief and available native owners directly; an absent department does not require a parallel file registry or block an ordinary tool request.

Voice executes auditions, TTS and supported conversion. **Supervising-sound-editor
owns the recurring voice binding and accepted speech source; acting-coach owns
delivery.** The director chooses consequential readings. Casting confirms the
face/voice pairing. A character sheet establishes appearance, not an audible voice.

## Recurring roles: speech before picture

Default to **voice first** for recurring speaking roles. With the coach's playable
direction, record the user's scratch read or synthesize the intended words in the
selected voice. Use the host's recording path, or import an existing phone recording
with `push_asset`; product-help covers in-app recording. Conversion can retain a
performed scratch read when the active host supports it. Audition the actual
performance, rather than inferring delivery from a voice's catalog sample.

With writing tools, sound retains the accepted audio's asset ID/source interval
and acceptance evidence in a native scene/item production note with exact
`{sceneId,elementId}` ownership (local private ID or shared binding alias).
Read current `read_screenplay({documentId,production:true})` before
`edit_screenplay.notes`; preserve its unrelated rich body/metadata. Cite the
writer's shared beat reading in document Notes using checked paragraph-ID/UTF-16
endpoints and a short excerpt. These are manual locators, without native beat IDs
or automatic remapping; a missing owner stays unresolved, not a fake item. A note
does not declare scene presence. Only with writing tools absent use the scene's
`production/breakdown.md` entry. Coach and casting point to that one locator.
Coverage of the same exchange reuses this reading and timing source.
Give video-gen the accepted audio for a supported `refAudios` route. Preserve the audio
separately: conditioning does not establish verbatim, sample-exact or identical
voice reproduction until the output is heard and compared.

Choose a viable picture/sound combination before final cast preparation. Seedance
audio references use reference mode, which excludes strict first/last-frame slots;
realistic faces also need an eligible identity basis. A deliberate stylized cast
can use supported audio-conditioned coverage. Where photoreal input eligibility
is unresolved, sound and the director can choose a separate accepted track with
listener/off-mouth coverage, explicit lipsync, or native dialogue followed by
conversion when available. Video-gen owns route eligibility and capabilities.

## A repair ladder for existing takes

Choose from what must remain fixed, rather than restarting every returning role
with native dialogue:

1. **Keep a usable native performance.** Listen for the exact words, speaker,
   timbre, accent, delivery and sync. A passing native take can stay; its face
   alone does not prove its voice matches the recurring role.
2. **Convert timbre when the performance works.** Check the active host for a
   source-audio conversion operation and the selected voice's supported use.
   The [speech-to-speech evidence](provider-facts.md#speech-to-speech) distinguishes
   native conversion from the dated TTS-only route audit. Implemented source
   work or an open PR does not prove this host exposes it. Compare the result's
   timing, words and timbre; TTS plus lipsync is a different operation.
3. **Replace the reading or regenerate against accepted speech.** Coach supplies
   the delivery correction; voice executes it. Sound updates the accepted-reading
   locator, and video-gen checks the supported audio-reference route. If picture
   stays, editor places the separate audio and sound checks the joins and sync.
4. **Change the mouth only when explicitly requested.** Use lipsync for an
   explicit mouth-to-final-audio request; soundtrack replacement alone does not
   authorize it. Follow video-translation for translated speech.

When conversion is unavailable, explain that specific limitation and the audible
and visible consequences of the available choices. Widget-forms presents an open
choice; existing direction and spend authority persist.

## One binding, re-read before use

Sound records the exact catalog-returned **`voiceRef`** through voice as a literal
**`Voice:` fact in the base character definition's existing `description`** when
writing tools are callable. Read `read_production` and the source screenplay to
resolve the exact definition/local binding; use guarded `edit_production` for a
shared definition or `edit_screenplay.elements` for a private one, preserving
unrequested fields. Shared definitions are not copied into episode records;
there is no typed voice field. Only when writing tools are absent use the
character's `Voice:` line in `production/breakdown.md`. Voice executes sound's owned write; casting confirms and
re-reads the pairing. Costume/state assets inherit the base character's binding.
**Re-read `Voice:` before every voice call**, including for a state. Confirm
current catalog access and supported use. A native read/write failure does not
authorize a second file source.
Keep the binding out of visual prompt prose and user-facing cards; use the saved
voice name. Report a rejected write as unresolved.

A selected voice is a reusable identity choice, not permission for unlimited
speech or new video takes. Follow widget-forms' production decisions for audible
choices and paid work. Voice translates the coach's delivery into the selected
voice's exposed controls; it does not create a competing delivery interpretation.
Keep voice/model consistent where supported and use the
[continuity-control facts](provider-facts.md#tags-delivery-and-continuity-controls).
A reused job is not a seed or proof of an identical performance.

## Review in context

Listen across adjacent clips and joins. Check words, language, speaker, timbre,
pacing, mouth agreement and unwanted background sound against the selected voice
and accepted reading. Keep unreviewed properties unverified. For “the same person
sounds different,” compare the actual recordings and binding, then choose a
repair with sound and the coach; changing the face sheet does not repair timbre.

## Evidence and limits

The separation of voice identity, performance and acoustic perspective follows
[Randy Thom's sound-design essay](https://filmsound.org/articles/designing_for_sound.htm)
and the studied sound acquisition methods. The voice-first default, single
owned accepted-reading locator and repair ladder are ChatCut production guidance,
not a measured continuity rate. [Native speech-to-speech](https://elevenlabs.io/docs/api-reference/speech-to-speech/convert)
is distinct from TTS; the active host schema establishes access. The live
`submit_voice` schema reviewed **2026-10-29** exposes TTS and no source-audio field;
conversion remains conditional. No new speech, video or continuity test was run.
