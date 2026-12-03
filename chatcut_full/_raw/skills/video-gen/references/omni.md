# Omni through ChatCut

Use the live `submit_video` contract and `estimate_generation` for ChatCut inputs,
resolved model and effective settings. Read the official documentation for that
upstream model when choosing a workflow or provider setting:

- [Google video editing](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/edit-videos)
- [Google video generation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text)
- [Google's maintained Omni skill](https://github.com/google-gemini/gemini-skills/tree/main/skills/gemini-omni-flash-api)
- [Vertex pricing](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing)

Those sources own model capabilities, formats, limits, prompting advice and
provider prices. Match the actual upstream model returned by ChatCut's quote;
the latest provider SDK may expose features this integration does not accept.
Do not copy provider request fields into ChatCut calls.

Prefer a matching official reference already available locally or a reachable
official source. A live documentation fetch is not required to use ChatCut:
when sources are unavailable, use the live ChatCut contract and quote for
accepted operations and state which provider details remain unverified.

## ChatCut integration

`model:"omni"` is the ChatCut alias. Source editing uses `continueFrom` and
`taskMode:"edit"`; continuation uses `taskMode:"extend"`. `continueFrom` accepts
a project video reference, a `timeline://` range where SKILL.md's Input Resolution
offers timeline input, or a supported public media resource, not a provider conversation ID. ChatCut's live contract owns the accepted limits and settings.
The current ChatCut adapter also caps source-video files at16MiB for its inline
transport; this is an integration limit, not a provider capability claim.

Choose one input path: first/last frames, subject images, or a source video.
This integration does not combine a source video with reference images, expose
provider conversation state, or accept audio references. If the requested
reference roles do not fit, choose an available route that accepts them.

A 360p result is a preview only (as of 2026-11): it cannot become a final, and
a source edit run at 360p returns the whole clip at 360p. Run edits the user will
keep at the source's resolution.

Source edits use source timing rather than a manual `durationSeconds` override.
The adapter sends no aspect override for source tasks. Neither fact guarantees
unchanged framing, frame count, duration or source pixels. Read source dimensions
when composition matters and choose a route whose current documented formats
fit that requirement.

Every result is a new asset; the original stays in the library. Wait for the
same job, inspect its actual picture and timing, then place or replace it only
as requested. Check the opening as well as the relevant action: a completed job
or thumbnail does not establish that an edit worked throughout the shot.

## Cost and evidence

ChatCut credit prices can differ from provider list prices. Quote the exact
ChatCut request, including source inputs, and report its actual settlement
separately; do not derive the customer charge from provider pricing. Preserve
the original and report observed failures or partial results; one experiment
does not establish a permanent model rule.

For a source edit, the ChatCut request shape is:

```ts
submit_video({
  model: "omni",
  continueFrom: "<source-video-asset-id>",
  taskMode: "edit",
  prompt: "<targeted change and meaningful preservation requirements>",
  name: "<descriptive result name>",
});
```

## Production take inspection

Prompt timing: ordered; this is an emitter convention, not measured timing fidelity. Inspect first, middle and near-end decoded moments for a source edit, comparing the requested change and preservation against the source. Report the sampled scope; a thumbnail or completed job does not establish whole-duration compliance. Keep the original when the result is partial, and follow the root payment contract before a correction. See [take review](take-review.md).
