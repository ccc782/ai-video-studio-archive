---
name: media-collection
description: Discover and materialize accessible media into local runtime artifacts by executing the bundled helper script. Use when a stage needs concrete media files and may need read-only discovery before importing them.
---

# Media Collection

## Capability

Use this Skill when the current stage must collect usable media and return local media artifacts for downstream stages. The Skill can use read-only search or fetch context to find candidate sources, then the bundled helper imports local files, `file://` refs, `local://` refs, directly downloadable `http(s)` media URLs, or direct media links found in static HTML pages.

The manifest is evidence only. Do not treat a manifest, source list, article URL, notes, or search result as completed media. If no concrete media item can be materialized, fail the stage or ask for a usable source.

## Inputs

- Runtime input is `agent-runtime.stage-input.v2`.
- Candidate source refs may appear in stage inputs, task context, metadata, or model-provided stage arguments.
- Current stage `outputRequirements[]` decides which concrete media kind and output id the helper should satisfy.
- A text/json manifest output may be declared, but it must accompany concrete media outputs when downstream stages need media.

## Mandatory action

The runtime executes the bundled helper from its resource root:

```bash
bun skills/media-collection/scripts/main.mjs --input "$AGENT_RUNTIME_STAGE_INPUT_PATH" --execute
```

- Request network access when importing `http(s)` sources.
- Do not create your own input JSON file. Use `$AGENT_RUNTIME_STAGE_INPUT_PATH` exactly as provided by the runtime.
- Write collected files only under `$AGENT_RUNTIME_STAGE_OUTPUT_DIR`.
- Do not mark a stage completed until `agent-runtime.stage-result.v2` contains concrete media items for the required output.

## Time budget and retry policy

- The helper has a bounded collection budget. Keep execution timeouts bounded instead of stretching a slow collection indefinitely.
- If the helper times out or returns `MEDIA_COLLECTION_NO_USABLE_SOURCE`, do not rerun the same candidate source refs with a longer timeout.
- Only rerun after adding new candidate source refs or after the user provides a usable source. Otherwise fail the stage with the helper's actionable error.

## Result protocol

- Helper stdout is reserved for one `agent-runtime.stage-result.v2` JSON object.
- Successful media outputs include `outputs[].items[]` with local `ref`, `kind`, `format`, and `metadata.localFilePath`.
- Manifest outputs include a local JSON artifact describing sources, imported items, and errors.
- If there is no usable source, the helper returns `status:"failed"` with an actionable error.
