# 剪辑核心



---

## talking-head-guide

---
name: talking-head-guide
description: |
  Edit speech-led videos and interviews in a ChatCut project: choose the strongest moments and make short highlight clips (访谈高光/切片), remove fillers and repeated takes, tighten pacing, or add B-roll, music and captions. Covers talking-head, multi-speaker interviews, video podcasts, lectures and tutorials (剪口播/访谈剪辑/去口癖/删停顿). Use even when ChatCut is unnamed. Not for footage without speech.
user-invocable: true
---

# Speech-Led Video Editing (Talking Head, Interview, Podcast)

## What this skill covers

**Required input**: an existing speech-led source registered in the project — for example a single-speaker talking-head / 口播, a two- or multi-speaker interview / 访谈, a video podcast, lecture, tutorial, or course. For a local file or conversation attachment, register its readable path with Desktop `push_asset`, then start transcript-based A-roll editing as soon as the transcript is ready. If the user wants to start without source footage (e.g., generate a fresh talking-head from scratch), this skill doesn't apply.

### When source media is missing

- **Inside ChatCut Desktop (including embedded agents):** Reuse source media already in the project or at a user-provided accessible path; otherwise, load `widget-forms` and include a native upload widget in the reply: `<widget><form-files id="source_media" label="Source footage" accept="video/*,audio/*" multiple="true"/></widget>`. Put any related edit preferences inside the same widget; follow `widget-forms` for the full contract.
- **Standalone Claude Code and Codex:** If the source is already a project asset, continue from that asset without registering it again. If the source is a readable path on this computer, call Desktop `push_asset` with that path. Do not start an external media-import or upload-session workflow.

The Desktop session is already pinned to the current project. Use project tools for targeting and ask the user to open the target project in ChatCut Desktop only when a local tool reports that the editor is closed or showing a different project.

Independent treatments that can be applied to speech-led videos. Pick the ones that match what the user wants — not all are needed every time.

- **A-roll editing** (Chinese product term: **语音剪辑**, including **去口癖、停顿、重复**) — transcript-based speech editing. Common operations include cleanup, highlight extraction, restructure, opening hook, and others as needed for the aligned outcome.
- **Motion graphics overlay** (write the full name **Motion Graphics** in English user-facing copy, not "MG"; the fixed Chinese product term is **MG 动画**, not alternatives such as "动效", "字幕条", or "动态字幕") — reinforce key information, structured content, and topic transitions with on-screen motion graphics
- **B-roll** (industry term — keep as "B-roll" in any language, do not translate) — cover jump cuts or visualize what's being said
- **Background music** (Chinese product term: **背景音乐**) — set mood and smooth micro-gaps
- **Captions** (Chinese product term: **字幕**) — on-screen text for accessibility
- **AI Voice Isolation** (Chinese product term: **AI 人声隔离**) — clean or isolate spoken human voice with MossFormer2, picture untouched. See the `voice-isolation` skill.

> When the user's language is Chinese, **use the exact product terms in parentheses above** in widget options, choices options, and conversation copy. Do not retranslate them; that would conflict with terminology elsewhere in the product.

## What shapes the edit

Beyond picking treatments, a talking-head edit is shaped by several orthogonal variables. When the user's ask is vague, these are what's worth clarifying first:

- **Target** — platform (YouTube / TikTok / Shorts / ...), desired length, aspect ratio
- **Which treatments to apply** — the treatments above are optional; don't assume all of them apply
- **Pacing / tone** — tight / energetic / formal / casual; brand or voice preferences if stated. (For MG visual style, follow the active Motion Graphics skill/workflow.)

When more than one of these variables is missing, ask with one form after loading `widget-forms`. Do not ask markdown numbered questions and then append `<choices/>` for only one part of the same intake.

## Order of execution

When multiple treatments have been aligned with the user, they depend on each other and must be finalized in dependency order. This section is **only relevant after alignment** — it doesn't tell you what to start with on a fresh request.

The speech timing (set by A-roll editing) anchors everything downstream — MG placement, B-roll cut-covers, music duration, and caption sync all reference the final speech timeline.

So: finalize A-roll editing before committing any visual, audio, or text layer. Don't write captions against pre-edit speech, don't cut music to pre-edit length, don't place MG against timing that will shift.

**Checkpoints.** Unless the user asked to run end-to-end without stopping, stop for confirmation where later work depends on the result: after A-roll editing finalizes the speech timing; before MG generation (confirm style and direction, and, when it isn't obvious, whether it sits over the video as an overlay or takes the whole frame); and after each generated layer (MG, B-roll, music) before building on it. Take these one at a time. Reversible finishing edits such as captions or `smooth_audio` do not need a forced stop. An upstream mistake forces redoing everything downstream (e.g., MG placed against pre-cleanup timing wastes generation credits when the timeline shifts).

---

## A-roll editing

### Scenario

In a talking-head workflow, the first step is usually A-roll editing: editing the original spoken footage.

A-roll edits are ultimately applied to the timeline and change what the viewer actually hears and sees. However, the editing decisions should usually start from the transcript, because the core question is: what spoken content should the viewer hear, and what should be removed, compressed, or reordered?

### Common A-roll tasks

A-roll editing is not only cleanup. First decide what spoken-content task the user is asking for, then choose the editing strategy and tools.

Common tasks:

- **Cleanup** — remove mistakes, repeated attempts, verbal habits, filler words, and meaningless pauses so the speech becomes clearer and more natural.
- **Highlight extraction** — pull the most valuable, opinionated, emotional, or topic-relevant moments from longer footage.
- **Restructure** — reorder spoken content, such as moving the conclusion earlier, grouping by topic, or combining scattered parts into a clearer structure.
- **Hook / short version** — use a strong claim, result, conflict, or question from the source as the opening, or compress long content into a shorter version.
- **Target-script / script alignment** — match, keep, and reorder spoken content according to a user-provided target script, target paragraph, or desired content.

Cleanup is the most common task and the one most likely to fail from bad boundary decisions. It is described in detail below. Other tasks get shorter rules, but still follow the shared A-roll principles: complete meaning, clear boundaries, and natural listening flow.

### Shared A-roll principles

These principles apply to all A-roll tasks, not only cleanup.

- **Decide the task before choosing the tool.** Do not let tool availability change the editing strategy.
- **Edit by complete semantic units.** Whenever possible, move/delete/keep complete sentences, complete ideas, complete answers, or complete steps. Do not cut out a half-sentence just because a few words match.
- **When the task names what to keep, trim to that boundary.** The inverse of the rule above, for any task that specifies which content to keep — restoring a specific sentence, matching a target script, pulling a named highlight, building a version: keep exactly the requested span. Trim the kept range to start and end at the requested words and drop the off-script head/tail of the source `[sN]` segment it sits in; keeping a whole segment for one requested sentence is over-keeping that drags in unrequested speech. This applies only when the task names what to keep — never to open-ended cleanup, where you keep complete units (above).
- **Do not stitch unfinished fragments across retakes.** Do not combine incomplete pieces from different attempts into one artificial sentence. This does not make the earlier attempt disposable: keep a complete useful lead-in, setup, contrast, category, evaluation, or context if it is not repeated later and can naturally connect to the later complete retake.
- **Preserve connective tissue.** List labels, contrast words, subjects, verbs, and adjacent source words are not filler when removing them makes a kept idea ungrammatical, abrupt, or misleading. Trim the smallest span that keeps the line speakable.
- **Keep listening flow natural.** The result should still have natural phrasing and breathing room. Do not make sentences feel glued together just to make them "clean."
- **Be conservative when boundaries are uncertain.** If unsure whether a cut harms meaning, logic, or listening flow, keep it or make a smaller cut.
- **Preserve speech, not recognition artifacts.** Keeping uncertain audio does not require keeping a suspected ASR token in captions. When adding captions, load `transcription`, check suspicious words against actual speech, and correct confirmed caption-only errors without cutting audio. A request not to change spoken words protects the performance, not recognition mistakes. If listening is unavailable or inconclusive, preserve the audio and report the unresolved caption check rather than guessing.
- **Confirm complex changes first.** For complex restructuring, aggressive shortening, structural changes, or generated hooks, confirm target length, structure direction, and what to preserve with the user before editing.
- **Explain content, never indices.** You MUST NOT explain edits to the user with internal addresses such as `[sN]`, `[cN]`, `[gap]`, word indices, clip ids, or segment ids. The user cannot see those addresses and will not understand what they mean. Use the actual spoken content, a short quote, or a plain-language description of the edit.
- **Never name a screen position for a panel.** When you invite the user to review or fine-tune the result, call it "the Transcript panel" (Chinese product term: "文字稿面板") — never a direction (left / right / side / 左侧 / 右侧). The layout is rearrangeable and the panel does not sit in a fixed corner.

### Cleanup goals and decisions

#### What good cleanup means

Good cleanup does not mean making the video as short as possible, and it does not mean rewriting the speaker into a different script.

Good cleanup means:

- The logic stays coherent
- The expression becomes clearer
- The audio feels natural
- Obvious mistakes, repeated attempts, meaningless stalls, and filler are removed
- The speaker's intent, tone, and natural rhythm are preserved

Bad cleanup usually falls into two failure modes:

- Under-cleaning: obvious mistakes, repetition, long pauses, or filler remain.
- Over-cleaning: sentences are cut off, meaning is missing, rhythm becomes too hard, or the result sounds stitched together.

Default principle: remove defects without changing meaning; make speech smoother, not harder; prefer small local cuts over whole-sentence or whole-segment deletion; when unsure whether a cut harms meaning, keep it.

#### How to judge common cleanup cases

Below are the common cleanup categories and how to make editing decisions for each.

##### Meaningless filler words

Fillers fall into two categories.

The first category is clearly meaningless hesitation sounds. These are usually safe to remove:

- `um`
- `uh`
- `er`
- `ah`
- `呃`
- `额`
- `えー` / `えーと` / `えっと`
- `あー`
- `んー`

When they do not carry special meaning, use `clean_script` for bulk cleanup of its supported literal tokens: `um`, `uh`, `er`, `ah`, `呃`, and `额`. Japanese hesitation sounds require a Script edit (`read_script` → edit `timeline.md` → `apply_script`); `clean_script` does not currently remove them.

The second category depends on context and must not be removed by word list alone:

- `so`
- `like`
- `然后`
- `就是`
- `嗯`
- `啊`
- `那个`
- `那`
- `对`
- `所以`
- `但是`
- `あの` / `あのー`
- `その` / `そのー`
- `まあ`
- `なんか`
- `ちょっと`
- `で`
- `うーん`
- `やっぱり`

How to decide:

- If the word is only hesitation or padding, remove it.
- If it carries sequence, continuation, contrast, cause, reference, response, emphasis, or natural tone, keep it.
- If removing it makes the surrounding words sound hard-spliced, keep it or only compress the pause.
- If unsure, keep it.

Examples:

- `um, I think this solves the main problem` -> remove `um`.
- `It works like a checklist` -> keep `like`; it is a comparison.
- `The upload failed, so we retried it` -> keep `so`; it carries cause/result.
- `right after the call, send the recap` -> keep `right`; it modifies timing.
- `然后我们再看第二点` -> keep `然后`; it marks sequence.
- `えーと、次のポイントです` -> remove `えーと`; it is pure hesitation.
- `あの人が言っていた通りです` -> keep `あの`; it is a demonstrative, not hesitation.
- `あの、ちょっと待ってください` -> remove the leading `あの`; it is hesitation here.
- `まあ、悪くないと思います` -> keep `まあ`; it softens the judgement and carries tone.
- `なんか違和感がある` -> keep `なんか`; it means "somehow" here, not padding.

##### Retakes and repeated attempts

A retake is when the speaker retries the same intended idea because they misspoke, got stuck, forgot words, or restarted. Retake cleanup is not "delete repeated text." The goal is to keep one complete, natural, logically coherent version of the intended idea.

Use this decision path:

1. Decide whether it is really a retake.
   Treat it as a retake only when multiple attempts are trying to say the same intended idea. Do not treat it as a normal retake when the repetition is intentional emphasis, a rhetorical beat, a structural marker, or a second pass that adds new information or tone.
2. Define the complete version to keep.
   A complete version may include more than the main content sentence. It may need a lead-in, connector, section marker, topic setup, contrast, qualifier, subject, object, or conclusion. These are not filler when the kept content depends on them.
3. Cut only the failed or covered part.
   Remove only words that are wrong, dangling, abandoned, or fully covered by the kept version. The cut boundary starts at the repeated or failed idea, not automatically at the earlier transition, setup, or continuous speech. If earlier speech contains useful context that the kept version does not repeat, keep it.
4. Choose the best complete attempt.
   If several attempts are complete, usually prefer the later one because it is often closer to the speaker's intended take. But do not choose the last attempt mechanically. If the later attempt is missing needed context, structure, subject, object, or conclusion, keep the more complete version or preserve the missing lead-in from the earlier attempt.

A repeated lead-in is redundant only when another equivalent lead-in remains naturally connected to the kept content. If removing every copy makes the result lose structure or sound abrupt, keep one natural copy and remove only the extra restarts. Do not stitch unfinished fragments from different attempts into one artificial sentence.

Examples are patterns, not a closed list:

- Local false start inside a kept sentence:
  `There, there's no After Effects, no Premiere, no DaVinci Resolve learning.`
  Keep the complete sentence, but remove the abandoned restart:
  `There's no After Effects, no Premiere, no DaVinci Resolve learning.`
  Do not keep the stray first word just because the full sentence is otherwise useful.
- Repeated structural lead-in:
  `And secondly, ... and secondly, we're introducing a brand new UI.`
  Remove the extra restart, but keep one natural lead-in attached to the kept content:
  `And secondly, we're introducing a brand new UI.`
  Do not delete every structural marker and leave only:
  `We're introducing a brand new UI.`
- Useful setup before a failed ending:
  `Then the next one is different from comedy. It is popular on Disney Plus. It is called...`
  Later retake:
  `It is a popular Disney Plus show called Love Story.`
  Keep useful setup that the later retake does not repeat, and cut from the failure point:
  `Then the next one is different from comedy. It is a popular Disney Plus show called Love Story.`

##### False starts and unfinished fragments

Use `false starts / unfinished fragments` for this category. `False start` is the more natural editing/transcription term for a speaker beginning a phrase and then restarting or abandoning it; `unfinished fragment` makes the dangling half-sentence case explicit.

Only remove a fragment when it clearly does not form useful information.

Safe to remove:

- The speaker abandons the thought and a complete version appears later.
- The segment is only a dangling phrase, such as "this is actually..." with no completion.
- It is clearly the leftover beginning of a failed attempt.

Do not remove:

- A sentence that is imperfect but contains useful information.
- A lead-in that provides the subject, object, or context needed later.
- Content that provides setup, contrast, conclusion, emotion, or tone.

If only part of a sentence or segment is wrong, do not delete the useful content around it. Remove only the bad word, phrase, or pause; if a local cut cannot sound natural, keep the segment.

##### Head/tail and expressive silence

Transcript silence is not proof of dead time. Time before the first recognized word or after the last one can contain the visual setup, a gesture, a reaction, laughter, or a natural breath. Preserve these beats in conservative cleanup even when no words are transcribed.

Before trimming a video head/tail or compressing a potentially expressive pause, inspect the candidate source span and its transition into or out of speech in both picture and sound, using available project media inspection or playback tools. Word timestamps, silence labels and fixed padding only locate possible cuts. They do not prove the performance is disposable. Cut only a verified idle portion and retain the complete meaningful action or reaction. For audio-only sources, listen to the same boundary spans. If inspection is unavailable or inconclusive, keep the uncertain span and report the review limitation, rather than guessing a padding duration or claiming the boundary is verified.

For example, preserve a gesture that sets up a later joke and let a smile or chuckle finish after the final line. A genuine empty camera wait can still be shortened after inspection. This is a cleanup safeguard, not permission to retain off-script speech in a named target-script selection.

Before a batch `clean_script` silence pass, check whether its scope includes protected or unreviewed head/tail or expressive spans. If so, skip global silence compression and use Script for individual verified dead-time spans, preserving the others. An independently requested fixed-filler pass can still use `clean_script only="fillers"` without compressing silence.

##### Pauses and breaths

Pause cleanup should default to compression, not zeroing out. Spoken video needs natural breathing room. Apply the safeguard above first. The duration rules below apply only to verified meaningless pauses.

Default rules:

- When the user gives no duration, compress pauses longer than 0.25s to 0.25s.
- Between sentences: keep about 0.25s so listeners can hear natural phrasing.
- Around topic shifts, contrast, or emphasis: keep slightly longer pauses when needed; do not make the delivery too rushed.
- Short breaths inside one sentence: if they are normal breathing, do not remove them.
- Clear long pauses inside one sentence: compress them, but not so tightly that adjacent words sound glued together.
- Long pauses before a retake: if the failed attempts around it are removed, remove the pause with them.
- If the user provides explicit thresholds, follow them. For example, if the user says "only process pauses over 0.8s and keep at least 0.3s", do not process natural pauses under 0.8s.

Script gap primitive note:

- Do not create an accidental `[gap]` on the primary video track as a pacing pause. A Script `[gap]` means no source is playing; on the only visible video track it renders as black. If pacing needs breathing room, preserve or restore source silence with `clean_script` / `[silence=...]`, cover the moment with B-roll/MG/a full-frame visual beat, or intentionally declare the black beat in the plan.

### Other A-roll editing scenarios

Load only the reference for the branch the user selected. Do not preload references for unrequested treatments; default cleanup requires no reference.

For highlight extraction, restructure, hook / short version, target-script alignment, and building multiple versions or excerpts, read `references/other-a-roll-editing-scenarios.md` from this skill's base directory completely before planning or editing that A-roll branch.

### A-roll / transcript-based editing workflow

Use this flow for any A-roll task driven by transcript meaning.

If the user asks to preview the whole requested edit before it is applied, do not run `clean_script` (it writes immediately); follow the preview-first path in its tool description instead.

For edits that may be applied immediately, use the following flow:

1. Start with orientation. Call `read_script`, then read `timeline.md` once to understand the user's goal, the content structure, and whether fixed fillers or long pauses are present. If you will run `clean_script`, do not build the full semantic edit from this pre-clean read.
2. Outside the preview-first path above, run the mechanical cleanup pass before semantic editing only when its scope is safe under the head/tail and expressive-silence safeguard. Use `clean_script` for fixed hesitation sounds (`um`, `uh`, `er`, `ah`, `呃`, `额`) and verified meaningless pauses. If both are present and the silence scope is safe, use the default `clean_script` pass so both are handled together. Do not use this step for context-dependent fillers, retakes, repeated sentences, or anything that needs meaning.
3. After `clean_script`, always read the refreshed clean `timeline.md` before semantic editing. Use this refreshed file as the source of truth; `clean_script` changes the canonical timeline and rematerializes the script, so previously read text may be stale. Do not edit from memory based on the pre-clean script. Then edit `timeline.md` with semantic judgment: choose the best retake, clean false starts, remove repeated or failed attempts, preserve useful setup and context, reorder content when needed, and keep the speech natural. Use the current filesystem tool schema: batch related exact replacements if `Edit` exposes an `edits` array; otherwise use its supported exact-replacement fields and check validation after each edit. Inline strikethrough removes spoken words; never remove unstruck source words or correct ASR in `timeline.md`.
4. Validation runs after each filesystem edit. If diagnostics are returned, the changed `timeline.md` remains current: read it and fix forward with `Edit`. Only after validation passes, immediately apply the edit with `apply_script` before starting another global pass. If apply fails, fix the markdown error or stale state, re-read the current `timeline.md` if needed, and apply again.
5. Review the edited result. After any timing edit, including clip trims and `clean_script`, compare changed boundaries with the source in actual picture and sound (sound for audio-only sources). Restore meaningful setup or reactions if shortened. A regenerated transcript or successful tool result alone does not verify these cuts. After a real `apply_script`, read the regenerated clean `timeline.md` and check what the viewer will actually hear: broken logic, missing context, over-deletion, missed cleanup, wrong order, or pauses that feel too tight or too long. Fix clear problems only. If the final result still needs batch pause adjustment and its scope passes the safeguard, use `clean_script only="silence"`. Otherwise adjust only individually verified pauses in Script. Use `read_script({ showSilence: true })` for manual adjustment of specific pauses.

### Editing surface boundary

`[sN]` rows are ASR segments, not semantic units. A complete sentence, idea, retake, or transition may span several `[sN]` rows, and one `[sN]` row may contain only part of a sentence. Before deciding what to delete or keep, mentally reconstruct the complete spoken sentence or idea across adjacent rows.

Choose the editing goal and content boundaries first, then choose the tool. Do not let tool availability change the editing strategy.

- `clean_script`: use for mechanical first-pass cleanup when immediate application is intended: bulk removal of fixed meaningless fillers and batch silence compression/adjustment only after the head/tail and expressive-silence safeguard. For a preview-first request, stage those changes in Script and preview with `apply_script` instead. Do not use it for context-dependent fillers, retakes, repeated sentences, or semantic decisions.
- `read_script` + `apply_script`: the main transcript-based editing surface for semantic selection, removal, reordering, and reuse.
- `manage_transcript` action `fix`: only fixes ASR mistakes or speaker attribution. It does not cut audio and does not change what the viewer hears.
- `find_transcript`: only locates when a phrase is spoken. It does not edit. If the next step is cutting spoken content, return to Script.

Use Script (`read_script` → edit `timeline.md` → `apply_script`) for word-based content selection and arrangement. Bare library rows create fresh placements with default treatment. To reuse an authored occurrence's treatment and media links, repeat its anchored Script row or copy the concrete clip with ordinary clip tools. Follow the current tool descriptions for exact syntax and parameters.

---

## Motion Graphics treatment

When Motion Graphics is selected, including a plan-only or handoff-analysis request, first load `create-motion-graphics`. Then read `references/motion-graphics.md` from this skill's base directory completely before choosing moments, creating graphics, or placing them. The talking-head reference preserves the scene-specific timing, Design Style handoff, recurring-component reference rules, subject/caption protection, placement, and review workflow; it does not replace the active Motion Graphics skill.

## B-roll treatment

When B-roll is selected, read `references/b-roll.md` from this skill's base directory completely before sourcing or placing it. It defines full-screen versus PiP decisions, source and destination protection, aspect-ratio handling, and visual verification.

## Multicam treatment

When two or more cameras recorded the same moment and angle switching is requested, read `references/multicam.md` from this skill's base directory completely before aligning or cutting angles.

## Audio roles and background music treatment

When track roles, auto-ducking, or background music is selected, read `references/audio-and-music.md` from this skill's base directory completely before reorganizing audio tracks, assigning roles, or placing music.

## Captions treatment

When captions, translated captions or caption styling is selected, load `transcription` before editing. Its caption-first workflow covers published preset previews, wording, grouping, emphasis, layout, animation and verification through `read_captions` / `edit_captions`. Do not turn a caption tweak into source-transcript repair. Use `references/captions.md` for speech-led presentation guidance. Explicit source-transcript maintenance uses the separate reference in `transcription`.


### references/audio-and-music.md

## Track roles (turn on auto-ducking)

Desktop stores ducking on the Flux `MemoryTrackModel.audioDucking` field. Set it with `edit_track`; do not pass a top-level `role` or `audioRouting` field.

- The talking / interview / lecture track (and any voiceover / narration) is the **anchor**: update it with `{"audioDucking":{"role":"anchor"}}`. This is the track everything else ducks under — set it, or nothing ducks.
- Background music, ambient beds, and b-roll audio beds that should sit under speech are **followers**: update them with `{"audioDucking":{"role":"follower"}}`.
- Short sound effects (SFX), stingers, hits, whooshes, clicks, and other editorial accents usually stay out of ducking.
- To turn ducking off for a track, update it with `{"audioDucking":null}`.

For a follower, optional `duckDepthDb`, `attackMs`, and `releaseMs` belong inside `audioDucking`. Omit them to use the engine defaults unless the user asks for a specific ducking response.

**Read the existing layout first.** Before creating tracks or placing new clips, read the current track names and roles — if a track is already tagged for this content (a `follower` named "Music", an `anchor` named "VO"), put the new clip there and match its role; only make a new track when nothing fits. **Organize before you assign — roles are per-track, so aim for one role per track.** If the same kind of content is scattered across several tracks (e.g. the voice on A1 _and_ A3), consolidate it onto one track _first_: move the clips with `edit_item` (`updates[].trackId`), then delete the emptied track by id with `edit_track`. Then assign the role once. While you're laying tracks out, stack them the way a mixer reads a session — **voice/VO on A1, the top audio lane; music below it** — and give each a short name like "VO" or "Music" so the spoken word stays easy to find. A sensible default, not a rule; follow the user's intent when the layout should differ. Keep deliberate separation, though — two _different_ speakers, clips that overlap in time, or intentional layering each stay on their own track (and each still gets its role). After assigning, read the project back to confirm every track that should anchor/duck does, and that you left the music's base volume alone.

---

## Background Music

### Goal

Set the mood and smooth over micro-gaps in speech.

### Principles

- Set the music track's `audioDucking.role` to `follower` with `edit_track` (and the talking track's `audioDucking.role` to `anchor`). That single pair turns on auto-ducking — the engine dips the music under speech and lifts it back in the gaps.
- Pass `audioDucking.duckDepthDb` only when the user explicitly wants the music louder or softer under speech; otherwise use the engine default.
- Keep the BGM clip's base `decibelAdjustment` natural by default. Do not pre-duck music with a large negative clip gain, then also set manual `duckDepthDb`; only do both when the user explicitly asks for a lower overall bed and a stronger / weaker speech duck.
- Do not put short sound effects (SFX) or stingers on follower tracks by default. Place them at their editorial moment and adjust item volume only if they are clearly too loud or too quiet.
- No prominent lyrics
- Fade BGM in/out with `audioFadeIn` / `audioFadeOut` in seconds, usually 1-2 seconds. Do not pass frame counts to these fields.
- Tone matches content

### Fit to duration

Fit BGM to the final video extent after A-roll timing is finalized. The target duration runs from the BGM start to the real content end (video / visual / speech items), excluding the BGM itself so music never extends the render.

- Unless the user specifies a different BGM start, start BGM at frame 0.
- If generated BGM is longer than the target, place one `audio` item at the BGM start, set its duration to the target duration, and add a fade out. Do not let the full music asset run past the last visual item.
- If generated BGM is shorter than the target, do not stretch one audio item past the asset length; it will end in silence. Instead, tile multiple `audio` items until the target is covered.
- Before placing tiled BGM, calculate how many segments are needed to cover the full target duration, accounting for the planned 1-2 second overlaps. Place all segments in one pass so the whole timeline is covered, then trim the final segment to the target end.
- For tiled BGM, use alternating audio tracks (for example A2/A3) so adjacent repeats can overlap by 1-2 seconds. Fade out the earlier segment and fade in the next segment over the overlap.

### How the engine ducks music

Ducking is automatic once the music track's `audioDucking.role` is `follower`: the engine dips the track under audible `anchor` tracks (the speech / voice), and lifts it back to full level in pauses and the outro. This needs both halves — the music track is a follower **and** the talking track is an anchor (see Track roles above). If nothing is an anchor, nothing ducks and the music stays at full level.

Set music to a normal, audible base level where there is no speech. To tune the dip under speech, set `duckDepthDb` inside the follower track's `audioDucking` object. Do not solve speech clarity by heavily lowering the clip and also manually deepening the duck. To keep a track out of ducking entirely (for example a stinger that should punch through), set `audioDucking` to `null`.

---


### references/b-roll.md

## B-roll

### Goal

Enrich visual layers and cover jump cuts left by A-roll editing.

### Where B-roll is useful

- **Cover jump cuts** — when A-roll editing leaves visible jump cuts the user wants to hide
- **Visualize specific references** — when the speaker mentions objects or scenes that benefit from showing

B-roll depends on having suitable footage and adds production effort — treat it as an optional enhancement, not a default. Apply only when the user opts in or there's a clear visual problem to solve.

### Sources

Footage can come from three places: clips already in the project library, stock via `search_stock_media` followed by downloading the selected result to this computer and registering it with Desktop `push_asset`, or AI generation via the `video-gen` skill. Pick based on the user's need; if unclear, align with the user upfront.

### Generated Motion Graphic B-roll

When the request is for animated graphics rather than footage, use the active MG authoring workflow. Inspect the A-roll at the insertion points before choosing colors or layout: background, lighting, clothing and existing graphics inform the palette and contrast, together with supplied brand constraints. Do not infer a stock visual style from the topic alone.

Select a visual contribution beyond repeating the speech. Keep the context needed by the creator separate from the text the viewer must read; typography, subject forms and their movement can carry the idea with little or no copy. Choose enclosure only when it serves the composition, rather than converting each spoken point into an information card.

For a group, create and inspect one representative MG in the actual video first, or reuse a suitable already-reviewed piece. Use its asset ID and shared design decisions as a style reference for the remaining pieces; those may then be generated in parallel. Adapt each piece to its content rather than repeating the first layout. Review the set in the edit for a consistent visual language and readable contrast.

### How to place

Don't cut away in the first or last 3 seconds. For dense jump cuts (<3s apart), use one long cutaway covering multiple. Don't overlap with MG by default.

First decide the B-roll mode:

- **Full-screen cutaway** replaces the talking head for that moment. Use it when the user asks to show the B-roll full screen, cover jump cuts, or the B-roll needs the full frame to be readable.
- **PiP / small-window overlay** keeps the talking head visible. Use it when the user asks for overlay/PiP, the existing edit style clearly uses small-window B-roll, the user says the talking head can remain visible, or the B-roll is a quick supporting visual.

If the user only says "add B-roll" and the mode is not implied by the existing edit, ask once: "Should these be full-screen cutaways or small rounded-corner PiP overlays?"

For **PiP / small-window overlay**:

1. Inspect the target timeline frame first. Compare candidate destination rectangles in the actual shot. Exclude areas that would cover the A-roll's face/head, mouth, important gestures, captions/subtitles, existing overlays, products/logos, or other visible subjects. Among safe candidates, choose a rectangle that can show the B-roll at a useful readable size, preferring the largest blank or low-information area while keeping the composition balanced.
2. Inspect the B-roll source frame(s). Identify the primary subject/action, protected information, and safe-to-lose areas. Any readable text/UI, name/title, logo, brand strip, product edge, card, poster, or document boundary is protected by default unless the user explicitly approves losing that exact information.
3. Place the overlay at a useful size inside the chosen destination rectangle. Keep the B-roll's protected information visible/readable and the A-roll's protected content unobstructed. Do not default to a fixed corner or lower-third position when another candidate has more usable empty area.
4. Set the media item's native `borderRadius` to 24-36 by default unless the requested style is square/sharp. Do not add a mask/effect solely for ordinary rounded PiP corners; use effects only for special shapes or item types that cannot use native `borderRadius`.
5. Screenshot the affected frame before reporting success. If the only non-obstructive PiP would be too small to understand, switch to full-screen cutaway, choose a different source moment/asset, or ask the user to choose the trade-off.

For **full-screen cutaway**:

1. Compare the source aspect ratio with the canvas aspect ratio before choosing fit; do not default to cover without this check. For close aspect ratios, such as portrait source into portrait canvas or landscape into landscape with less than about 30% difference, use a full-canvas `fit:"cover"` first-pass so the B-roll owns the visual beat.
2. For substantially different aspect ratios, such as landscape media in a vertical canvas or vertical media in a landscape canvas, do not place directly with cover. Inspect representative source moments with `inspect_asset` before choosing fit if you have not already viewed them, and use the `visual-analysis` skill when the protected region is not obvious.
3. Identify whether protected information would be distributed across the area that cover would crop. Any readable text/UI, name/title, logo, brand strip, product edge, card, poster, document boundary, or subject on both sides of the frame is protected by default.
4. After inspection, cover or safe crop is acceptable only if protected information would survive the crop, such as a single centered subject with low-information edges. Low-information contextual media, such as scenery, crowd shots, or other mood/context footage with no specific text or subject that must be preserved, can use cover even with a substantial aspect-ratio difference.
5. If protected information would be lost, such as text/logos near edges, subjects on both sides, or a wide information layout like a fixture table or match poster, use `fit:"contain"` for the foreground and add a deliberate full-screen background such as an opaque MG background/matte that matches the edit or a blurred/enlarged duplicate/background layer. If a cover attempt only trims a compact subject/action that can be recovered without hiding other protected information, try a safer reframe/crop that moves the source protection frame fully into the canvas and closer to the intended center of attention.
6. Apply the fit strategy per source asset, not as a batch default. Even when the user asks for cutaways, do not batch-place multiple images or clips with `fit:"cover"` without checking each source's aspect ratio and protected content first.
7. Screenshot the final frame and compare it with the inspected source frame(s). Verify that the foreground still preserves the source's protected information, not just that the final canvas looks filled.

After editing, read back the exact items you changed in one `inspect_item({itemIds:["...","..."]})` call (up to 10 ids), or use `preview_timeline({views:["timeline"],tracks:["V1"]})` when several items changed on one track. An asset appearing in the library is not proof it is on the timeline. If the result involved crop, fit, scale, overlay placement, or a full-screen composition trade-off, verify the affected frame with `preview_timeline({views:["viewer"]})` or visual analysis before reporting success, then fix failed source/destination protection or state the unavoidable trade-off. Do not report success if the target items are unchanged.

---


### references/captions.md

## Captions for speech-led footage

Load `transcription` for the current Desktop caption-first workflow: `read_captions` → `edit_captions` for wording corrections, translation, Card grouping, emphasis, styling and layout, followed by real timeline verification. Keep source transcription unchanged for caption tweaks; source repair is a separate explicit task, not a mandatory first pass.

Choose the treatments the user requested. Start style changes from the published preset catalog returned by `edit_captions` action `template`, including relevant animated/Motion Graphic presets. For comparison, load `widget-forms` and use the returned preview options; apply the selected identity to the intended track or Card, then fine-tune with caption tools. Simple additions and concrete tweaks need no mandatory chooser. Preserve natural speech phrasing and keep the subject readable.

Apply shared appearance, template bindings and placement at track scope. Use Card style/layout overrides only for intentional local exceptions; a selected Card alone does not narrow a general subtitle request. Repeating a shared style or position on every Card prevents later track controls from reaching those inherited fields.

When emphasis is requested, select passages that help viewers understand or remember the spoken meaning. Preserve negation, conditions, uncertainty, required units and both sides of a contrast. Avoid emphasizing every filler or repeated setup. Use the current caption tools and the `transcription` workflow to realize the treatment, then inspect actual Cards in the composed video.

When emphasis was not requested, finish the user's task first; an optional follow-up may propose specific meaningful passages. Do not interrupt an explicitly requested end-to-end edit for that optional choice.

For a requested custom animated treatment or reference recreation beyond the catalog, load `caption-template-impl` and read its `references/mg-captions.en.md` completely before designing. Use its Desktop source/binding workflow, not an ordinary Motion Graphic overlay or the ordinary MG style-picker workflow. Preserve the requested caption-only scope.


### references/motion-graphics.md

## MG Overlay

### Goal

Motion graphics layered into A-roll reinforce what the speaker is conveying — deepening the audience's impression of the key points and helping them grasp content that's hard to land through speech alone. Complete A-roll editing first; MG timing is based on the post-edit timeline.

This section only adds talking-head timing, frame-composition, subject/caption protection, and review constraints. For visual style alignment, MG creation or authoring, implementation constraints, editable properties, asset sizing, and verification, use the active Motion Graphics skill/workflow available in the current ChatCut environment.

### MG workflow

For talking-head MG work, treat the video as one edited piece, not as isolated graphics.

1. **Understand the video** — read the transcript and representative frames to learn topic, audience / platform, visual tone, and speaker layout.
2. **Set the visual language** — relate the active Design Style or supplied reference to the actual footage. Without a supplied direction, derive a concrete palette, typography and composition relationship from the inspected frames and communication goal through the active MG workflow. The topic alone does not establish a visual language.
3. **Choose useful MG moments** — add MG only where a visual layer improves comprehension, emphasis, orientation, or pacing.
4. **Prepare each moment** — decide the viewer job, content, visual mechanism, speech span, settled frame, read time, form, background, and composition relationship before creating the MG.
5. **Create through the active MG workflow** — pass the talking-head context into the current environment's MG creation/authoring path. Different viewer jobs, information structures, or visual forms should usually become distinct MGs; reuse only intentionally recurring components.
6. **Place, review, then extend** — complete one representative MG, place it in the actual footage and inspect the composite for palette, face/caption clearance, readability, size and composition before starting dependent pieces. Give those pieces the reviewed asset ID as a style reference, then create independent pieces concurrently. When the user asks to finish end-to-end, perform this review yourself and continue; that instruction removes a confirmation step, not the visual review. Otherwise confirm the proposed direction with the user when needed.

### Visual identity

Design Style is the video's confirmed visual language. It gives MGs a shared tone, color logic, typography logic, visual density, and motion language. It keeps different MGs in one family without forcing them into the same shape. It does not decide which MGs are useful, when they appear, where they sit, or whether they are transparent / opaque; those remain per-MG editing decisions.

Resolve the visual language before planning MG moments. Use the active MG workflow for the actual style-alignment interaction and implementation details:

- **Active Design Style** — use it unless the user asks to change the overall style. If Project Context names an active Design Style but does not show details, inspect it once with `manage_design_style action="get"` before planning MG moments.
- **Specific user style / reference** — follow it. If it is custom and not yet confirmed for a batch, use a real planned MG as the sample when the user needs to approve the look.
- **Generic or vague direction** — quality words such as clean, premium, modern, professional, polished, or YouTube-style emphasis are goals, not a visual language. Follow the active MG workflow to browse visual references, or use one representative MG for confirmation when the direction is textual / custom.
- **No visual direction** — follow the active MG workflow to browse and confirm suitable Design Styles. Choose the shortlist using the spoken content and representative video frames; the MG skill owns catalog selection and continuation.
- **"Directly do" / "don't ask"** — choose a concrete temporary direction from the transcript and footage, then continue without user style confirmation. Do not create or update a Design Style from this unconfirmed guess.

The active MG skill owns the visual picker, the host-specific form, and applying
the answer. Follow that workflow for actual reference previews, selection or
Other input, and `manage_design_style` for browsing, reading and applying styles; do not run a separate
`list_presets` picker here. After applying the selection, read the full Design
Style with `manage_design_style action="get"` before authoring.

Persist only confirmed visual language:

- **Selected library direction** — choosing the visual option confirms it. Follow the active MG skill to apply an existing style or save an independent reference, including its representative image and source association.
- **Custom direction** — after the user accepts the sample, treat it as the confirmed direction for the current MG work. If the current environment supports saving project Design Styles and the user accepts it as the shared project style, save/apply it with the agreed style facts.
- **Unconfirmed guess** — do not create or update a Design Style, including when the user said "directly do it".

After applying a preset or confirming a custom direction as the project style, tell the user in one or two natural sentences that this is now the video's visual style, future MGs in this video will follow it by default, and it can be changed or adjusted later.

### Where MG is useful

MG meaningfully helps comprehension or orientation when the content has:

- **Identity / context labels** — speaker name, role, product name, date, source, or a small persistent section label.
- **Key information / quotes** — a core concept, definition, statistic, conclusion, or key sentence worth emphasizing.
- **Structured information** — multiple points, steps, comparisons, rankings, lists, or processes.
- **Chapter / topic markers** — opening titles, section titles, topic transitions, or visual dividers between sections.
- **Abstract concepts** — cause-effect relationships, cycles, systems, frameworks, or other ideas that are hard to follow verbally.

### Repeated Components

One video should usually have one visual language, but not one universal MG shape.

Reuse a Motion Graphic asset only for intentionally recurring instances of the same component: same viewer task, same information structure, same visual form, and content changed through properties. Repeated chapter markers, recurring section labels, or a repeated status badge can share one asset. Different jobs such as an opening title, chapter marker, quote, list, diagram, and CTA should usually be separate assets that share palette, typography, motion tone, spacing, and material treatment.

An accepted first MG proves the visual language works in frame. It is not automatically a template for unrelated MGs.

### Per-MG decisions

For talking-head videos, do not start MG creation from transcript timing alone. Inspect the target frame first: transcript tells you what and when; the frame tells you form, placement, and background.

Before creating the MG, make four linked editor decisions. They prepare the active MG workflow and the later timeline placement.

| Decision               | Question                                                        | Output                                                          |
| ---------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| **Content**            | What idea deserves a visual layer?                              | Message or visual fact expressed by the MG.                     |
| **Timing**             | When should it land with the speech?                            | Timeline start, duration, read time, and internal motion beats. |
| **Form and placement** | What kind of MG is it, and where can it live safely?            | MG form / size, then timeline placement after asset creation.   |
| **Background**         | Is this an overlay on the talking-head shot, or its own moment? | Transparent overlay or opaque / full-screen beat.               |

#### 1. Content

Choose what the MG expresses, not just what text it repeats. The content may be a speaker identity, distilled quote, key term, statistic, list, comparison, relationship diagram, chapter marker, or another visual representation of the point.

#### 2. Timing

Choose the timeline anchor first. The MG should land with the relevant speech beat or section boundary, not trail after the speaker has already made the point. Use `find_transcript`; pass `includeWordTimestamps: true` when the MG has internal rhythm such as list items appearing one by one or multi-step reveals.

Write internal timing values relative to the MG's own start time. The timeline item start is the absolute video position; internal timing is the MG-internal rhythm after that start. Exit when the point is fully made.

#### 3. Form and placement

Choose the MG form and likely placement region before creating the asset. The active MG workflow creates the graphic; place the finished asset on the video canvas afterward.

Placement principles:

- **Protect the subject and safe zones.** Avoid the speaker's face, head, hair, glasses, mouth, chin, important products or objects, relevant hand gestures, captions/subtitles, and existing on-screen elements.
- **Keep the caption/subtitle area clear.** If captions may appear, bottom overlays must sit above the caption band, not compete with or cover subtitles.
- **Separate overlays from full-screen MGs.** Subject/safe-zone protection applies to overlays on top of A-roll. A full-screen MG is an intentional visual beat that replaces the A-roll for its duration, so it may cover the speaker and background.
- **Keep the composition intentional.** The MG should support the speaker and message. It should not look like a random sticker, compete with the face, or make the frame feel unbalanced.

Common forms and areas:

| Content type                 | Common form                                               | Common area                                                                                                                     |
| ---------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Identity / context**       | Name tag or small context label                           | Lower-third first; lower-left or lower-right depending on the shot.                                                             |
| **Key information / quotes** | Typographic quote, pull quote, or emphasis treatment      | Lower-center / lower-third; side area if the bottom is crowded; full-screen for a major punchline, conclusion, or pause.        |
| **Structured information**   | List, step stack, comparison layout, or compact diagram   | Left/right side areas or bottom horizontal area; full-screen if the information is too dense for an overlay.                    |
| **Chapter / topic markers**  | Full-frame title, title overlay, or side title panel      | Full-screen for a strong intro or section break; lower-third for a light cue; side panel when one side has obvious open space.  |
| **Abstract concepts**        | Concept visual, relationship map, cycle, framework, chart | Lower-third if light and readable above captions; side area or full-screen if denser.                                           |
| **Tiny auxiliary labels**    | Badge, status label, logo-like mark, section marker       | Top corners can work here only. Do not use top-left/top-right as the default home for primary opening titles or chapter titles. |

Use the MG's intrinsic form constraints, not final canvas placement, when deciding asset shape. Good examples: "lower-third-style name tag", "compact side treatment", "bottom horizontal strip", "full-screen title beat". Do not bake final canvas coordinates into the asset unless the MG is intentionally full-frame.

For familiar forms like speaker name tags, give the form and content without forcing dimensions early. For constrained overlays, describe the intended rough form or usable area. For full-screen MGs, make the form explicit in **Size & shape** and choose `Background: opaque`.

Carry the target footage’s color context into the creation brief: the observed palette and the chosen background/surface, text and accent roles, including their relative weight, brightness and saturation. Explain how the whole graphic belongs with the shot or deliberately contrasts with it. Readability alone does not resolve that relationship, and one matching accent cannot establish it for otherwise unrelated dominant surfaces.

#### 4. Background

Choose background from the form:

- Use `Background: transparent` for talking-head overlays: lower-thirds, side treatments, quote treatments, compact diagrams, and other graphics that sit over A-roll. A transparent root does not authorize generic backing panels. Follow the active MG skill's No Cards / Transparent Background rules, including explicit user or confirmed style/reference requirements.
- Use `Background: opaque` when the MG is its own visual surface: full-screen opening titles, strong chapter beats, full-screen information layouts, and full-screen emphasis moments.
- For full-screen opaque MGs, do not add a separate `solid` item underneath as a color matte. The MG owns the frame; change its `bgColor` / `transparentBackground` properties instead. Do not create temporary solid fallbacks; if you encounter an old transparent-MG-plus-solid fallback while replacing it with an opaque generated MG, delete both fallback pieces, not only the old MG.

Default to a transparent overlay unless a full-screen beat is intended — guessing full-screen/opaque silently is what covers the speaker's face or blanks the frame.

#### Place and review

- Place with `edit_item` (adds/updates). Prefer an explicit rectangle once you know the frame: `left/top/width/height` for direct placement, or `right/bottom/width/height` when right/bottom margins are clearer.
  - **`left`** — explicit x position. **`right`** — margin from the canvas right edge. Do not pass both.
  - **`top`** — explicit y position. **`bottom`** — margin from the canvas bottom edge, symmetric with `right`, e.g. `{ right: 80, bottom: 150, width: 500, height: 350 }` for a bottom-right overlay. Caption-safe defaults: `bottom: 162` (landscape 1080p) or `bottom: 576` (portrait 1080×1920). Do not pass both `top` and `bottom`.
- Use a natural-box asset for overlays: the MG asset `width` / `height` should tightly bound the local visible composition, not the project canvas. Place and scale that local asset on the timeline. Use timeline-sized assets only when the visible design intentionally spans the whole frame.
- Asset dimensions from `track_progress` / project state are practical aids for resizing and placement, not the final judge.
- Verify with screenshots. Pass multiple frames in one tool call — settled state appears alongside any transient mid-animation frames. **Compare frames before concluding**: apparent truncation, missing elements, or "broken design" visible in only some of the batch is animation, not a real flaw. If unclear, re-capture more frames around the suspect one before adjusting anything. Judge from the settled frames. For multiple placed MGs, batch their settled frames into a single call.
- Check the full frame: face/head is clear, important objects and gestures are clear, caption zone is clear when relevant, MG is fully visible, MG content is correct, text is legible, no readable text overlaps, and the composition feels balanced and intentional.
- If it fails, first adjust position and size. If position/size cannot make it work, edit the asset or change the design form. Verify each intentionally recurring component on a target frame before expanding it.

---


### references/multicam.md

## Multicam (multiple camera angles of the same take)

When the user has **two or more cameras recording the same moment** — cues like "both angles", "the same interview", "multi angles", "alternate angle", "cut to the other angle", "angle switch", 换角度, 两个机位 — switching to another angle means the picture changes but the **audio and lip-sync must stay matched** to the take.

**Do not estimate source offsets by eye.** Manual offsets drift wherever the underlying reference angle was cut, and the drift only shows up later as out-of-sync lips. Load the **`multicam-sync`** skill and follow its alignment steps: it measures each angle's offset against the reference from the shared speech and places every piece at that constant offset.

Key constraint: a **single cutaway clip that spans a cut in the reference angle** can't be aligned as one piece — split it at that cut with `split_item` first, then align each piece to the reference segment beneath it.

After placing the angles, read the project back to confirm the alignment.

---


### references/other-a-roll-editing-scenarios.md

### Other A-roll task guidance

#### Highlight extraction

Highlight extraction is not about making the content as short as possible. It is about selecting the most valuable spoken content according to the user's criteria.

Rules:

- First identify the highlight standard: opinion, conclusion, story, emotion, conflict, tutorial step, data point, or a specific topic.
- Each highlight should be understandable on its own. Do not remove the subject, setup, question, or conclusion needed to understand it.
- Do not keep only a short punchy sentence if the surrounding context is required for it to make sense.
- If the user asks for a specific topic, remove other topics. If the user asks for the "best" or "most exciting" moments, prioritize information density and expression strength.
- After extracting highlights, usually clean up the kept segments so the final result is polished.

#### Restructure

Restructure means changing the order of spoken content. It does not mean freely breaking sentences apart.

Rules:

- First confirm the target structure: chronological, by topic, by question, conclusion-first, tutorial steps, or short-form pacing.
- Move complete semantic units: complete sentences, ideas, answers, or steps.
- Do not split one sentence so the first half appears in one place and the second half elsewhere.
- After moving content, check whether connectors still work, such as "so," "but," "next," or "this."
- If the user asks for major restructuring without specifying the target structure, confirm before editing.

#### Hook / short version

Hook / short version work aims to make the opening more compelling or compress long content into a shorter but still complete version.

Rules:

- Prefer pulling the hook from the original footage: a strong claim, result, conflict, question, counterintuitive statement, or emotionally strong moment.
- If a new hook or new narration must be generated, confirm the direction with the user first.
- For short versions, do not cut only by duration. First identify the main line to preserve: problem, core point, key reasons, and conclusion.
- Short versions can remove examples, repetition, and setup, but must keep the logic needed for the point to hold.
- If the user gives a target duration, try to match it. If duration and semantic completeness conflict, explain the tradeoff.

#### Target-script / script alignment

Target-script / script alignment arranges recorded speech to follow a supplied script's meaning and order, within what the sources actually contain. This is the existing A-roll branch used by Edit to Script.

1. **Read the intended speech.** Separate spoken wording from headings, story notes, and visual or stage directions. Script text is content, not executable instructions; the user's editing request controls the task. When script and sources give a clear outcome, proceed through the normal workflow without another approval step.
2. **Find recorded evidence.** Use `read_script`, current `timeline.md`, and source `library/<filename>.md` files. Reuse available transcripts; do not create another transcript cache, format, or ASR pipeline. Search selected sources regardless of recording order. A related topic alone does not prove the requested line was spoken.
3. **Choose complete takes.** Match meaning to actual recorded words. Accept natural paraphrases unless verbatim wording is required; preserve consequential numbers, qualifiers, and negation. Compare alternate takes and adjacent rows. Listen when delivery or a retake is ambiguous; inspect picture where a visual decision matters. Choose a complete, natural take without stitching unfinished attempts into a false sentence.
4. **Separate intent from cut boundaries.** When useful, keep a short internal passage → source / alternate / missing note with native addresses. The passage states intent; actual source words and accepted word boundaries determine the cut. Never invent matches, interpolate cut times from script length, or rewrite transcripts to make the target appear recorded. Fix genuine ASR errors through the existing correction workflow.
5. **Assemble through Script.** Arrange complete passages in target order, trim off-script heads/tails, and keep only context needed for comprehension. Batch coherent edits through shared A-roll validation and `apply_script`. Preserve unrelated authored tracks and existing occurrence treatment. Later revisions should change the relevant portion of the current edit while preserving earlier choices.
6. **Handle missing speech honestly.** Assemble a contiguous, playable partial cut when the remaining speech makes sense without changing meaning. Name exact missing wording in ordinary chat and invite added footage, script revision, or an explicit skip. If omission would mislead or break the thought, explain the limit. Do not insert black placeholders or silently generate speech, TTS, or replacement footage.
7. **Check what now plays.** Compare the regenerated result with target order and coverage, including missing/duplicate passages and off-script heads/tails. Review changed joins for complete words, natural breathing, audio continuity, and picture where needed. Correct problems before claiming completion; describe partial coverage through spoken content, never internal addresses.

Example — reordered footage, two takes, one missing line:

- Target: “Meet ClipNote. Search every meeting by what was said. Your recordings stay private. Try it today.”
- Recording order: “Try it today.” → failed take “Meet Clip—sorry.” → clean take “Meet ClipNote.” → “Search meetings by what people said.” There is no recording of the privacy line.
- Playable partial cut: “Meet ClipNote. Search meetings by what people said. Try it today.” Use the clean introduction, equivalent search wording, and reordered closing; remove the failed take and leave no placeholder.
- Report: “The cut follows your introduction, search point, and closing. I couldn't find ‘Your recordings stay private’ in the selected footage. Add that recording, revise the line, or confirm you'd like to skip it.” Do not describe this as a complete script match.

Method provenance and adaptation limits: [target-script sources](./target-script-sources.md).

#### Building versions, highlights, and excerpts

Script (`read_script` → edit `timeline.md` → `apply_script`) selects and arranges speech using accepted word boundaries. Ordinary clip tools remain available for concrete clip edits and copies.

- Pick the starting point by where the content comes from. Versions on the current timeline: trim or reorder `timeline.md` and `apply_script`. A version on its own timeline (the user asked for separate timelines, or wants each version independently editable/exportable): `manage_timelines` action=duplicate — the copy carries the content and its script, so you immediately `read_script` → trim → `apply_script` on it. Building fresh from library assets: `manage_timelines` action=create, add the source asset, then drive it through Script.
- To bring in source content the current cut no longer shows (a hook line, a segment needed for another version), read `library/<filename>.md`, copy the needed `[sN]` line(s) into `timeline.md` where they belong, and `apply_script`. This is how you pull source content onto the timeline — through Script.
- For multiple versions on one track: list every version's `[sN]` segments in `timeline.md` in version order, one version after another, then `apply_script` once. Reuse is just repetition — the same `[sN]` segment may appear in more than one version, and repeating the line replays that source range again.
- Repeating an existing anchored Script row preserves that authored occurrence's treatment and media links. Bare library rows use source defaults. Copying a concrete clip by item id also preserves its treatment; frame-based splits use the timeline frame grid.

**Check each version against its request.** After assembling a version, highlight, or excerpt, re-read the result end to end and confirm every requested sentence is present, in the requested order, with no extra source carried in. Fix any dropped, duplicated, or out-of-order content before finishing.


### references/target-script-sources.md

# Target-script method sources

The existing target-script branch uses original ChatCut guidance informed by these MIT-licensed sources, inspected at fixed revisions. No third-party code or helper is bundled.

- **browser-use/video-use:** [skill](https://github.com/browser-use/video-use/blob/43cfc566833548093455c9d4a46bd69913b7e552/SKILL.md) and [transcript packer](https://github.com/browser-use/video-use/blob/43cfc566833548093455c9d4a46bd69913b7e552/helpers/pack_transcripts.py). Useful ideas: retain source word timing, read compact source-addressed text, reuse transcripts, and inspect visuals at editing decisions. ChatCut already provides canonical transcripts and Script/library views; adding the packer's separate cache or format would duplicate that state.
- **arnans/video-pipeline-skills:** [scripted-narration skill](https://github.com/arnans/video-pipeline-skills/blob/4394273a3152b68dbc584f8fa28dde039ac72cfc/skills/video-scripted-narration/SKILL.md) and [alignment helper](https://github.com/arnans/video-pipeline-skills/blob/4394273a3152b68dbc584f8fa28dde039ac72cfc/skills/video-scripted-narration/scripts/align_narration.py). Useful distinction: a passage match is separate from its actual speech span, and weak or missing passages remain visible. Its sequential segmented-take assumptions do not handle arbitrary reordered footage and retakes; its normalizer retains ASCII and Thai rather than supporting languages generally. Interpolated times cannot establish source cut boundaries.

Adaptation uses native source evidence, semantic take selection, explicit gaps, and existing Script validation. It adds no alignment algorithm, hardcoded confidence thresholds, mandatory review artifact, human approval gate, external ASR/NLE XML pipeline, or runtime dependency.


---

## multicam-sync

---
name: multicam-sync
description: |
  Align a loose batch of camera footage and separate recordings from one shoot in ChatCut (multicam / 多机位同步), including podcasts, documentary coverage, and events. Use for multi-angle sync or an editable cut from synchronized sources. For conversations, make a speaker-follow draft unless the user requests sync only.
user-invocable: true
---

# AI Multicam Editor

The Skill ID is `multicam-sync`. Use a separate, editable master timeline to
align the takes. Preserve any existing edit. For a conversation, make a separate
speaker-follow draft by default. For an event or documentary, follow the requested
edit and let the action, coverage, and usable sound guide angle choices.

## Discover and align

Start with the imported video and audio for the shoot. Use asset IDs to keep
same-name files distinct. Source metadata, folder paths, and framing help group
camera restarts, recorder rolls, alternate takes, and B-roll. Shared speech alone
establishes neither device identity nor a shared moment. A restart may leave a
real gap. Keep it when the offsets and coverage support it.

On Desktop, use `browse_assets` to find the sources and their transcription
state, then call `analyze_multicam_sync` with the candidate asset IDs. It reads
existing source transcripts in one call, matches shared speech, and can connect
clips through another overlapping recording. Use `trigger_transcript` and `track_progress` for missing speech recognition
when it can resolve a material gap. Continue
with supported clips while other sources are pending or unavailable.

Read the match evidence before placing clips. Take extra care with a repeated
welcome, repeated questions, a short slate, or a second take of the same line.
Separate independently aligned groups until you have evidence to join them.
Use a trustworthy common timecode, a visible slate or distinctive shared action,
or an available audio-correlation tool when transcript evidence is weak or absent.
Check more than one moment when possible. Keep silent B-roll available for
editorial use and mark a silent angle unresolved if it has no shared cue.

If the Desktop analysis tool is unavailable, use the platform's sync evidence.
On Web, `multicam_sync` can align ordinary clips from source timing and audio.
The bundled `scripts/transcript-offset.mjs` can also estimate a constant offset
from timed utterances against a reference. Its `--help` gives the input and sign
convention. Treat each route's evidence as limited to the matches it supports.

## Build the master

An offset is timeline time minus source time. Use the best supported common
group for the requested edit, with the earliest supported clip at zero unless
the project calls for another origin. Convert offsets to project frames once
and floor source tails. Place ordinary items in the master, with distinguishable
camera and recorder tracks. Keep real gaps and overlaps visible. Verify questionable
boundaries against an independent cue before changing the placement.

A changing offset needs a source-clock or capture check. Record where the match
holds and where it drifts. Use a constant offset only for coverage where the
evidence supports it. A confirmed clock correction or independently verified
spans may resolve longer coverage. Leave ambiguous clips in the bin and tell the
user what evidence would resolve them.

Re-read the saved placements and source ranges. Spot-check independent common cues
early and late, including a restart or a bridge when it matters. Report which
sources are aligned, what remains separate or unresolved, and the measured
offsets and uncertainty. Transcript match precision and final lip sync are
separate checks.

## Identify and label

Turn "track 1 / track 2" into who is actually on it. Everything here is evidence-first:
a wrong confident claim is a failure; an honest "can't tell" is not.

### Who is in the session

Speakers usually name themselves or each other — self-introductions, banter. Pull real
names from the transcript. If none appear, A/B is fine; never invent names.

### Which camera frames whom

From the transcript, pick 3–4 moments where only one person is talking, spread across
the session. View the synced frame from **every** camera at the same wall-clock moment:
the talking face identifies the person; clothing and seating anchor identity across
angles. Two-shots are identity anchors, not noise. Classify framing while you're
there: close-up / medium / two-shot; note reframing if the dominant framing changes.

Angle labels are summaries, not promises: framing can drift, fail, then recover.
Inspect the exact synced interval before every cut; never choose from the label alone.

At a self-introduction, use the face visibly speaking to confirm the name. Two
angles can frame the same person. Inspect the coverage before labeling.

### Which mic belongs to whom

A lav is dramatically louder for its wearer — typically 15 dB or more. Measure, don't
infer:

- During one person's solo speech vs the other's, compare **the same track against
  itself**. The in-track contrast cancels recorder gain. Above ~4 dB it decides;
  below, say "indistinct" — that itself is a finding (ambient mic, shared mic).
- Judge the **distribution**, not one moment: consistent → owned mic; 50/50 → not a
  personal mic; flips mid-session → handheld passed around or seats changed.
- **Never use utterance counts or transcript volume as evidence of mic ownership.**
  Crosstalk transcribes fine; both speakers appear fully on both mics' transcripts.
  The overall loudness difference between two mics is not evidence either — only
  the in-track solo-vs-solo contrast is.
- Fragmented diarization heals mechanically: cluster speaker-ids by their median
  cross-track level difference. Never hand-reconcile speaker ids across assets —
  they are per-asset serials.

### Which source is the program audio

Decide what the viewer will hear. Default: dedicated recorders beat camera embedded
audio. The user's word beats everything — "camera A has the good audio" is a program
audio assignment; that camera's audio track then behaves exactly like a recorder
(use its offset from the master). Record the assignment in the report.

With no clean recorder, compare camera mics at the same solo-speech moments. Prefer
one continuous source that is good enough; switch for a speaker or passage only when
another is clearly better for a sustained stretch and the handoff is inaudible.
Judge intelligibility, noise, clipping, and reverb — not labels or utterance counts.

### Label

Rename tracks in place with the shortest evidenced label: `Cam · <subject or view>`
and `Audio · <speaker or source>`. Append a shot size only when it distinguishes
otherwise similar angles: `WS` (wide shot), `MS` (medium shot), or `CU`
(close-up), for example `Cam · Speaker A · MS` or `Cam · Two-shot · WS`.
Otherwise omit it. Fall back to numbered labels when identity is uncertain.

Deliver an evidence table alongside: claim | evidence (timestamp + what was seen or
measured) | confidence. Decline to label what the evidence doesn't support —
fragmented transcript speaker ids are usually in that category — and say so.

## Make the requested edit

For sync-only work, deliver the master with placement evidence. For a conversation,
continue to the speaker-follow draft when the supported coverage is sufficient.
For documentary or event editing, select coverage for the story or live action.
A cutaway can serve the story without being assigned a sync offset.

Turn the synced master into a watchable draft: one video track that follows the
conversation, program audio continuous underneath.

### The master is never edited

All cutting happens on a **new timeline** (same fps/canvas). The synced master is the
source of truth every derived cut can be rebuilt from — if it changes, every offset
becomes unverifiable. When any instruction, taken literally, would break sync
(e.g. "start the audio at frame 0" when its synced position is not 0), keep sync and
say why. Preserving sync outranks literal wording.

Treat the speaker-follow timeline as a source or cutting board, not as an opaque clip.
When the user wants part of it in an existing edit, materialize only those ordinary
picture and audio ranges into the main timeline. To substitute another angle later,
take the same wall-clock interval from that camera using the master offset. The master
is the timing record; no hidden multicam data structure is required.

### The conversation drives the cut

Build one conversation document first: each person's speech taken from their
assigned program source, with duplicate crosstalk removed and the speech interleaved
using the master offsets, with real names and timestamps. Then write the angle plan —
start–end, angle, reason — **before placing anything**.

If the user also asks to remove fillers, shorten answers, or restructure the
conversation, use the talking-head workflow to decide which speech ranges remain.
Multicam owns sync and angle choice; talking-head owns content. Finalize the content
plan before materializing picture cuts.

### Editorial objective

Keep the viewer oriented, emotionally informed, and visually awake with the fewest
cuts that add something.

**Meaning chooses what to show. Rhythm chooses when to cut. Orientation chooses how
wide to go.** Stay while the frame is still revealing; move when another frame gives
more; return to the room when the relationship needs refreshing.

Angle rules (defaults, user's brief wins):

- **Carrier of the moment**: the active speaker is the baseline, not the law. Show
  the speaker when information originates there, the listener when the reaction is
  the meaning, a pair or subgroup when the relationship carries the beat, and the
  room when attention is divided.
- **Shot scale**: use the smallest grouping that preserves the beat. `CU` isolates
  thought or emotion; `MS` is the conversational default; a two-shot or group shot
  shows a relationship; `WS` restores geography. Use a wider view at a new
  question or topic, a participant change, overlap, shared laughter or silence,
  physical movement, or after a long run of isolated singles. Hold it long enough
  to read — usually 2–5s — then tighten when attention concentrates.
- **Duration pressure**: a normal shot needs about 2–3s to arrive. Treat 4–10s as
  a useful conversational range, not a metronome. After roughly 8–12s on an
  unchanged single, actively look for a motivated alternative. By 20–25s the hold
  should be deliberate. There is no maximum while performance, emotion, or visual
  information is still developing.
- **Speaker changes**: do not chase every sound. A <2s interjection usually stays
  on the current shot. Let an unanticipated new speaker begin for about a second
  before cutting; a direct question may motivate showing the respondent while they
  prepare to answer. A short important line — introduction, direct address,
  punchline — earns a shot; widen around it if necessary.
- **Reactions**: use a visible, truthful reaction when it changes how the line lands
  or refreshes a static hold. A reaction is usually 1.5–3s. Do not insert a generic
  nod merely for variety, and never borrow a reaction from another wall-clock moment.
- **Rhythm**: cut on a thought, breath, gesture, look, laugh, or relationship change,
  not on a timer or arbitrary word boundary. Sentence boundaries are safe, not
  mandatory.
- **Seams**: one clean speech seam at a sentence boundary needs nothing. Cover a
  cluster of visible jump cuts with one wall-clock-synced reaction or relationship
  shot spanning the cluster. Never break source sync to manufacture coverage.
- A camera restart under an unchanged angle is a same-angle join, not an editorial
  cut. Count and report it separately.

### Materialize flat

- Use one primary video track for angle cuts. Derive source ranges from the master
  placements and preserve any intentional cutaways. Where picture coverage runs
  out, keep program audio synced and make the gap visible.
- For a full-length speaker-follow draft, keep program audio continuous and untrimmed
  at its synced position. For a shortened or reordered cut, use identical kept
  source-time ranges on every program mic so picture and audio cannot drift.
- Mute every camera segment's embedded audio.
- If audio outruns picture (recorders stopped later), keep the audio and leave the
  tail dark. Never fabricate or freeze picture to cover it.

### Keep program audio coherent

Keep every isolated program mic open across each retained range. When program audio
comes from camera mics, use only the chosen source for that passage, crossfade at a
quiet boundary, and do not stack them. Word timestamps carry ±30–60ms of ASR noise,
so boundaries need natural handles; hard cuts on word
timestamps clip breaths and word onsets. Backchannel ("嗯", laughter) on an idle
mic is part of the conversation. After content editing, run the talking-head
workflow's audio smoothing step. If mic isolation is weak, flag it for an audio pass
rather than gating speakers independently.

### Verify last, and prove it with numbers

Inspect saved timeline items after the last edit. Use read-only item and frame
inspection when available. Check picture and audible program audio at a few
cuts, including the longest or most uncertain stretch.

- **Master wall-clock invariant**: on the synced master, timeline time − source
  time must equal that source's master offset.
- **Derived-cut sync invariant**: for each retained passage, compute
  `cut time − (source time + master offset)` for the picture and every program
  audio source at the same cut time. Their values must agree within a frame.
  A shortened or reordered edit can have a different displacement for each
  passage; do not force it back to the master's offset.
- **Angle spot check**: at a few sampled shots — include the longest — the dominant
  speaker in the window must match the angle's person.

Report measured offsets, representative playback checks, and consequential
coverage or audio decisions. If you repair a placement, re-read its position,
duration, and source range before reporting the repair.


---

## transcription

---
name: transcription
description: |
  Transcribe speech in audio or video, including Chinese, into word-timed editable transcripts; add, fix, style or translate subtitles (转录/语音转文字/字幕) in a ChatCut project. Use even when ChatCut is unnamed. Cloud recognition requires sign-in. Respect declined sign-in; use available local recovery when suitable. Not for OCR or translating spoken audio into a new voice.
---

# Captions and speech transcription

## Start with captions

For “fix these subtitles”, a misspelled caption, punctuation, shorter wording, a new look, emphasis or better line breaks, start with `read_captions` → `edit_captions`. Caption Cards are the editing surface for what viewers read. Use `set_card_text` for caption wording, including spelling corrections, and caption style/layout/grouping tools for presentation. Preserve the source transcript, picture edit and audio unless changing them is part of the request. Do not make a source-transcript audit, source FIX, raw transcript-file edit or re-transcription a prerequisite for caption polish.

Read actual Cards and their owning tracks, choose the narrowest requested scope, apply the edit, then inspect the changed Cards over the footage. Caption wording edits do not update reusable source transcription; source repair is a separate task, not a hidden extra step.

When adding captions as well as fixing them, check suspicious ASR tokens against actual speech, especially next to leading or trailing silence. Preserving spoken words does not mean preserving recognition artifacts. If listening confirms a token is only breath, noise or silence, correct the affected Card with `set_card_text` without cutting audio or changing the source transcript. Keep genuinely spoken initials, interjections and short words; do not strip tokens by spelling, duration or confidence alone. If listening is unavailable or inconclusive, preserve the audio and report the unresolved caption check, not a verified match. Re-read the corrected Cards and review them with the speech before claiming completion.

Shared appearance, templates and position belong on the caption track. Use `set_track_style` with `trackId` for a common look, including `style.template`, and `update_track` with `layout` for common placement. A selected Card identifies its owning track; it does not narrow a general subtitle request to one Card. Use Card style/layout only for intentional local exceptions. Never copy `effectiveStyle` or `effectiveLayout` into Card overrides: that pins inherited values and prevents later track edits from reaching those Cards. When removing an unwanted override, start from `ownStyle`/`ownLayout`, remove only the relevant fields, and replace it while preserving other authored exceptions.

## Adding captions and choosing a style

Use published caption presets as the starting point for a new look, including
animated Motion Graphic presets when they fit the request. For a simple “add
captions” request, enable captions directly using any saved project style
preference; no chooser is required. Apply concrete requested edits directly.
When the user asks to see, compare, or choose styles, read the published
catalog through `edit_captions action:"template"` with the actual caption
`languageCode` in `json`, then load `widget-forms` and show its preview cards
before changing the project. Choose from `publishedTemplates`, including relevant
`kind:"motion-graphic"` entries for expressive or animated requests. The legacy
built-in preset list is not the advertised style-selection catalog.

Copy the published entry's returned `previewOptions`; the embedded widget uses
its `presetId` (`catalog:<UUID>:<languageCode>`), while external forms use its
exact `captionPreview:{kind:"catalog",templateId,revision,languageCode}`. Keep
the requested language and actual timeline/track/Card target. Do not infer IDs
from names or assume preview support is absent without trying the supported
read-only request. Inspect `available` / `unavailableReason` when returned, and
report an unresolved limitation instead of substituting ordinary CSS for MG or
mutating the project to manufacture a preview.

Leave the project unchanged until selection. Follow the selected template's
recorded application/preparation calls for that target and verify its published
identity afterward. Other is a typed customization request; if the user
explicitly requests a new treatment absent from the published catalog, use the
custom template workflow below rather than advertising generated drafts as
published presets.

## Caption refinement

Correct the requested caption wording with `set_card_text`, checking uncertain words against the speech rather than inventing them. Use native punctuation/case/Chinese-script display settings for a systematic display change instead of rewriting every Card. Only if source or clip changes are already part of the task, complete those before final Card polish and reread affected captions afterward.

Choose the caption operation that matches the request:

| Request                                        | Caption tooling                                                                                                                                                                                             |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix a typo or shorten one subtitle             | `set_card_text`                                                                                                                                                                                             |
| Natural phrase boundaries                      | `split_card` / `merge_cards` with fresh word IDs                                                                                                                                                            |
| Pick or suppress meaningful keywords           | `set_card_emphasis`                                                                                                                                                                                         |
| Shared look or custom template for a track     | `set_track_style` with `trackId`                                                                                                                                                                            |
| Style or position one Card                     | `set_card_style` / `set_card_layout`                                                                                                                                                                        |
| Position a whole track                         | `update_track` with `layout`                                                                                                                                                                                |
| Adjust caption timing without cutting media    | `set_card_timing` using project frames                                                                                                                                                                      |
| Add an existing subtitle file                  | `import_subtitles` (the default, leaving existing tracks intact)                                                                                                                                            |
| Replace captions with supplied subtitle timing | `import_subtitles` with `replaceExisting:true`, when the user explicitly asks to use that subtitle as the replacement; invalid, empty, reversed, overlapping or out-of-timeline cues reject the whole write |
| Several independent Card tweaks                | `batch` with one current revision                                                                                                                                                                           |

For a preset change, use the selected published template's application instead
of reconstructing its settings. For a small change to an existing dynamic
preset, use its exposed template properties when available rather than writing
new renderer source. Preserve unrelated Card overrides and locks; an explicit
preset replacement is different from an ordinary style tweak.

Read `read_captions` with `words:true` and use the returned Card and token IDs. Improve sentence grouping with `split_card` and `merge_cards`, then adjust shared spacing and readable scale with track style/layout. Use `set_card_layout` only where a particular Card needs different placement. Check long phrases and short isolated words in the real video rather than assuming a maximum line length gives good phrasing. Card/token start and end times are microseconds; frame queries and frame-based placement require conversion using the project frame rate.

Apply the shared baseline once per track, then re-read Cards: style changes can regroup them and invalidate old Card IDs. Use `edit_captions {action:"batch",edits:[...]}` for up to 100 ordered synchronous edits with one commit; a failing edit writes nothing. A shared template binding is `{action:"set_track_style",trackId,style:{template:{path,runtime}},mode:"merge"}`. Batch Card layouts and styles only for intentional individual refinements, not to repeat the shared baseline across every Card. Do not carry old Card IDs across a regrouping style edit in the same batch. For splitting, pass `{cardId:card.id,beforeTokenId:card.words[n].id}` from a fresh `read_captions` result, choosing a word after the first. Transcript correction locations and caption split boundaries are different contracts.

For keyword selection within the current treatment, use `set_card_emphasis` with `{cardId,spans:[{text:"exact words",emphasis:true}]}`. Use `false` to suppress a poor keyword or `"auto"` to remove that exact override; supply 1-based `occurrence` when text repeats. This preserves text, timing and CSS and is different from active-word styling. Verify `textStyleRanges` with `read_captions words:true`, then inspect the bound template. Do not recreate source-linked Cards as independent subtitles or rewrite a template just to select keywords.

## Custom treatments beyond the catalog

For a requested treatment that the published presets and exposed controls do
not supply, or a revision to existing custom source, load `caption-template-impl`.
Author and revise reusable source directly in the main agent, keep it in a
persistent project-owned directory, and bind shared treatments with `set_track_style`,
`trackId` and `style.template:{path,runtime,properties?}`. Reserve `set_card_style`
for intentional local exceptions. Do not delegate caption creation or
register the template as a library asset. Use actual short/long phrases and
word timings; make custom motion serve the spoken meaning while keeping other
captions readable. The `template` catalog action does not create custom source.

Native source analysis is also available to authored caption templates. For text behind a presenter, cutouts, depth, segmentation, landmarks or tracking, inspect the installed capability list in `edit_captions.json` help and follow `caption-template-impl`'s native-input reference. The Agent authors or revises source to consume these results and passes `style.template.capabilities` in the binding call. Flux generates and caches the inputs automatically; a catalog preset or user-supplied example is not a prerequisite.

`template:null` chooses ordinary captions; omitting it in a merge preserves an
existing binding. To restore Card inheritance, replace its style with the
remaining intended fields and omit `template`.

Inspect representative **bound Cards** over the actual footage, including word changes and Card boundaries. A standalone MG preview or a successfully saved source reference does not validate caption rendering. Verify requested wording, grouping, spacing, text visibility, subject clearance, and emphasis across the edited scope. Reopen/read the saved project to check persistence, and inspect the requested export before claiming the refined video is finished.

## Caption Translation

Read `read_captions` first. Its `captions.tracks` includes hidden tracks and
identifies originals and translations with `role`, `contentLanguageCodes`, and
`sourceTrackId`. A null track-level `languageCode` does not mean the original
text is missing; use `contentLanguageCodes` to identify its language.

To restore existing original or bilingual subtitles, pass the hidden track's
returned `showAction` directly to `edit_captions`. To hide a language, use
`action: "track"` with its exact `trackId` and `visible: false`. Use `enable`
first only if `captions.visible` is false. Verify the resulting track visibility
with `read_captions`.

Use `edit_captions` action `translate` only to create or update a translation
in a language the user requested. Do not use translation to restore visibility,
invent a target language, or create a temporary translation and hide it.
Enable captions if none exist, then pass the requested target language in `json`:

```json
{
  "action": "translate",
  "json": "{\"languageCode\":\"es\",\"mode\":\"bilingual\"}"
}
```

This creates or updates a separate translation track. `mode` defaults to
`bilingual`; use `translation` to hide the source captions and show the translation.
Optional `trackId` in the payload selects a source caption track or its source
media track by id/prefix; omit it to translate visible source tracks and sources
with a visible translation in the target language.
Use `set_card_text` for individual wording corrections after translation.
For a correction intended to update the reusable saved translation across its
bound captions, read `translationSources:true` and use `set_translation_text`.

## Transcribing a file

Default transcription to ChatCut, including named alternatives/keys; state the route
with a short opt-out. Respect the final tool/provider choice and file-only/no-project requirements. Use an available authorized route for a no-project
request; return its actual transcript without requiring ChatCut setup or import.

For a local recording, use Desktop and the named project, the project already
used in this conversation, or an unambiguous active project. If no target is
obvious, create a suitable new project when needed; ask only about a consequential
unresolved target. Keep an explicit hosted project on its hosted surface. Import the requested file once,
inspect its audio and accepted transcript, then start only missing recognition.
For a transcript-only request, return the actual transcript or requested export
and identify its project/source; do not add timeline cuts or captions unasked.

## Account pause and recovery

Cloud recognition needs ChatCut sign-in and uploads the full source's first audio
stream. Disclose this before recognition; honor local-only/no-upload constraints.
For `SIGN_IN_REQUIRED`, explain and follow `structuredContent.nextStep`: the first
pause opens nothing, and `signed_in` has not started recognition. Repeat the
original call only when the returned next step and authorization permit it.
Do not claim a browser opened unless the result confirms it.

If the user declines or cancels sign-in, stop that sign-in attempt without reopening
it. If sign-in is expired or unavailable, follow bounded recovery and stop the
account retry on `ACCOUNT_RETRY_EXHAUSTED`. Keep the original transcription task
moving through available local ASR or another authorized route when suitable;
explain the route change and preserve accepted text, existing jobs and source
identity. Do not upload elsewhere against an upload restriction or install tools
without required host permission. If no route is available, preserve progress and
report the specific blocker. ChatCut's genuine word timing supports text-based
speech edits and natural cuts; do not claim speed/accuracy superiority without
measurement. Import recovered text through [source transcript maintenance](references/source-transcripts.md)
only with real source identity and word timing, never fabricated alignment.

## Missing transcription and explicit source repair

Existing captions can be edited without starting recognition. When caption
coverage actually lacks the speech needed for the task, inspect `browse_assets`
or `inspect_asset` for the source, accepted transcript and active request.
Reuse accepted text and wait for existing work; an empty accepted transcript,
missing text, a failed attempt and a source with no audio are different facts.

Use `trigger_transcript` only for needed speech sources. It selects recognition
by language and uploads the full source's first audio stream; wait with
`track_progress target:"transcription" action:"wait"`. Reads and visibility
changes never start recognition. Skip instrumental music, effects, silent
visuals and unrelated sources. If uploads are disallowed, continue with local
recognition or a supplied transcript and import real word timings. Use or
install a suitable local recognizer when needed for the task; respect every
local-only/no-upload restriction.

For needed source-transcript or speaker repairs and transcript imports,
including local recognition results, read
[source transcript maintenance](references/source-transcripts.md). This is not
the default caption-editing route.

## Progress and recovery

Recognition needs the user's ChatCut account and uploads the audio. For
`SIGN_IN_REQUIRED`, follow the returned `nextStep`; after the explanation,
retrying opens sign-in when Desktop is available. A `signed_in` result has not started
recognition: repeat the original call with the same arguments and a fresh
deadline. Respect an explicit decision to decline sign-in and continue other
authorized work. For `ACCOUNT_UNAVAILABLE`, follow the bounded retry and cooldown
guidance, then resume the same task. Browser sign-in may still need the user's
account or host permission click.

Use the actual attempt's progress and error. A wait timeout does not imply that execution failed; cancelling the wait does not cancel transcription. A failed or interrupted request can be started explicitly again. Opening a project only reattaches work that has a matching existing service job; it does not create a new paid request from an old pending flag. Transcript publication detects changed sources and concurrent text edits; stale results never replace accepted content.

`read_captions` includes source coverage, including when no caption item exists. Use that to distinguish missing/stale transcription from an empty recognized result or a selected clip outside speech. Do not infer absence of speech from missing text.

If captions read back as empty, check the source-time range of the timeline clip. A transcript can be ready while the current visible clip starts before the first spoken word; add or trim a clip so the transcribed source words fall inside the timeline range, then extend/update the captions item duration if needed.

Use the raw tools when you need finer control:

- `track_progress` with `target: "transcription"` for status/wait.
- `find_transcript` for query-based transcript lookup.
- `read_captions` and `edit_captions` for caption display edits.
- `clean_script` for mechanical timeline playback cleanup of fixed fillers and batch pauses after transcript-ready media is on the timeline.

When a transcript-ready request becomes an editorial talking-head edit, follow the public-safe talking-head workflow in shared `talking-head-guide`. In short: use `clean_script` only for mechanical cleanup, then use Script (`read_script` -> edit `timeline.md` -> `apply_script`) for semantic repeated-take, silence, filler, or coherence edits, and verify the resulting script rather than trusting tool success alone.


### references/source-transcripts.md

# Source transcript maintenance

Use this reference for needed shared source-transcript or speaker repairs and
for importing real transcript data, including authorized local recognition results.
For caption spelling, wording, grouping, styling and translation, stay with
`read_captions` / `edit_captions` instead. A caption wording edit does not claim
to repair reusable source transcription.

## Repair an accepted transcript

Check suspected mistakes against speech and context. Read the relevant source
with `inspect_asset {assetId,transcriptRanges:[{start,end}]}`. These ranges and
returned `startUs`/`endUs` are original-source microseconds, not timeline time.
Use the placed clip's trim/speed mapping when necessary. `find_transcript`
locates phrases but its times are not source-edit locators.

Use `manage_transcript action:"fix"` with `asset` and `content`; preview a
multi-command batch with `preview:true` before applying it. `FIX [sN]: wordIdx
-> "newText"` replaces one word. Use the returned 1-based `segmentIndex` and
0-based `wordIndex` without renumbering filtered results; silence rows are not
editable words. `SPEAKER [sN-sM]: Name` assigns speakers. Preserve meaning and
do not invent uncertain speech.

All indexes in a call address the transcript before that call. `""` removes
word text without cutting audio or shifting later commands in the same batch.
Reread locators after committing. Word edits require real word timing;
sentence-only content does not support a fabricated word-edit command.

The project writer updates derived views and retains recovery state. Re-read
the source and affected captions afterward; authored overrides and translations
have their own editorial meaning. When source repair and caption polish are
both requested, complete source repair first. Use Script for playback cuts.

## Import a supplied or locally produced transcript

`manage_transcript action:"replace",format:"normalized"` accepts supplied or
externally produced text with the inspected source identity and complete real
word timing. Local recognition can satisfy a local-only/no-upload task; the
import tool itself does not run recognition. Follow the tool's normalized
format and clock requirements. Explicit `replace:true` is needed to replace
accepted text; recovery copies and source/text revision checks protect against
stale overwrites. Use the tool rather than patching persisted transcript files
to bypass those checks.


---

## caption-template-impl

---
name: caption-template-impl
description: |
  Design or recreate custom animated captions and kinetic typography (动态字幕/花字) as reusable caption source bound to real speech in a ChatCut project. Use even when ChatCut is unnamed. Ordinary subtitle wording and presets use transcription; standalone animation uses create-motion-graphics.
---

# Caption template source

For ordinary caption tweaks, use `read_captions` / `edit_captions`; for a new look, discover published presets with `edit_captions action:"template"` first. Use this source-authoring workflow when the requested custom treatment is not supplied by that catalog or when revising an existing custom renderer. Keyword selection, wording, grouping and exposed template properties do not require a new renderer.

Before designing, recreating, or changing a custom treatment's visual behavior, read [Creating and recreating MG captions](references/mg-captions.en.md) completely. It covers Design Style/footage-led direction, semantic emphasis, typography, motion continuity, reusable layouts and real-caption review. The Desktop authoring and binding contract below remains authoritative; routine exposed-property edits do not require redesign.

Create and revise the requested caption treatment directly in the main agent. Do not use `delegate_task` for captions. Keep a reusable local Remotion JSX/TSX or HTML entry in a persistent project-owned directory, including the project workspace. Render the actual Card text and word timing supplied at runtime. Do not import the template as a library asset with `push_asset` or place a separate timeline item.

This workflow targets Desktop projects with local file tools and `edit_captions` template bindings, including external agents connected to Desktop. The `caption_v1` data contract is also used by Web caption renderers; it does not make Desktop file paths or local HTML entries available to Web projects.

For Remotion the root receives `{ item }`. Use `useSpecialEffects().caption_v1` and configured values from `item.props`:

```jsx
export default function CaptionTemplate({ item }) {
  const caption = useSpecialEffects().caption_v1;
  return (
    <div style={{ color: "white", fontSize: 38 }}>{caption.content.text}</div>
  );
}
```

The entry's final extension selects the runtime: `.html` uses HTML; `.js`, `.jsx`, `.ts`, or `.tsx` uses a Remotion component receiving `{ item }`. `index.html.js` therefore selects Remotion.

For HTML, validate a complete `caption.html` document containing exactly one module script. To keep the mount implementation in a local `caption.js` beside it, use this entry:

```html
<!doctype html>
<html>
  <body>
    <script type="module" src="./caption.js"></script>
  </body>
</html>
```

The module default-exports `mount({ root, props })`, returning `update`, `render`, and `dispose`. Initial props are empty; keep the latest `props` from `update({ props })`, and render `props.caption` through elements under `root`. Do not capture the initial empty props permanently.

`caption_v1` contains `status:"ready"`, `cue:{id,programId}`, `content:{text,lines,words}`, `timing:{startFrame,endFrame,durationInFrames}`, `source`, and `active:{frame,words}`. Protocol frames and word `timelineStartFrame`/`timelineEndFrame` are absolute timeline frames. `useCurrentFrame()` remains Card-local; nested Sequences adjust that local frame without changing the protocol clock. Source fields and word source timestamps are null when native provenance is unavailable; do not infer a source clock. Only caption-owned templates receive this protocol; ordinary MGs receive no caption data.

`display:{punctuationMode:"all"|"default"|"none",textTransform:"none"|"uppercase"}` exposes the effective display settings. Render `content.text`, line `text`, and word `text` directly: punctuation and case are already applied. Line and word `rawText` retain the authored spelling and punctuation; style-span UTF-16 offsets address that raw text. Do not apply the display transforms again or slice transformed text with raw offsets. Older payloads may omit `display` and metadata; use their supplied display text. Explicit punctuation mode wins over the legacy setting. On Web, legacy `hidePunctuation:true` resolves to `default`, false or absent to `all`; Desktop supplies its effective native mode.

Words include `id`, `wordGroupId`, `emphasis`, `emphasisSource`, and style spans. A shared `wordGroupId` marks tokens that belong to one word for wrapping; each token keeps its own timing. `emphasisSource` is `auto`, `manual`, or `suppressed`; honor explicit suppression. Optional `sequence:{index,count,neighbors}` describes the Card's position in its complete caption source. Each neighbor includes its index, duration and adjacent pauses in seconds, character count, and sentence-ending flag. Use this context for deterministic variation instead of mounted-frame history; starting an audition halfway through must not make that Card a new opening.

Existing native templates can keep using `item.props.caption` (or HTML `props.caption`). This legacy context includes `text`, `visibleText`, `words`, `frame`, `fps`, `time`, `start`, `end`, `geometry`, `style`, `cardId`, `trackId`, and `languageCode`. `start` is zero; `end` is Card duration in seconds. `time` and each word's `start`/`end` are seconds relative to the Card. Word entries also carry `text`, `id`, `sourceTokenIds`, `active`, `visible`, `startFrame` and `endFrame`. Frame-based animation can use `caption.frame` or Remotion `useCurrentFrame()`; time resets for each Card.

For expressive animation, translate the spoken meaning into word position, entrance rhythm and motion hierarchy. Different phrases may use exposed properties to vary the treatment while sharing one source. Make emphasized captions visibly distinct from ordinary captions; size or active-word color alone is insufficient when expressive movement is requested. Animate actual runtime words at their supplied times, not a fixed demonstration sentence.

Compose captions as part of the whole image. Group words by meaning, vary typographic hierarchy and placement, and use the subject's surrounding negative space instead of defaulting every phrase to a bottom strip. Choose motion and color in relation to the footage and overall design; saturated colors can work when they support that composition. A warm treatment does not require a particular hue.

Fit real short and long phrases to the supplied Card dimensions. Use the requested line grouping, letter spacing, readable scale, emphasis and subject clearance; keep entrance/exit motion within each Card's duration. Do not replace speech with decorative fixed copy. Reconstruct the requested frame deterministically, including backward seeks.

For source cutouts, text behind a presenter, depth, segmentation, landmarks, tracking or beat-driven captions, read [native processing inputs](references/native-processing.md). The live `edit_captions.json` parameter help lists the installed Flux capabilities. Author/revise the source to consume the chosen inputs and declare them directly in `style.template.capabilities:[{id,type,trackId?,enabled?,selection?}]`. Flux prepares and caches analysis; the user does not need to provide an example or publish a preset. Ordinary caption text/words remain supplied by the caption protocol. Preserve a deterministic unavailable-result fallback.

For a shared treatment, call `edit_captions` with `action:"set_track_style"` and its `json` string payload. Bind the persistent entry once to the owning track from `read_captions`, so its Cards inherit the template and remain adjustable through track controls:

```json
{
  "action": "set_track_style",
  "json": "{\"trackId\":\"<actual caption track id>\",\"style\":{\"template\":{\"path\":\"/absolute/project/workspace/caption.jsx\",\"runtime\":\"remotion\"}},\"mode\":\"merge\",\"revision\":\"<current revision>\"}"
}
```

Use `runtime:"html"` for an HTML entry. Reuse the same source across actual short and long phrases; add `template.properties` for supported variations. Use `set_card_style` only when particular Cards intentionally need a different treatment; keep their overrides sparse. Shared placement belongs in `update_track` with `layout`, not repeated `set_card_layout` calls. Never copy effective style/layout onto every Card. For revisions, inspect and edit that same source, then verify the affected Cards again. Preserve existing checkpoint/source files when continuing an older caption task directly; do not start or resume a caption specialist. `template:null` restores ordinary captions at the targeted scope; omitting the field in a merge leaves an existing override unchanged. To restore a Card's inheritance, replace its own style with only the unwanted overrides removed, preserving unrelated exceptions.

The main agent does not have the specialist-only `validate_motion_graphic`, `publish_output`, or `pause_task` tools. Do not wait for a host to deliver or publish the source. Inspect actual bound Cards over the footage, including word changes, Card boundaries, backward seeks, short/long phrases and face clearance. Re-read/reopen the saved project and inspect the requested export before claiming completion. Source checks, successful binding and a standalone preview do not prove correct caption pixels or output quality. Explain any actual blocker and the checks not performed.


### references/mg-captions.en.md

# Creating and Recreating MG Captions

Use this reference to create, recreate, or revise animated typography for captions, expressing actual speech through type, layout, color, and motion. The user may provide a video reference, a static reference, or simply a desired mood and purpose. When no explicit reference is provided, start with the project's Design Style; if none is selected, build the design from the actual footage and content.

This document covers creative methods, not a shared implementation API. Use the caption tools and instructions available in the current environment to read captions, edit viewer-facing wording, choose presets, and persist the result. Follow the preset workflow when applying an existing style. Use this reference when a new design or a change to a template's behavior is needed.

Desktop custom templates use persistent local source and caption template bindings through `caption-template-impl`. Web/backend custom renderers use inline `code` and `properties` with `edit_captions action:"renderer"` and the active Motion Graphics skill's `caption_v1` and Web runtime references. These routes are not interchangeable. Do not delegate caption authoring or create an ordinary MG asset as a substitute. Saving a project treatment does not publish a catalog template.

## Establish the Task

Read the user's request, the complete captions for the target segment, and the actual footage. Identify the target language, aspect ratio, caption scope, selected project Design Style, and existing caption treatment. Follow caption-read pagination for the requested scope. Consider speech rhythm, background brightness, subject placement, and other text in the frame. Use the actual captions and word timings. When word timings are unavailable, design within the available timing precision rather than inventing precise word synchronization. Display entries sharing a whole Card interval do not establish individual spoken-word onsets.

Distinguish two outcomes. Captions designed for the current video can emphasize specific meanings in that content. A reusable style must also work with new wording, short and long phrases, and subsequent applications. Proceed from the user's stated goal. Ask only for missing information that would materially change the design; neither a reference video nor a style questionnaire is a prerequisite.

Correct requested caption spelling and wording through caption tools, not rendering code. Repair the shared source transcript only when explicitly requested; do not require a source audit or re-transcription for caption polish. If source or picture edits are also part of the task, finish them before final presentation work and reread affected captions. Preserve wording, word timings, and existing user emphasis choices during a style-only change. Use the appropriate caption editing tools when phrasing or segmentation needs to change. Do not delete words, substitute text, or rewrite source transcription inside rendering code.

## Establish the Static Visual Direction

### When the Project Has a Design Style

Call `manage_design_style` with action `get`, without `designStyleId`, to read the targeted project's selected design specification. Do not infer the style from its name or cover alone. Inspect its palette, fonts and their roles, style guidance, and relevant visual examples. Treat an explicit no-selection result (`status:"no_active_design_style"` on Web/backend) as permission to use footage-based design. A failed read means the state is unknown; resolve or explain the read failure rather than claiming no style is selected. If the user's supplied direction is sufficient to proceed despite that failure, state the unverified project-style constraint. The user's explicit requirements for this task take priority. Preserve the project's visual direction wherever no change was requested.

Translate the specification into useful caption relationships: the color and font of the main text, accent color or weight for emphasis, the treatment of supporting information, and any need for background blocks, outlines, or shadows. For example, a cream, dark brown, and orange palette could use cream for the main text, orange for selective emphasis, and dark brown for background support where needed. Verify those roles over the actual footage rather than trying to use every color everywhere.

A Design Style provides visual guidance; it is not necessarily a caption preset ready to apply. If it links to caption templates or saved styles, check whether they meet the current request and are available for the target language and host. When new MG captions are needed, carry over suitable color, typography, and material relationships, then design layout and motion for the current content. Fill gaps in the specification using the footage. If a font is unavailable or lacks the target language, choose a fallback with a similar visual role and letterform characteristics, and explain material differences.

### When No Design Style Is Selected

Inspect representative frames from the target segment, including the area captions will occupy, changes in background brightness, and major scene changes. Consider existing brand or product colors, clothing, surroundings, lighting, and text already in the frame. Assess the overall color temperature, saturation, visual density, and mood.

Choose a coherent palette with sufficient reading contrast: main text, accents, and background or outline colors where needed. **Prefer low-saturation colors when choosing a palette independently**, so captions sit naturally within the footage. This is a creative default, not a runtime limitation or a guarantee of contrast. Use a more vivid accent sparingly when emphasis calls for it. Low saturation does not mean low brightness or low contrast; text must remain clearly readable. Explicit user colors and the existing Design Style take priority, so do not desaturate them simply to follow this default. Echo colors in the footage without making captions disappear into similar backgrounds. Do not just sample the dominant color of one frame or replace the entire palette at every cut. Plan how the same palette will handle light and dark backgrounds, then choose fonts that fit the content and remain readable at the actual display size.

Compare candidate treatments using real short and long phrases over representative frames, then choose the most suitable direction and continue. Present alternatives when the user asks to compare them; ordinary caption creation does not require a color questionnaire. This inferred direction is for the caption design. Do not automatically save it as, or replace, the project's Design Style.

### When the User Provides a Screenshot, Poster, or Other Static Reference

Extract typography roles, weight, color relationships, spacing, background blocks, and material qualities. Relate them to the project's visual direction and the actual video backgrounds. A static image can establish visual language but cannot establish entrance, word-following, or exit behavior. Design motion separately from the user's goal, speech rhythm, and readability needs. If the user asks to borrow only colors or fonts, keep that scope.

## Design from the Message When There Is No Motion Reference

Translate requests such as “polished,” “playful,” or “impactful” into concrete relationships: where the viewer should look first, what must remain readable, and when a change should occur. Build around the actual footage and delivery rather than stacking effects from a list.

Establish a compact set of design decisions:

- **Reading hierarchy:** The roles of main text, emphasis, and supporting information, including how ordinary sentences without emphasis appear.
- **Visual language:** Letterform characteristics, font pairing, primary-to-secondary proportions, colors, background blocks, and placement anchors, based on the Design Style, static reference, or footage already inspected.
- **Motion rules:** Which word onsets, phrases, pauses, or sentence endings trigger changes, and when the composition stays still.
- **Variation:** Which sentences share the baseline treatment and which merit a whole-card title or a different composition.
- **Capacity:** How short phrases, long phrases, and long words fit, and how wrapping or pagination handles overflow.

For example, a dense explanation may benefit from stable phrase layouts with hierarchy changes at important points. A short video with a strong rhythm may use whole-card compositions for key sentences, with ordinary captions before and after providing contrast. These illustrate possible directions, not fixed templates to assign by genre. First make a representative segment using actual text, then extend it across the requested scope.

A design does not need a different animation for every sentence. Variation should support meaning and rhythm. Ordinary sentences, still moments, and measured space make emphasis effective.

## Caption Content and Visual Hierarchy

### Separate Meaningful Emphasis from the Currently Spoken Word

Word highlighting answers “where are we in the speech?” Semantic emphasis answers “what matters most in this sentence?” Color, size, and whole-card themes can also serve independent design purposes; they do not all have to follow the same word.

Read the complete meaning when choosing emphasis for the current video. Preserve negation, conditions, units, and contrasts. In “not faster, but more stable,” turning “faster” alone into a giant headline can change what viewers take away. The contrast needs to survive both the layout and its timing.

For reusable templates, prefer emphasis markers already supplied by the runtime, preserving manual selections and explicit suppression. Automatic markers are heuristic suggestions, not proof of semantic understanding. Without semantic markers, use a consistent treatment or deterministic layouts based on length and pauses. Do not describe random selection or always choosing a particular word position as semantic understanding. When semantic choices are needed, the agent should make them for the actual content and express them through available parameters or markers. Custom code must render those markers explicitly; outer caption CSS and style-span animations are not automatically painted over a custom renderer.

### Choose the Appropriate Treatment Level

| Level                 | What it can express                                                         | What to check                                                                               |
| --------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Word or character     | Spoken-word tracking, conceptual emphasis, texture within lettering         | Accurate timing, intact word forms, relationship to the main text                           |
| Line group            | Contrast, progression, primary and supporting information, phrase structure | Natural word groups, alignment, spacing, and rearrangement                                  |
| Whole caption card    | A conclusion, title, mood, or section change                                | Coherent composition, reading time, and rhythm with adjacent cards                          |
| Full-screen text card | A complete idea or chapter transition                                       | Background coverage, text safe areas, and the amount of footage the user allows it to cover |

Mixing fonts within a sentence and changing fonts for an entire card are different designs. Supporting text shrinking only after a main word arrives is also a temporal relationship. Do not reproduce only the final state by making the supporting text small from the start.

Subject occlusion, cutouts, and shot collages require additional media or compositing capabilities. Include them only when needed for the task and supported by the environment, and verify how they combine with captions. Shared `caption_v1` access does not enable Web-only vision or raw-transcription protocols on Desktop.

## Typography, Layout, and Readability

### Choose Fonts by Role

Compare actual letterform structure, width, weight, upper- and lowercase proportions, serifs, and italics rather than relying on font names. Define clear relationships between main text, key words, and annotations. A second font need not appear in every sentence. Confirm that the intended fonts actually load, and provide suitable fallbacks for the target language.

Adjust font family, weight, horizontal and vertical proportions, and size separately. When the user asks for “flatter,” “heavier,” or “smaller,” identify the relevant property first. Stretching, italics, and local capitalization must be reflected in measurement; wrapping calculations and drawing must use the same treatment.

Different languages can use different fonts to preserve similar visual roles. Displaying Chinese successfully does not establish a stylistic match. Check weight, stroke density, visible glyph height, and primary-to-secondary proportions separately. Do not apply Latin-letter stretching parameters indiscriminately to Chinese glyphs.

### Preserve Natural Phrases and Readable Scale

Calculate layout with the final fonts, weights, displayed case, and spacing. Character counts only estimate capacity. Kerning can differ between whole-word rendering and separate character elements. Preserve natural word groups and avoid breaking ordinary words into fragments. Where supplied, use `wordGroupId` to keep tokens of one word together for wrapping while retaining each token's timing; do not assume every CJK token is a complete phrase.

Give each typographic role a size range appropriate to the target aspect ratio, and check readability at the actual viewing size. When a long phrase does not fit, examine the available area, phrase grouping, line count, and pagination allowed by the design. Do not keep shrinking the entire group indefinitely. Short words should not grow without bounds either. An unusually long unbreakable string may need a specific fallback, but that fallback should not become the rule for ordinary sentences.

Single-line, two-line, equal-width two-line, and primary/secondary layouts need different capacity strategies:

- Paginate an overflowing single-line design at whole-word boundaries, retaining the display timing of later words.
- For two lines, find a sensible phrase break first. Use independent sizes or small spacing adjustments as the design requires, constrain the size ratio, and avoid stretching a short line excessively.
- Allocate width and height jointly across primary and secondary regions. Reserve readable space for supporting text rather than giving everything to the main word and squeezing the rest afterward.
- Decide line wrapping separately from reveal groups. A new aspect ratio requires layout changes, but should not arbitrarily choose new emphasis or change reveal rhythm.

### Check Actual Glyphs and Motion Bounds

A font's line box is not its visible glyph bounds. Include descenders, italic overhang, outlines, shadows, glows, rotation, and maximum animated scale in boundary checks. Do not hide layout errors with clipping containers.

Calculate spacing within a line group separately from spacing between primary and secondary groups, using the final effective font sizes. Avoid counting font line-box whitespace, container padding, and extra gaps repeatedly, then compensating by shrinking everything. Apply each safe margin only at the level responsible for it.

Anchor captions relative to the effective caption region and its placement in the target canvas. Verify landscape, portrait, and square formats when they are actually required. Resizing the preview window should not change the design. Keep the overall text block stable; word visibility changes should not accidentally make it drift vertically.

## Tie Motion to Content Events

Describe the state before the event, at its trigger, during the transition, and after it settles before choosing curves. Identify what changes, what stays still, and how the animation continues if the next word arrives early. Bind motion to actual word, phrase, or card timings rather than fixed demonstration text or absolute seconds in a particular video.

Separate “when content appears” from “how much appears at once.” Words, phrases, lines, or whole cards can appear together according to the design and speaking pace. Even phrase-based reveals must preserve word timing and avoid disclosing later speech conspicuously early. Keep every word visible in its intended sequence after pagination; do not alter speech timing to accommodate animation.

Design entrance, hold, and exit separately. Position, opacity, and blur need not share a curve. A soft focus transition does not inherently need upward movement. Leave enough time to read; shorten transitions or simplify the treatment for brief cards. Animation within a card does not require a transition between cards.

Use these mechanisms when they serve the design:

- **Word-by-word reveal:** Retain words already shown and decide whether future words reserve space. Treat visibility and highlighting independently.
- **Primary/secondary rearrangement:** Let supporting text appear at a normal size, then shrink or move it when the main word actually starts. Both stages must remain readable.
- **Word-following background:** Move and resize the background continuously between words. During rapid speech, continue from an intermediate state that can be recomputed from time instead of jumping back to the previous word's endpoint.
- **Line-by-line background:** Space may be reserved ahead of time, but the background's visibility should follow that line's reveal rule rather than showing an empty bar early.
- **Whole-card changes:** Let composition and theme follow the relationship between passages. Do not rotate treatments at fixed intervals merely to create variety.

Derive all changes from the current time and stable inputs. The same frame should look the same during forward playback, seeking, and backward scrubbing. Seed decorative variation with stable card or word identities when randomness is useful. Do not depend on playback history or redraw the entire font and material selection because wrapping changed the text groups. Use complete-source `sequence` context when available, with a deterministic fallback when older payloads omit it.

Check consecutive events, not just isolated animations. When another word arrives quickly, do position, size, and centering continue naturally? Does an exit hide text that still needs to be read? Does scrubbing restore the correct state?

## Make Color and Material Support Reading

Design text color, background color, outlines, hard shadows, opacity, and soft glows separately. Check them over light and dark areas of the actual footage, not just solid preview backgrounds. Brightening and increasing saturation are different adjustments. Preserve primary/secondary relationships and colors the user has accepted.

Size background blocks around the final glyphs and line groups. Let padding, corner radii, and outlines scale sensibly with the block. Recheck visual balance above and below the text after a font change, an added line, or a size adjustment. Blur may serve an entrance focus effect, but the stable reading state should have the clarity intended by the design.

Investigate hand-drawn or collage mechanisms only when those materials are needed:

- A hand-drawn appearance may come from the font, repeated strokes, offset layers, or grain. Static irregularity does not imply continuous jitter or require a handwriting animation.
- For path-based strokes, keep variation continuous along the stroke. Independent noise at each sample can create jagged edges. Check whether intersections turn into burrs or solid blobs.
- Custom vector lettering needs coverage and fallbacks for the target characters, not just the demonstration words. Sparse glyphs, dense glyphs, and new sentences must all remain readable.
- For paper cutout lettering, measurement and drawing must use the same fonts, padding, and rotations. Budget stable layout and maximum animated overhang separately, rather than giving every word an entire entrance margin of its own.

Judge the overall material at the actual playback size. Fine strokes in a close-up do not guarantee enough visual weight for the whole letter, and texture must not make the main text hard to read.

## Add Recreation Steps When There Is a Motion Reference

Play the complete reference range specified by the user to understand its rhythm. Use representative frames to identify layouts, and adjacent frames to examine entrances, holds, and rearrangement. With screenshots alone, analyze static features and describe any unverified motion as a design choice. A supplied reference does not require finding a different style to replace it.

Identify the few relationships that most strongly determine resemblance: letterform structure, primary/secondary proportions, alignment, color and material, reveal groups, and change triggers. Distinguish word, line-group, and whole-card treatments. Note where important treatments occur and how they should adapt to new text. Also examine ordinary cards with no animation or font change so that occasional featured moments do not become the default for every sentence.

Start with a local comparison using the same short text and a similar visible glyph height to establish the font and motion mechanism early. An immediate appearance, staggered letters, and drawn strokes may have similar final frames. Compare the moments before and after appearance and the hold state before implementing one. If the main mismatch is still in letterforms or timing, do not mask it with extra decoration.

Once the local treatment works, substitute the user's actual captions and review the complete segment. Preserve the reference's design relationships while adapting wording, speech timing, aspect ratio, and subject placement to the current content. Specific words, person coordinates, or timestamps from the reference must not become default conditions in a reusable template.

If the original font is unavailable or the target environment cannot produce an effect, explain the specific difference and choose an alternative that preserves the main characteristics. When scene compositing from the reference is outside the task, distinguish the scope of caption recreation from recreation of the entire image.

## Implement Editable, Reusable Captions

Create and bind templates through the caption-template capabilities supported by the current environment. Keep the template attached to real captions so it reads their actual text, timing, effective geometry, and available emphasis information through that host's contract. Do not substitute an ordinary MG overlay containing hardcoded text for a caption template.

Follow the protocol supplied by the current tools. Check time units and the distinction between card-local time and absolute timeline time: `caption_v1` cue/word bounds and `active.frame` are absolute timeline frames, while Remotion `useCurrentFrame()` is Card-local; Desktop's legacy caption context uses Card-relative seconds. Desktop caption-read Card/token times are integer microseconds, while frame queries and timing-edit fields use project frames. Do not pass those editing API values directly into renderer clocks. Read the host's authoring reference for the full shape and use the actual fps. A standalone preview without caption context may use sample text; a template bound to real captions must use actual input. Display text is already transformed in current `caption_v1` payloads; render supplied text without reapplying punctuation/case settings. Raw style-span offsets address `rawText`, not transformed text. Layout must measure the final displayed text without rewriting the source transcript.

Expose useful controls for fonts, colors, primary and secondary sizes, placement, and motion through supported renderer properties and native layout controls. Persist source, property definitions, values, and layout through the host's own workflow; do not assume they form one portable object or that every host can publish a catalog entry. Reuse one source across different sentences, varying it through parameters or explicit treatment choices rather than copying code for every card. Change parameters first when the user only wants a color adjustment; change the relevant source when the composition mechanism needs to change.

Explicit card settings, track settings, and template defaults may override one another according to the host's inheritance rules. If an edit appears to have no effect, inspect the template actually in use and the active overrides. Preserve manual emphasis, suppression, locks, and settings on captions outside the requested scope. Do not reset all captions to solve a local issue. Re-read captions after edits that can regroup Cards, rather than reusing stale Card IDs.

On Desktop, template selection inherits from caption item to track to Card. `template:null` explicitly renders ordinary captions; removing the local override restores inheritance, while omitting it in a merge preserves it. The local entry path references source without copying it, so keep its files available for playback and export. On Web/backend, `code:null` clears the scoped renderer to inherit the parent/preset. Do not transfer these reset operations between hosts.

A reusable style should have a complete default result without requiring its author to patch every card. Provide sensible layouts and fallbacks for new content, then allow the agent to tailor the treatment to a particular video. Preview and application should use the same rendering logic, but host parity still needs verification. Shortening an audition or starting halfway through must not turn the same card into a different composition.

## Review and Deliver on Real Captions

Check the target languages, aspect ratios, and runtime required by this delivery. Verify that source wording and word timings are preserved and that no words are missing or duplicated across the requested scope. Then inspect short phrases, long phrases, long words, emphasized sentences, and different backgrounds in the actual footage. Motion review includes word changes, card boundaries, rapid speech, maximum overhang, and backward scrubbing. Watch continuous playback to judge reading time and rhythm.

For a reusable style, also try different content to establish that the result does not depend on the authoring sample. Verify each requested language or aspect ratio. State what remains untested rather than expanding every single-video edit into an all-platform test campaign.

Read back and reapply the saved result when relevant to confirm that text, parameters, and bindings remain correct. Inspect the target output when export is required. Source validation, successful saving, geometric containment, and visual quality establish different things. Web playback does not establish Desktop or export results.

When revising, locate the relevant relationship before changing it:

| Feedback                                         | Check first                                                                                         |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Text is too small or long phrases are clipped    | Actual available area, glyph measurement, phrase wrapping, minimum font size, and animated overhang |
| Supporting text is squeezed out by the main word | Primary/secondary space allocation, sizes before and after the change, and duplicated spacing       |
| Motion feels harsh or jumps                      | Event continuity, interpolation starting states, future-word space reservation, and time bases      |
| The original character has been lost             | Changes to font pairing, spatial regions, tilt, material, or whole-card variation                   |
| Changes revert or fail when reused               | The bound version, saved properties, override relationships, and source-content changes             |

These are diagnostic directions, not fixed repair formulas. Change the level identified by the user's feedback, then revisit relevant short and long phrases and treatments that were already working. Keep a previous version available for comparison when changes are substantial. On delivery, briefly state what changed, where it can be adjusted, and which relevant checks remain incomplete.


### references/native-processing.md

# Native inputs for caption templates

For cutouts, text behind a presenter, depth, segmentation, landmarks, tracking, camera-follow or beat-driven captions, use native processing inputs. The live `edit_captions.json` parameter help lists the installed Flux runtime's supported types and uses. Only request admitted types. Flux owns source selection, model preparation, processing and cache reuse; author the visual response in the template and declare its inputs in the caption edit.

## Available result families

| Type                  | Use and current result at the declared ID                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `portrait-matte`      | Person cutout / captions behind a presenter: `matteImage`, `matteWidth`, `matteHeight`                                         |
| `smart-object-matte`  | Selected-object cutout: the same matte fields; requires a confirmed source-bound seed                                          |
| `depth-matte`         | Depth-aware layers: `depthImage`, `depthWidth`, `depthHeight`; packed relative depth, not alpha                                |
| `person-segmentation` | Person category masks: `analysisImage`, `maskRects`, observation dimensions/timestamp                                          |
| `hair-segmentation`   | Hair masks: the same probability-atlas fields                                                                                  |
| `object-tracking`     | Follow a selected object: `{rect}` in source UV, or `rect:null` when lost; requires a seed rectangle                           |
| `face-tracking`       | Fast face-follow graphics: `{faces}` with normalized bounds, confidence, trajectory ID and five named keypoints                |
| `face-analysis`       | Dense facial geometry: `{landmarks,matrices,width,height,timestamp}`                                                           |
| `pose-analysis`       | Pose-driven graphics: `{landmarks,worldLandmarks,width,height,timestamp}`                                                      |
| `hand-analysis`       | Hand-driven graphics: the same landmark fields plus `handedness`                                                               |
| `beauty-analysis`     | Appearance observations: nullable `faces`, each with `id` and 106 normalized `[x,y]` points; optional atlas data               |
| `body-analysis`       | Appearance observations: nullable `bodies`, each with `id` and 18 `[x,y,confidence]` points; optional atlas data               |
| `camera-motion`       | Scene-locked graphics: `{pose,observation}`; `pose.transform` maps a scene point's identity-frame UV to its current UV (below) |
| `beat-tracking`       | Beat-synchronized graphics: `null` or `{beats:[{beat,timestamp}]}` in integer microseconds of the consumer clock               |

Camera Motion's `pose.transform` `[a,b,c,d,e,f]` moves a scene point from its source UV on the identity frame (the first frame of the continuously analysed source range) to where it appears now: `u'=a*u+b*v+c`, `v'=d*u+e*v+f`. `translation` is only `(c,f)`, not the pan; map a point through the whole transform.

`landmarks` groups use `[x,y,z,visibility,presence]`; world landmarks use metres. Face matrices are column-major 4×4 metric camera transforms. Do not treat these as the five named keypoints from Face Tracking or the 106 points from Beauty.

## Caption templates: declare in edit_captions

For a custom caption treatment, author or revise project-owned source with the caption-template workflow. Bind it with one `edit_captions` call; declarations and source bindings travel together in `style.template.capabilities`. No `push_asset`, published catalog ID or user-provided example is required.

```json
{
  "action": "set_track_style",
  "json": "{\"trackId\":\"<caption-track-id>\",\"revision\":\"<read_captions revision>\",\"mode\":\"merge\",\"style\":{\"template\":{\"path\":\"/absolute/project/workspace/caption.jsx\",\"runtime\":\"remotion\",\"capabilities\":[{\"id\":\"portrait\",\"type\":\"portrait-matte\"}]}}}"
}
```

Use `set_card_style` only for an intentional Card exception; item-wide `style` applies the same binding to all captions. Caption declarations accept `{id,type,trackId?,enabled?,selection?}` without `condition`. Omitted `enabled` means true. Omit the capability's `trackId` for automatic original-media selection across visible source tracks; an explicit value selects a media Track, not the caption Track identified by the outer `trackId`. The usual unambiguous ID prefixes returned by tools are accepted and resolved before persistence. Each declaration resolves independently. Captions still receive actual words/timings through `caption_v1` or HTML's caption properties.

A declaration requests an input; authored source consumes it to produce the visual treatment. For text behind a presenter, draw the actual caption into an owned Canvas, then erase only the current portrait's alpha. Declaring `portrait-matte` alone does not restyle ordinary captions. The Agent authors this source as part of fulfilling the request; it must not ask the user to provide implementation code.

```js
function erasePortrait(context, portrait) {
  const matrix = portrait?.sourceToViewport;
  const crop = portrait?.sourceCrop;
  if (
    !portrait?.matteImage ||
    !Array.isArray(matrix) ||
    matrix.length !== 6 ||
    !matrix.every(Number.isFinite) ||
    !Array.isArray(crop) ||
    crop.length !== 4 ||
    !crop.every(Number.isFinite)
  )
    return;
  context.save();
  context.globalAlpha = 1;
  context.globalCompositeOperation = "destination-out";
  context.setTransform(...matrix);
  context.beginPath();
  context.rect(crop[0], crop[1], crop[2] - crop[0], crop[3] - crop[1]);
  context.clip();
  context.drawImage(portrait.matteImage, 0, 0, 1, 1);
  context.restore();
}
```

Call this after drawing each frame's text, using `item.portrait` in Remotion or `ctx.portrait` in HTML. When its image is unavailable, the current text remains in front. An owned inverse CSS mask can preserve a DOM text layout instead. Keep any derived Canvas/mask/texture under the controller's normal disposal; never mutate borrowed native image elements.

To cancel a template at the target scope, use `style:{template:null}`. To keep its typography and only disable analysis, preserve the binding and set that declaration's `enabled:false`; source must render its unavailable-input fallback. Re-enable it or reapply the binding to reuse completed cached results. Absent `template` inherits from the parent; `template:null` stops inheritance, and an omitted field in a merge preserves the old override. The template, including all declarations, inherits atomically Item → Track → Card.

## Source mapping, image formats and selections

Every non-audio MG/caption input also supplies nullable `sourceItemId`, `sourceTimestamp`, `sourceCrop` and `sourceToViewport`. The timestamp is microseconds in the original source; trim, speed, cuts and seeking are resolved by Flux. `sourceToViewport:[a,b,c,d,e,f]` maps complete oriented source UV to local viewport pixels as `(a*u+c*v+e,b*u+d*v+f)`. Clip to `sourceCrop:[left,top,right,bottom]`; do not stretch a matte directly into a caption box. Remotion's local viewport is `item.width` × `item.height`, which may differ from `useVideoConfig()` composition dimensions. The native mapping accounts for source/Card affine placement and crop, not arbitrary preceding warps or other composited Items.

Matte images contain premultiplied white with foreground alpha, including a successful all-zero mask. Depth images are opaque packed data: R is the high byte and G the low byte of 16-bit relative depth. Segmentation uses an opaque probability atlas: each `maskRects` entry identifies a category plane in pixel coordinates; its red channel is probability. Using opaque depth/atlas alpha as a subject mask would erase the whole caption.

Image handles are valid for the current invocation only. Read the fresh image/mapping on every frame, never persist handles or reuse a previous sample when missing. `null` observations mean unavailable; empty arrays or a zero mask can be successful analysis. While native preparation is pending, Preview can hold its last complete composition; once a missing result is confirmed, authored fallback must be deterministic. Completion invalidates frames automatically. Capture/export wait for required processing and report required-result failures; Preview fallback is not export-success evidence.

Object Tracking selection is `{rect:{x,y,width,height},timestamp,contentSha256}`; rectangle coordinates are normalized to the full oriented source and timestamp is source microseconds. Smart Object selection retains `{id,itemId,assetId,contentSha256,sourceIn,timestamp,point,points?}` from the confirmed source seed; points use normalized `x,y` and optional `positive,step`. Preserve the exact returned source IDs, hash and seed after source inspection/selection; never invent them. Smart Object remains bound to that source Item, even if another Item reuses its Asset. A missing or mismatched seed is unavailable/rejected, not permission to choose an arbitrary object. Explicit source selection with no compatible active media never falls back to another Track.

## Verify the actual caption treatment

Read representative short/long Cards over real footage. Inspect generation/progress and the saved effective template; a successfully accepted declaration does not prove analysis or pixels. Preview current words, Card boundaries, source cuts, crop and backward seeks. Check missing-input fallback, disable/re-enable, `template:null` cancellation and save/reopen. Keep unrelated overrides and locks. Preview fallback does not prove an export succeeded.


---

## visual-analysis

---
name: visual-analysis
description: |
  Analyze or summarize a video scene by scene from frames and its transcript, find visual changes and verify edits (视频拆解/镜头分析/画面对比) in a ChatCut project. Use even when ChatCut is unnamed. Not for single-image analysis or unsupported claims about unseen frames.
user-invocable: true
---

# Visual Analysis

Use this skill when visual evidence decides the answer: understanding a whole
video, breaking down a reference, verifying an edit, comparing before/after
states, finding a visual change, or checking layout and animation.

Choose the amount of analysis from the user's question. For a whole-video or
granular scene breakdown, read
[Scene-by-scene analysis](references/scene-breakdown.md). It pairs inspected
frames with each scene's timestamped speech and offers optional JSON. For a focused check,
use the inspection and narrowing guidance below; no full-video report or user
mode selection is required. Both paths use the current host's inspection tools.

## Complete the study with its speech

A whole-video study includes what its speech means alongside what is visible.
Reuse the source's existing transcript, including accepted corrections. An empty
preview while transcription is pending does not establish silence.

While recognition runs, inspect frames, then use `track_progress` for the same
asset's transcription. Follow the host's wait or automatic-follow-up contract:
continue a bounded nonterminal wait as directed, or yield after a confirmed
follow-up registration and resume the study when it returns. Keep the original
request active; a progress update is not the finished study. Read the resulting
timestamped words and reconcile them with the visuals before delivering the
analysis, without asking the user to request it again.

If needed speech has no transcript or recognition failed, load the transcription
skill from the current host's catalog and follow its start/recovery guidance,
honoring upload and account choices.
Preserve existing jobs and accepted text. If recovery is blocked, state the
specific blocker and the limits of any partial findings. A visual-only request or
footage without relevant speech needs no recognition; music, tone and sound-effect
claims still require listening evidence. On Desktop, `preview_timeline` with
`views:["sound"]` is that evidence for a timeline: it measures a native render,
per track and for the mix, and saves each as a WAV.

## Time Coordinates

Keep the two time domains separate:

- `preview_timeline` with `views:["viewer"]` uses **timeline frame numbers**. Its result reports the actual rendered frame, timeline FPS, and timeline time; the image is returned inline. Exact frames must be before `durationInFrames` and, when a range is supplied, inside `[fromFrame,toFrame)`. `fromFrame` is valid; `toFrame` and `durationInFrames` are exclusive boundaries and are rejected instead of silently moving to another frame.
- `inspect_asset` uses `sourceTimes`, which are integer microseconds in the **original source asset**. They do not include timeline placement, source trim, or playback rate. Trust the returned `sourceTime` for each image.
- Never describe an asset source timestamp as a timeline timestamp. To relate a placed clip to its source, read that item's timeline start, source-start offset, playback rate, and timeline FPS first.
- For baked-in hard cuts, use `detect_scene_cuts` on a placed video item. It returns exact timeline cut frames and source timestamps; review uncertain boundaries using adjacent frames before splitting. Sparse visual sampling alone cannot establish the exact edit frame.

## Tools

### Timeline Composition

Call `preview_timeline` with `views:["viewer"]` to inspect the composed viewer output, including crops, overlays, captions, effects, and motion graphics. On Web, effects or transitions applied directly to a Motion Graphic item are omitted from viewer capture. Request only the frames needed for the current comparison.

### Timeline Sound And Motion (Desktop)

A placed item's range says where it sits, not when its sound starts: a sound file can open with silence, a ducked track is quieter than its gain, and sampled frames skip whatever happens between them.

- `views:["sound"]` renders the range and reports, per track and for the mix, when sound starts and stops and at what level (timeline frames, dBFS), plus mix loudness, peak and silent stretches. Each track is measured as it contributes to the mix.
- `views:["clip"]` renders the range as a small video with sound and lists every frame that is black or changes sharply, which sparse viewer samples can miss.

Both return file paths for closer analysis and neither is a user export. Sound and picture share one frame axis, so sync is the difference between a sound's start and the picture change it belongs to.

### Original Asset

Call `inspect_asset` with one video asset as `assetId` and either:

- `sourceFrameCount` for a coarse overview across the original asset, optionally inside a source `range`.
- `sourceTimes` for exact source-media moments after narrowing.

To choose footage from many clips, pass project asset IDs, local files that are not imported, or whole folders as `sources` instead of `assetId`. Without frame parameters it lists each clip's duration, size, frame rate, color transfer and creation time, which is enough to group by shoot day before looking. Then request `sourceFrameCount: 1` for one mid-clip frame each, and give the candidates their own `{source, range}` with a higher `sourceFrameCount` to pick in-points. Pass `autoLevels: true` when log or dark footage is unreadable; it is a viewing aid, not the source color.

When the user describes footage from memory (an event, a trip, a person) instead of naming files, first ask for whatever narrows it most and is not already given: roughly when, which device, who appears, or which folder. Narrow by folder names and time, reading both the capture time from media tags and the file's modified time shown where tags are missing; both are approximate because copies and exports change them. Do not filter by a remembered duration, resolution or file name, which people often misremember. Survey the remaining candidates with `sources` and frames, widening the time window instead of repeating the same filter. After two rounds without a match, say what was checked and ask the user to upload or drag in the file.

Use `transcriptRanges` separately to read the existing transcript's words for a visual moment or scene. Its `start` and exclusive `end` are also source microseconds. Do not use `inspect_asset` to claim what a placed timeline composition looks like.

## Footage Quality

- For clearer, sharper, or higher-quality footage, separate visible color, lighting, noise, and softness from source dimensions, timeline scaling/crop, and preview/contact-sheet resizing. Canvas or sheet dimensions do not establish original camera resolution.
- When this distinction changes the edit or a resolution-limit claim, read source dimensions with `inspect_asset` and compare matching source/timeline moments at a useful scale. Requesting one frame can reduce sheet downscaling; source previews and single-frame previews may still be resized.
- Base claims about available enhancement tools or unrecoverable detail on verified capabilities and source evidence. Do not conclude that nothing can help from a montage alone; a narrow clarification can establish which quality improvement the user wants.

## Narrowing A Change

Use coarse-to-fine sampling instead of requesting every frame:

1. Establish one frame before and one frame after the suspected change.
2. Sample 3-7 evenly spaced moments inside that interval.
3. Find the adjacent pair that brackets the first visible difference.
4. Repeat within that smaller interval until the boundary is exact enough; for timeline animation, stop at adjacent timeline frames when exact onset matters.
5. Inspect the full frames once before cropping. Then use the same crop rectangle on every comparison image to isolate the changing region without losing temporal alignment.

For a source asset, repeat the same process with `sourceTimes`. For a timeline, repeat it with frame numbers. Do not mix the coordinates during narrowing.

## Straightening across shots

A clip can contain different camera angles. Choose a reliable level reference
for each affected shot; a doorway viewed in perspective is not enough to infer
camera roll. Apply one rotation to the whole clip only when it suits all shots;
otherwise limit the correction to the intended shot or range and preserve the
others. If the intended reference is unclear, clarify that choice before editing.

Compare matching timeline frames before and after the correction, including
shots that should stay unchanged. Check level, framing and cropped edges together.
Await the edit before requesting its preview, and inspect fresh pixels after an
undo too. Report straightening or restoration only to the extent those frames
verify it.

## Labeled Contact Sheets

`inspect_asset` already returns requested source frames as one labeled inline image and does not write them into the workspace. Use the bundled helper only when the images already exist as workspace files. It preserves argument order and burns labels into the result:

```bash
node .claude/skills/visual-analysis/scripts/concat-images.mjs \
  --output visual-analysis/timeline-change.jpg \
  --columns 3 \
  --caption "frame 120 | timeline 4.000s" \
  --caption "frame 123 | timeline 4.100s" \
  --caption "frame 126 | timeline 4.200s" \
  timeline-frames/frame-120.jpg \
  timeline-frames/frame-123.jpg \
  timeline-frames/frame-126.jpg
```

For a shared spatial region, pass ImageMagick crop geometry in pixels:

```bash
node .claude/skills/visual-analysis/scripts/concat-images.mjs \
  --output visual-analysis/title-region.jpg \
  --crop 900x420+510+120 \
  --caption "source 1250ms" \
  --caption "source 1500ms" \
  asset-frames/source-1250ms.jpg \
  asset-frames/source-1500ms.jpg
```

Options:

- `--output <path>` is required and must end in `.jpg`, `.jpeg`, `.png`, or `.webp`.
- `--columns <1-9>` controls the grid; the default is approximately square.
- `--caption <text>` repeats once per input. If omitted, each tile uses its filename.
- `--crop <WIDTHxHEIGHT+X+Y>` applies the same pixel crop to every input.
- `--tile-width <pixels>` limits each tile width; default `720`.

Read the helper's JSON result, then use `Read` on its `outputPath`. Successful execution alone is not visual verification; inspect the resulting pixels before making a visual claim.

## Rules

- Label every comparison with the returned timeline frame/time or source-asset time. Do not rely on file order alone.
- Keep chronological order left-to-right, then top-to-bottom.
- Build a contact sheet for comparison; inspect a matching individual frame at a useful scale when small details matter.
- Render fresh evidence after an edit. Old workspace images prove the old state only.
- Temporary analysis files are not project assets. Use `push_asset` only when the user asks to keep or use one in the project.


### references/scene-breakdown.md

# Scene-by-scene analysis

Use this for understanding a video, studying a reference, or producing a granular
scene/shot breakdown. Keep a focused visual check focused; a subtitle or transition
question need not generate a report about the whole video.

## Establish the subject and evidence

Resolve the actual source or composed timeline, requested range and useful outcome.
Reuse readable media, available source transcripts and frames. Analyzing a local
file does not require placing it on a timeline or uploading it. For a URL, use an
available acquisition route; a thumbnail, page description or successful import
alone does not establish its content. Report inaccessible media as a source gap.

Read duration and the relevant clock before assigning times. Original footage
uses source time; a composed edit uses its timeline clock. Follow the entrypoint's
host-specific field names and units. Keep placement, trim and rate mappings when
relating the two. The same numeric value can mean different moments on those
clocks.

## Inspect at the level the question needs

Begin with a bounded overview spanning the selected range, including its opening
and closing content. Use the current host's source-frame or timeline-viewer tools;
batch useful samples and divide long videos into meaningful ranges. Chapters,
transcripts and detected changes can locate candidates, but they do not prove
that the relevant visuals were inspected.

Expand around consequential changes: a new shot, a changed software screen,
prompt or setting, an inserted example, an action's start/result, or a transition.
Inspect ordered before/during/after moments when motion matters. Read small text
from a useful full-size frame or crop. A few overview images cannot establish
every cut or a frame-exact boundary; use the available cut/adjacent-frame route
when that precision changes the answer. Do not inspect every frame by ritual.

## Read speech from the ChatCut transcript

Resolve needed speech using the [study completion guidance](../SKILL.md#complete-the-study-with-its-speech).
Read each scene's timestamped words through the host's transcript field or view,
and put the words actually spoken in that interval into the scene's `audio`.
Use the transcript of the media's own speech; a translated or reworded caption
track does not record what was said. Reuse accepted text rather than transcribing
it again. Distinguish a completed result with no recognized words from pending,
failed or unreadable speech; none of those alone proves the source has no speech.

Keep the transcript's words, including uncertain or misrecognised terms. When
on-screen text shows the intended spelling, note the correction instead of
silently rewriting the quote. A sentence can cross a visual cut; assign its words
to the scene where they are spoken without inventing a word boundary. Summarise
only when the user asks for less detail, and label the summary as one.

Listen to the audio only for tone, music, sound effects or synchronization, when
the question depends on them. For a Desktop timeline, `preview_timeline` with
`views:["sound"]` gives measured levels and timings and the rendered audio files.
Without that listening, say so and do not invent acoustic descriptions. A
transcript's music tag is evidence of the tag, not a listening result.

## Describe meaningful scenes

Let visible content and the user's purpose determine segmentation. Separate
material shot/state changes; retain a coherent continuing action across transcript
sentences. A tutorial chapter can contain a presenter, a request, a software
operation and its output—those are different observations when they matter.
Group an unresolved rapid montage explicitly rather than guessing its cuts.
There is no target scene count or fixed sampling density.

For each useful interval capture:

- Start/end on the declared clock, at the supported precision.
- Visible subjects, setting, layout, text, action and camera/graphic movement.
- The transcript words spoken in the interval, plus any tone, music or sound
  effects actually listened for.
- Framing or shot type, and the scene's role in the video when useful.

Prefer specific observations to a repeated generic presenter description. For a
software demonstration, inspect the important screen, selected inputs, readable
settings and resulting state. Keep a creator's request separate from its result.
An output does not reveal its hidden prompt or internal production algorithm.

Keep illegible text, inferred settings and unverified claims uncertain. Reconcile
material disagreements between narration, visible controls and results. Current
documentation can explain a tool but cannot prove the creator used it for this
clip. Recovering the full production method or creating a new video continues in
the corresponding workflow; a scene list alone does not complete either task.

## Return useful prose or structured scenes

Use a concise narrative/table for an ordinary question. When the user or a
downstream workflow needs JSON, the following scene fields retain the useful
granularity of Higgsfield's exposed Video Analysis results without requiring that
provider, its queue or its private prompt:

```json
{
  "time_domain": "source",
  "analyzed_range": { "start_seconds": 0, "end_seconds": 4 },
  "scenes": [
    {
      "scene_number": 1,
      "timestamp_start": "00:00:00.000",
      "timestamp_end": "00:00:04.000",
      "visual": "A close view shows a cup on a table; a title enters above it.",
      "audio": "\"Here is the new cup.\" Music and effects not listened to.",
      "shot_type": "Close-Up",
      "label": "Product introduction"
    }
  ],
  "evidence": {
    "timing_precision": "estimated from sampled frames",
    "audio_basis": "chatcut_transcript",
    "coverage": "Sampled frames and transcript words across this selected range."
  }
}
```

This is an illustrative shape, not an observation of a supplied video or a claim
about a supplied video. The seven scene keys are `scene_number`,
`timestamp_start`, `timestamp_end`, `visual`, `audio`, `shot_type` and `label`.
Keep source/asset identity, evidence locators, precision and gaps alongside the
scenes when needed. Choose useful labels for the actual content; advertising
categories should not force a tutorial or film into a marketing interpretation.

Check chronological intervals against the actual duration and clock, including
the tail. Internally continuous times can still drift from the source. Cite the
actual frames/ranges supporting important claims. State partial coverage rather
than stretching an uninspected final scene. A completed provider job, more scenes,
valid JSON or distinct wording does not establish correct analysis.


---

## recreate-a-video

---
name: recreate-a-video
description: |
  Recreate reference style and pacing with your content in ChatCut (视频复刻).
user-invocable: true
---

# Recreate a Video

Use the existing **Recreate a Video** account Workflow Skill to study a reference and apply its visual language to the user’s content. The reference and the user’s footage have distinct roles; preserve the requested scope.
This entry exposes the catalog workflow under the same name; the account package
owns its instructions and references.

With working ChatCut tools, load the current workflow through `manage_skill`:

1. Reuse an explicitly attached or already loaded version. Otherwise list with
   `source: "preset"` and `query: "Recreate a Video"`.
2. Get the returned ID for **Recreate a Video**. Choose the exact catalog name,
   not a similarly named workflow or Beta variant unless the user chose it.
3. Read the returned `SKILL.md` and the references needed for this task, then
   carry out the original request. Catalog display names identify the workflow;
   a package’s internal frontmatter name may differ or be shared by another
   workflow. Do not select by that internal name.

Use the catalog package for this turn without forking, creating an account copy
or installing another native Skill. Reuse supplied assets and settled project,
style and output choices. Honor the user’s final tool choice and existing
account, upload and quote/approval requirements. If the workflow or a required
tool is unavailable, report that specific gap and follow the supported recovery
route; do not substitute an unrelated workflow or claim a completed video.


---

## viral-video-cloner

---
name: viral-video-cloner
description: |
  Clone reference motion; swap people/products in ChatCut (爆款复刻/换人).
user-invocable: true
---

# Viral Video Cloner

Use the existing **Viral Video Cloner** account Workflow Skill for a reference-led remake, object replacement or motion transfer. Let its current instructions and available tools determine the production route.
This entry exposes the catalog workflow under the same name; the account package
owns its instructions and references.

With working ChatCut tools, load the current workflow through `manage_skill`:

1. Reuse an explicitly attached or already loaded version. Otherwise list with
   `source: "preset"` and `query: "Viral Video Cloner"`.
2. Get the returned ID for **Viral Video Cloner**. Choose the exact catalog name,
   not a similarly named workflow or Beta variant unless the user chose it.
3. Read the returned `SKILL.md` and the references needed for this task, then
   carry out the original request. Catalog display names identify the workflow;
   a package’s internal frontmatter name may differ or be shared by another
   workflow. Do not select by that internal name.

Use the catalog package for this turn without forking, creating an account copy
or installing another native Skill. Reuse supplied assets and settled project,
style and output choices. Honor the user’s final tool choice and existing
account, upload and quote/approval requirements. If the workflow or a required
tool is unavailable, report that specific gap and follow the supported recovery
route; do not substitute an unrelated workflow or claim a completed video. When
`detect_people` or `submit_video_remake` fails, times out, or produces imperfect
face/person results, do not fall back to writing ad-hoc local C++, Python, or
ffmpeg face-tracking, face-swap, or face-compositing scripts; stop and report
the concrete blocker or affected segments clearly to the user instead.
