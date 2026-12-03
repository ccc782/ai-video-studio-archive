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
