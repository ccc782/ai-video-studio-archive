---
name: media-acquisition
description: Import or materialize already accessible media into local runtime artifacts by executing the bundled helper script. Use when a stage needs real media files from confirmed local paths, file refs, local refs, or directly downloadable media URLs.
---

# Media Acquisition

## Capability

Use this Skill when the current stage must produce local media artifacts from already identified accessible sources. The Skill can import local files, `file://` refs, `local://` refs, or directly downloadable `http(s)` media URLs into the runtime output directory and return stable artifact refs for downstream stages.

Do not treat search results, article URLs, notes, or source descriptions as completed media. If no accessible media source is available, fail the stage or ask the user for a usable source instead of fabricating refs.

## Inputs

- Runtime input is `agent-runtime.stage-input.v2`.
- Candidate source refs may appear in stage inputs, task context, metadata, or model-provided stage arguments.
- Current stage `outputRequirements[]` decides which media kind and output id the helper should satisfy.

## Mandatory action

The runtime executes the bundled helper from its resource root:

```bash
bun skills/media-acquisition/scripts/main.mjs --input "$AGENT_RUNTIME_STAGE_INPUT_PATH" --execute
```

- Request network access only when importing `http(s)` media URLs.
- Do not create your own input JSON file. Use `$AGENT_RUNTIME_STAGE_INPUT_PATH` exactly as provided by the runtime.
- Write imported files only under `$AGENT_RUNTIME_STAGE_OUTPUT_DIR`.
- Do not mark a stage completed until `agent-runtime.stage-result.v2` contains media items for the required output.

## Result protocol

- Helper stdout is reserved for one `agent-runtime.stage-result.v2` JSON object.
- Successful outputs include `outputs[].items[]` with local `ref`, `kind`, `format`, and `metadata.localFilePath`.
- If there is no usable source, the helper returns `status:"failed"` with an actionable error.
