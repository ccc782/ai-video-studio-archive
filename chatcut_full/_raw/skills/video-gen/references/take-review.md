# Take review

Review every generated take before spending again, fix what an input causes, and cut the best shots together.

## Drafts and takes

- Draft at 480p. One draft checks a new or changed prompt; once it holds, run two to four takes of the same prompt so every shot has alternatives.
- Seedance 2.5 drafts and finals: the model file's "480p Drafts and 1080p/4K Finals".

## Review

- Watch every take to the end with sound: place it on a scratch timeline and use `preview_timeline` with `views: ["clip", "sound"]`. Where `preview_timeline` has no sound or clip view, check exact frames and the transcript, and tell the user what you could not hear. The transcript (`inspect_asset`) catches unrequested speech. For each shot, compare against the locked references: face and outfit, one product with the right shape and label, prop states, light.
- Listen to the takes together to check whether the voices actually match.
- **The same defect in every take comes from an input.** Fix that prompt line or reference; more takes will not help. Check the references first: a detail on a reference wins over the prompt.
- Change one thing per attempt and carry everything that works word for word ([Seedance prompt writer](seedance-prompt-writer.md), "One change per attempt").

| You see                                                                           | Usually caused by                                                            | Fix                                                                                                                                                  |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glowing teeth, plastic skin, an odd tint                                          | An exaggerated word ("very white teeth"), or a blown-out or tinted reference | Name the exact target; correct the reference                                                                                                         |
| A mechanism done wrong (a flip-top cap unscrewed)                                 | The movement is not written                                                  | Spell out the physical movement and what stays attached                                                                                              |
| An orientation error that survives rewording (a steering wheel on the wrong side) | The reference shows it                                                       | Fix the reference image                                                                                                                              |
| A second copy of a product                                                        | A multi-view sheet read as several objects                                   | Say in its reference line that it is one object shown from several angles                                                                            |
| An object from the plate instead of its own reference                             | The plate contains that object                                               | Regenerate the plate without it                                                                                                                      |
| Flat or overplayed faces                                                          | Emotion described instead of a task                                          | Add an acting task ([acting](acting.md))                                                                                                             |
| Speech or sound nobody asked for                                                  | Generated audio                                                              | Hear it before the cut; mute or replace that stretch                                                                                                 |
| Garbled small text in a good take                                                 | Generated lettering                                                          | Fix one frame and attach it bound to its seconds ([Seedance prompt writer](seedance-prompt-writer.md), "Fixing one element"); not yet run in ChatCut |

## Select and cut

- Takes of one segment follow the same timed shots, so the same seconds line up across takes. Take the best moment of each shot and cut them together on the timeline, cutting on action. A movement that continues across an angle change carries the eye through the cut.
- **An insert clip** when one moment needs special treatment, like a fall in slow motion or a close-up of a phone call. Generate it separately and cut it into the scene. When a scene works except for one moment, fix that moment with an insert instead of regenerating the whole scene: fix the frame where it goes wrong with an image edit that keeps its framing, light and texture, then generate only that span from the fixed frame (as its first frame, or bound to its seconds) and cut it in.
- Check every cut: face, outfit, prop states, light, screen direction.
- Render finals only for the drafts the cut uses, then recheck the cut points. A final renders the whole take, so every take the cut uses needs its own final. Draft-to-final rendering has not been run in ChatCut yet.

## Sources

- Insert clips: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 5. Generating only the wrong span from a fixed frame: the tutorial (1BzzdY-nK9A) 13:28 fixes a frame and feeds it back; ChatCut production 2026-11-18 fixed two wrong shots this way instead of rerunning their segment. Listening to takes together for matching voices: the short-drama tutorial, 10:20.
- Tutorial (YouTube 1BzzdY-nK9A): 07:34 a blown-out forehead turned plastic; 10:16 glowing teeth in both batches came from "very white teeth" in the prompt; 12:33–13:00 the flip-top cap; 13:28 a frame fixed in Seedream and attached as a reference; 14:39 and 21:23 the same shots in every take, the best of each cut together from different batches; 16:37 describe how the character feels; 17:03 continue the brushstroke across two angles; 19:41–20:08 the steering wheel fixed on the reference.
- Take count: the tutorial compares batches (10:16 "both batches"); the Santiago course runs four takes.
- The Santiago short-film course 09:38–09:47 and 11:41–12:15: the same prompt run four times; when all four share a defect the prompt changes, otherwise shots are harvested.
- Seedance prompt writer (this skill's copy): "When v2v fails", "One change per attempt", "Fixing one element".
- ChatCut production 2026-11-15: the second tube and the plate's towel; an unrequested Korean word in the first draft's audio, found in its transcript; the cut checked with the sound view; review by exact frames; the 36-second cut from three segments.
