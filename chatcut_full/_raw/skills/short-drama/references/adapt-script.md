# Adapting the user's script

Use this when the user brings their own script, outline or shot-by-shot prompts. They have done the writing; what they need from ChatCut is generation that holds together across scenes and episodes. Keep their story, lines and order, and use Steps 1-3 as checks on their script rather than as a new story.

## Episodes

A script longer than one episode is split into episodes before production, at cliffhangers already in the text, each with its own four parts ("Planning a series"). Make one episode at a time. The cast, voices, continuity and reference list are written once as a series bible and kept as their own text asset in the Script folder (short-film-guide's `references/project-assets.md`), so every episode reuses the same references.

## From the episode to generations

Where the user wrote shots, timings or lines, keep them and fit them to the model's limits (short-film-guide step 1). When estimating the work, count generations, not shots: one generation usually holds a whole scene.

## Sources

- Who brings a script and what they need: ChatCut user research 2026-11-18. 75% of paying original short-drama users bring shot-by-shot scripts and 74% bring reference images; they ask for revisions and consistent generation more than for new writing; 44-49% make several episodes.
- The bible written once and reused: the short-drama tutorial's screenwriter skill, "Planning a series" (the same references and voice descriptions across episodes); the leading short-drama tools (Jimeng and Higgsfield short-drama studios) keep one character library per series (ChatCut tool survey 2026-11-18).
- Routing and counting: ChatCut test 2026-11-19 (Sonnet, a two-episode user script). Without this path the agent used short-film-guide in both runs and gave no episode plan; with it, all five runs used short-drama, kept the user's lines and planned episode 1 first. One run counted shots as generations ("10 to 12 shots of 5 to 10 seconds") until the last line of "From the episode to generations" was added.
