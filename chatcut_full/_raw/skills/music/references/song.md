# Vocal-song reference

Use this reference after the user has explicitly chosen a sung song, vocals,
lyrics-to-song, a theme song with words, or vocal music for an MV.

## Capability Boundary

`submit_music` song mode creates a new vocal recording. Read the
[provider and route facts](provider-facts.md) for native editing capabilities,
the current tool's fields, account restrictions and timing limits. Use timeline
tools for placement, trimming, fades, looping and sync work.

## Song Workflow

1. Resolve lyrics before spending credits:
   - preserve user-supplied lyrics as-is unless the user asks for a rewrite;
   - when the user asks to write a song without lyrics, draft a compact original
     structure (`[Verse]`, `[Chorus]`, optional `[Bridge]`) from the brief.
     For an external host, include the lyrics in the quoted scope so payment
     approval can cover the resolved song. In the built-in or managed ACP Agent,
     preserve existing music authorization without another payment prompt.
     Pause for separate lyric review only when requested or when
     a consequential choice remains unresolved.
2. Decide only the creative details that materially affect the result:
   language, genre or mood, tempo, instrumentation, arrangement, singing style,
   and optional vocal gender. Use stated choices; do not imitate a named living
   artist.
3. Write a concise music direction in `prompt`, keeping the actual lyrics in
   `lyrics` and never duplicating them in `prompt`.
4. Call `submit_music` with `generationType:"song"`, `lyrics`, optional
   `prompt`, optional `gender`, and a descriptive `name`.
5. Unless the user asked only to queue the job, call `track_progress` with
   `target:"generation"`, `action:"wait"`, and the returned `jobId`. Follow the
   host tool's wait contract: end the turn normally when automatic follow-up is
   registered, then continue after notification; otherwise await the terminal result.
6. Report the completed audio asset. If the user asked for an edit, place,
   trim, fade, or sync it with timeline tools; otherwise leave it available for
   a later MV workflow.

## Song Input

- `lyrics` — required, non-empty lyrics, including optional structure markers;
- `prompt` — optional music/vocal direction such as genre, mood, tempo,
  instrumentation, arrangement, and singing style;
- `gender` — optional `female` or `male` preference, only when relevant to the
  user's request;
- `name` — optional descriptive asset name.

The [new-music input table](provider-facts.md#new-music-through-chatcut) owns
the field ceilings and mode constraints.

Good direction combines:

- genre or instrumentation: "indie pop with acoustic guitar and strings";
- energy and mood: "intimate verses, hopeful and expansive chorus";
- vocal delivery: "clear warm vocal, restrained in the verse, stronger in the chorus";
- tempo or role: "mid-tempo theme song for a cinematic MV".

Keep `[Verse]`, `[Chorus]`, and `[Bridge]` markers in `lyrics` when they help
the model understand song structure.

## Song Guardrails

- Infer backing music from its role; use the song path for requested vocals or
  lyrics. Ask only when that distinction materially affects the user's goal.
- Do not call this path to remix, clean up, separate, or replace an existing
  copyrighted recording. The result is a new original asset.
- Do not copy lyrics from a named song when the user has not supplied them;
  offer original lyrics or ask the user to provide lyrics they are authorized to
  use.
- Submit one song job by default. Do not create several variants in parallel
  unless the user explicitly asks for that.
- Do not promise exact lyric timing, beat alignment, or automatic MV assembly.
