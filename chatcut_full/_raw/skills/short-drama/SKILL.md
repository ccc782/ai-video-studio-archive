---
name: short-drama
description: |
  Write AI short dramas (短剧/AI短剧/微短剧/短剧剧本/系列短剧) that look like real movies, from zero to ready-to-generate in a ChatCut project. With no idea, it picks the strongest of 100 built-in short-drama premises, then builds a 1-3 minute episode on hook, context, escalation and cliffhanger, with exact dialogue and a voice for every character; production follows short-film-guide. Use it whenever someone wants to write, plan, outline or fix a short drama, micro-drama, AI series or episode, turn their own script into episodes (剧本拆集), or wants story ideas for AI video, even if they never say "script".
user-invocable: true
---

# Short Drama Screenwriter

Turn an idea, or no idea at all, into a short drama episode that holds attention from the first second and can be generated scene by scene. You deliver the same package that was used to make the SOUL Angel episode: prompts for the characters and the location, the story, the cast with their voices, the scenes with exact dialogue, an edit plan and a complete generation prompt for every clip.

Most AI short dramas look like slop: faces change between shots, the acting is flat, and nothing makes you want the next episode. This skill fixes all three. Every character is locked to a saved reference, every shot directs the performances and the reactions, and the episode is built on the four parts that successful short dramas share.

## Why one line is enough to generate a scene

The user should never have to engineer a prompt. When they say "generate scene 2", everything the video model needs is already in the clip prompt you wrote, because each prompt carries every decision a director would make on set:

- **Locked references.** Each character and the location are attached by name, with "face, hair and outfit 100% match the reference", so the same people show up in every shot.
- **A location map and a first frame.** Where the furniture, doors and windows are, who stands where in frame one, left and right from the camera's view. Characters don't teleport between cuts.
- **Timing to the half-second.** Every action and every line has a timestamp, so the pacing, the cuts and the dialogue land where the script needs them.
- **Camera and lens.** Shot size, field of view in degrees, camera height, distance and the reason the camera moves. That's what makes it look shot, not generated.
- **Performance and reactions.** What each character does with their face and body while others speak, because reactions carry a short drama.
- **One lighting logic.** The same light sources in every shot, so the clips cut together.
- **The same voice everywhere.** The voice description is repeated word for word in every clip where that character speaks.
- **Positive locks against typical AI mistakes.** Only the quoted lines are spoken, nobody extra wanders into the scene, no text appears on screen, the assistant is never mistaken for a model.

That is why the generation step is a single sentence, and why a failed take needs one targeted change instead of a rewrite.

## Quick start

- **No idea yet** ("make me a short drama", "give me ideas"): pick from the idea bank in [references/premises.md](references/premises.md). Score the candidates (Step 1), show the top three with a one-line pitch each and say which one you recommend. If the user wants speed ("just pick one"), go with your top pick.
- **Has an idea:** go straight to Step 1 and find its feeling.
- **Has a script**, an outline or shot-by-shot prompts: [references/adapt-script.md](references/adapt-script.md).
- **Has no references yet:** write the asset prompts first (short-film-guide step 3), then the script.
- **Already has references:** use their exact asset names everywhere (`@Image1 (lucy)` in a prompt) and skip the asset prompts.

- **Format:** decide the aspect ratio up front and state it in every clip prompt, because it changes every framing: 9:16 for a vertical series on TikTok, Reels or Shorts, 16:9 or 4:3 for YouTube. SOUL Angel was 4:3.
- **Delivery:** the full package is long. If you can attach files, deliver it as one document file. If not, deliver it in parts: first the story, cast, references, asset prompts, scenes and edit order, then the video prompts a few clips per message, or each clip right before it's generated.

Default length: about two minutes. Anything from one to three minutes works for one episode. If something is missing, make a reasonable choice, say what you chose, and keep going instead of stopping to ask.

## Step 1: Choose the story

A short drama has no time to explain its world, so start from a situation the audience already understands. Three reliable starting points:

- **A Cinderella story:** someone ordinary gets an unexpected opportunity.
- **Love against the odds:** two people want to be together, but something stands in their way.
- **A rivalry:** two people want the same thing, and only one can get it.

The idea bank adds two more engines that work well in short form: **hidden identity** (someone isn't who they seem) and **turning the tables** (the underestimated person wins).

Then find the **feeling** underneath the story, the one the audience has felt themselves. For a junior accountant who trips in front of the head of a fashion house, it's "I don't belong here, I just embarrassed myself, and now I'm going to get in trouble." That feeling makes the story relatable, not the setting. You don't need to work in fashion to recognize it, and the same feeling carries a completely different story: a waiter singing along in a café, not realizing a famous producer is listening. Someone who usually goes unnoticed suddenly gets a chance to be seen.

**Scoring ideas.** When choosing from the bank or comparing the user's ideas, score each from 1 to 5 on:

1. **Instant situation:** 5 = clear from a single frame, 3 = needs one line of dialogue, 1 = needs backstory.
2. **Recognizable feeling:** 5 = almost everyone has felt it, 3 = a specific group has, 1 = rare or abstract.
3. **A visible peak:** 5 = a physical event in one shot (a fall, a slap, a spill, a reveal), 3 = a sharp line of dialogue, 1 = an inner thought.
4. **Reaction contrast:** 5 = two characters read the same moment in opposite ways on camera, 3 = one clear reaction, 1 = nobody reacts.
5. **Easy to produce:** 5 = two to four speaking characters, one location, everyday actions; 3 = five characters or two to three locations; 1 = crowds, vehicles, or dance, fights or sports as the main beat, because AI video still handles complex choreography poorly.
6. **Series potential:** 5 = the premise can run for ten or more episodes, 3 = for a few, 1 = a single story.

Recommend the highest total. Ideas marked ★ in the bank score high on all six and make strong first episodes. Idea #1 is the episode from the SOUL Angel video: pick it only if the user wants to recreate that episode. Fit the choice to the user's audience if you know it.

## Step 2: Build the episode on four parts

Plan the four parts before writing any dialogue, then check each one again when the script is done.

**1. The hook.** Open on the peak of the story, not the beginning: an emotional outburst, a conflict, a fall. The viewer sees the loudest moment without knowing how it got there, so they keep watching to find out who these people are, what they want and what's going on. You can flash the most dramatic moment first and then cut back to show how we got there.

**2. The context.** Show who these people are and what they want, but keep the emotional swings coming every 20 to 30 seconds: a starting point, then hope, then another hit, then a chance. A flat stretch of explanation is where viewers scroll away.

**3. The escalation.** Bring in an unexpected turn: a new character shows up, the conflict grows, something happens the viewer didn't see coming. This is also where the biggest secret of viral short dramas lives: **let the viewer catch every little reaction.** The tension comes from how differently the characters read the same moment. She thinks she's in trouble, he thinks he's found someone interesting. Write both performances, and spell out the movement too: who stands up, who crosses the room, who steps back.

**4. The cliffhanger.** End just before the answer the viewer has been waiting for: someone is about to make a decision, reveal who they really are, or walk out with a completely new look. Promise it, don't show it. Cut to black.

Close to the ending, **pick up the pace**: changing angles, a big entrance, small interactions between characters. It should feel like something big is about to happen. Build anticipation before a key character's face appears: show them from behind, then their clothes, hands and eyes, and only then the face. Let lines start while people are still moving, so there are no dead pauses.

The SOUL Angel episode, about two minutes:

| Part        | What happens                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hook        | During a casting, a model wobbles in her heels and falls. The director's sarcasm turns into concern.                                                                            |
| Context     | Every model walks the same walk and strikes the same pose. His "Next" gets quieter and flatter each time.                                                                       |
| Turn        | Lucy, a junior accountant, walks in with paperwork, trips, and her hair comes loose. He notices her.                                                                            |
| Escalation  | He walks over. She waits to be told off, he tries to work out who she is. He offers her the chance to be the face of the house, while his assistant's side-eye says everything. |
| Cliffhanger | The head stylist sits her in front of the mirror: "Well then. Let's begin, muse." Cut to black.                                                                                 |

## Step 3: Cast, voices and continuity

**Cast.** For each character, give their name, age, role, what they want in this episode and how they behave under pressure. Keep it to two to five speaking characters.

**Voices.** Give every speaking character a voice description: accent, pitch, pace and timbre, for example "speaks English with a strong, elegant Parisian French accent, low and quiet, unhurried." That's the stable part. Repeat it word for word in every clip where the character speaks, and the voice stays the same from scene to scene. How they sound at a given moment (calm, cracking, flatter with every model) goes into ACTION TIMING, next to each line.

**Names.** Check that every invented full name doesn't belong to a real public figure. Search it, and rename the character if it does.

**Continuity.** List what each character wears and carries in each scene and when it changes: the glasses fall off in Scene 2 and stay off, the magazines are handed over in Scene 5. Video models forget these things between clips unless every prompt states them.

**Background people.** Take extras from one group reference and say who they are not. If the assistant must never be mistaken for a model, write that in every clip where both appear.

## Production in ChatCut

From the references on, make the episode with short-film-guide steps 3-8: references, screen test, the first scene as a sample, the other scenes, select and cut, sound. Write every clip prompt with video-gen's `references/seedance-prompt-writer.md`, carrying the voices and the continuity list from Step 3 into each clip. Deliver the package in the output template below as the script, kept as short-film-guide's `references/project-assets.md` describes (one text asset in the project's Script folder); its asset prompts and video prompts come from those production steps.

## Output template

Return everything in one document, in this order:

```
# [TITLE] — Episode [N]: screenplay and video prompts
Format: [aspect ratio] | Length: [about N min] | Clips: [N]

## Plot
[One paragraph: the situation, the turn, where the episode stops.]

## Cast
- **[NAME]**: [age, role, what they want, how they behave]. Voice: [accent, pitch, pace, how it changes].

## Continuity
[Looks, outfits, props and state changes, scene by scene.]

## References
| Name | Use |
|---|---|
| @[Name] | [who or what it locks, in which scenes] |

## Asset prompts
[Only if references don't exist yet: one ready prompt per reference, with its model, aspect ratio and final name.]

## Scene 1 — [Title] ([which of the four parts])
**INT./EXT. [PLACE] — [TIME]**
[Action, written as what we see.]

**[CHARACTER]**
[Line.]

[...every scene...]

## Generation and edit order
| # | Clip | Length | Use in the edit |
|---|---|---|---|

## Video prompts
### Clip 1 — Scene 1 — [Name] ([length] s)
[full prompt in a code block]
```

## Planning a series

For more than one episode, give each episode its own four parts, end every episode on a cliffhanger and open the next one on its answer. Keep the same references and voice descriptions across episodes so the characters stay recognizable. A long script is split into episodes before production ([references/adapt-script.md](references/adapt-script.md), "Episodes"). Free episodes earn the curiosity that makes people pay for the next ones, so the first episodes need the strongest hooks.

## Boundaries

These keep the work publishable and keep generations from failing content checks:

- Write original stories. The idea bank is original; borrow structures and feelings from existing shows, never plots, characters, names or dialogue.
- No real people or celebrities as characters, and no imitation of a real person's likeness.
- Keep it platform-safe. Romance plays out through looks, touches and near-misses, with no nudity or sexual content. Every character is an adult. No graphic violence.

## Sources

- The short-drama tutorial (YouTube cBxKZcalwkM, its blog post and its screenwriter skill). This file keeps the skill's text from the title through Step 3, the output template, Planning a series and Boundaries word for word, except three pointers: the idea bank's location, the asset-prompt step and the reference naming. Its Steps 4-7 are covered by short-film-guide steps 3-8, image-gen and video-gen; its voices, background people and insert clips are also in those shared references.
- Adapting the user's own script, and "turn their own script into episodes" in the description: references/adapt-script.md, "Sources".
