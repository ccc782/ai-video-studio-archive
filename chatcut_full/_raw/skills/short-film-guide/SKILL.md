---
name: short-film-guide
description: |
  Plan and finish multi-scene AI films in a ChatCut project (AI短片/剧情短片/剧情广告/MV/剧本/分镜): script, black-and-white boards, references for people, places and products, and cutting takes into one film. Single clips and cross-clip consistency use video-gen.
user-invocable: true
---

# AI short film

One piece with several scenes in which the same people, places or products return: a story ad, a brand film, a short drama.

## Why this order

1. **Video is where the money goes.** Decide everything that text and stills can decide before generating video: the story, the shots, every recurring look.
2. **Decide each thing once the information for it exists.** What everything else derives from comes first; what depends on something comes after it; what only a real generation can show waits for the first scene.
3. **Test where it is cheap.** Boards test the shot drafts, a screen test tests a person in a place, the first scene tests the references and the writing.
4. **One source for each thing.** One name, one locked image and one reference list per production.
5. **Every take is material for the cut.** Takes of a segment follow the same timed shots, so the best moment of each shot can be cut together; takes carry no music, so they join cleanly.

## Steps

Show the user one decision at a time and carry each answer forward. Make the craft choices yourself; ask only about taste and facts you cannot know (the product, its claims, how it is used). Submit each paid step's jobs as one batch, so the user sees one price for the step. Keep the project's assets as [project assets](references/project-assets.md) describes.

<!-- @surfaces builtin codex-acp claude-acp codex-external external -->

Until the cut, the user follows the work in the chat, My Assets and the Viewer; the timeline only matters once cutting starts. Before changing the workspace, use `read_project` to check `workspaceLayout.current`. Leave a non-default or custom layout in place, and respect any layout the user arranged or picked themselves, including `default`. If the workspace is still the initial `default`, switch to `generate` in your first reply (`edit_project` with `action: "update"` and `json: '{"layout":"generate"}'`).

<!-- @end-surfaces -->

Open by telling the user in a few plain lines what you can do for them and how the film will be made, then work out the brief with them a step at a time, a few questions per turn: what the film is for, roughly how long and in which frame, and what they already have (an idea, a script, a product, people, references). The script, the shots and the spend all follow from these. Skip what they already said, and offer story directions only after they say they have no idea yet.

1. **Script and shot drafts.** Write the script: scenes, who does what, lines; use the user's own script if they have one. Then draft each generation's timed shots with video-gen's `references/seedance-prompt-writer.md` ("Cuts and timing", "30-second timelines", and its blocking, pace, camera language and shot sizes), so the plan is already in the form a video prompt needs. One generation holds one scene, within the model's maximum length (video-gen's model file); a longer scene becomes several generations. Plan roughly one shot per two to five seconds, or one continuous take; each shot has one main action and ends in the state the next shot starts from. List what each character wears and carries in each scene and when it changes (the glasses fall off in scene 2 and stay off); every prompt states it, because video models forget these things between generations. Give every speaking character a voice description: accent, pitch, pace and timbre. Repeat it word for word in every clip where the character speaks, and the voice stays the same from scene to scene; this holds even where the prompt writer says to describe the voice once. No references yet. The user sees the plan in plain words.
2. **Boards.** Draw each generation's drafted shots as one black-and-white board sheet, one numbered panel per shot (image-gen's `references/storyboard.md`). A wrong angle or an impossible action is fixed in the draft and redrawn, so problems are solved in images and the draft and the board stay matched. The user sees the boards.
3. **References.** Make the people and products that recur, and the first scene's places and props (image-gen's `references/character-sheet.md`, `references/scene-plate.md`, `references/product-and-props.md`). Everything else is derived from these: a wardrobe change is an edit of the locked sheet, a later state is an edit of the first. Places and props used only in later scenes wait until the first scene has been reviewed, because that scene often changes shared references and writing, and later places take their palette and light from the locked ones. The user picks from candidates that differ in direction: keep what the script fixes and vary what it leaves open (look, style, palette, light), with one prompt per candidate, because one prompt repeated returns near-identical images.
4. **Screen test and lock.** Test the person in the place with the first segment's shot draft (video-gen's `references/screen-test.md`); problems that only show in motion surface before the scene is paid for. With one candidate per role, the first scene's first take is the test. Lock and name each pick ([project assets](references/project-assets.md)).
5. **First scene.** Complete its shot draft into the full prompt with the prompt writer, attaching only the references this generation shows: what each locked reference defines, an acting task when characters think or react (video-gen's `references/acting.md`), the board's action order and angles, and the hold lines. Write hand actions in their physical order, continue a movement at the same speed across an angle change, and direct the camera and the actor separately. Audio is natural sound and lines, with no music. Generate at 480p and review every take with sound (video-gen's `references/take-review.md`). Fix what it shows in the shared references and the writing before going on: every later scene inherits them.
6. **The other scenes.** Make their places and props from the locked looks; a place seen in only one shot needs no image of its own, the prompt describes it with a locked place as the style reference. Complete their shot drafts the same way, and generate them as one batch. Each segment's first frame (`FIRST FRAME / BLOCKING`) is the previous segment's written end state, with the same references. Put takes on the timeline as they arrive; the cut shows which shot needs another generation, and only that span is generated again (video-gen's `references/take-review.md`, "Select and cut").
7. **Select and cut.** Take the best moment of each shot across takes and cut them together; render finals only for the drafts the cut uses (video-gen's `references/take-review.md`).
8. **Sound and finish.** One soundtrack for the whole film, dialogue, captions, end card and versions, with the existing skills for voice, music, lip sync, captions, graphics and effects.

Film types: a story ad (a product sold through a scene) also follows [narrative ad](references/narrative-ad.md). A short drama or series starts in the short-drama skill, which hands production back to these steps. Other types follow these steps without a type reference.

## Sources

- Order and steps follow the tutorial "Make a realistic AI commercial without wasting credits" (YouTube 1BzzdY-nK9A and the blog post of the same name, 2026-11): storyboard first 01:17; the prompt writer breaks the story into video prompts and works out how much action fits one generation 01:42 and blog Step 1; boards test those prompts and the prompts are fixed before any video 02:07–02:36 and blog Step 1; assets 02:36–05:13 and blog Step 2 ("We'll prepare the bathroom scene first, then build the kitchen and outdoor references when we reach those scenes"); screen test 05:38–08:27; the scene prompt keeps the board's action order and angles 09:26 and blog Scene 1; fixes within the scene 10:16–13:58; per-shot selection across batches 14:39, 21:23 and blog Step 3.
- Writing points: the blog's key takeaways for Scene 1 (hand actions in physical order), Scene 2 (continue the same stroke at the same speed after the cut) and Scene 3 (direct the camera and the actor separately).
- No music in generation, one soundtrack in the edit: the blog's Scene 1 and Scene 3 prompts ("NO MUSIC"); ChatCut production 2026-11-15, where the three drafts each carried different music.
- Recurring people and products first, the first scene before the rest: the guide "How to Scale AI Video Production for Clients" (save recurring characters and products before generation), "Eric Hsiao: How a Film Editor Directed a Six-Minute AI Drama" (all references in pre-production; a live cut shows which shot needs the next generation) and "How Gabo Produces One-Hour AI Films" (visual identity before full scene generation); ChatCut production 2026-11-15, where the first segment's draft changed the plate and product rules and both later scenes passed on their first draft.
- Wardrobe and prop continuity, scene by scene, and voice descriptions repeated word for word: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), "Continuity" and "Voices" in Step 3.
- One main action per shot: ChatCut production 2026-11-15 (a 2-second shot written with three actions lost the cap flip).
- Splitting a long scene into several generations, two to five seconds per shot, only the references a clip uses, and one-shot places without their own image: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 5.
- One decision at a time and one price per step: ChatCut dry run 2026-11-15. Spending is not a question of its own: ChatCut's rule for paid generation decides when to wait for the user, and asking about spending here made a 2.91-credit first scene take three confirmations (ChatCut real-flow test 2026-11-20).
- The brief first: ChatCut home-card test 2026-11-18 (Sonnet 5.5), where without it the first reply offered story directions before asking what the film was for; a first reply laid out as a table of defaults read as too much.
- Candidates that differ in direction: the tutorial tries "a bunch of different looks" (03:55) and screen-tests three different people in three different bathrooms (05:38); ChatCut production 2026-11-17, where one prompt run three times gave three near-identical people.
