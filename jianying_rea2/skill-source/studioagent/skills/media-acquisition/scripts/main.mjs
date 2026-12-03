#!/usr/bin/env bun
import {
  existsSync,
  mkdirSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir as systemTmpdir } from "node:os";
import { executeMediaAcquisition } from "../runtime/executor.ts";
import { createNodeMediaAcquisitionHost } from "../runtime/nodeHostAdapter.ts";
import {
  mediaAcquisitionRequestFromStageV2,
  mediaAcquisitionStageResultV2,
} from "../runtime/stageV2Adapter.ts";

const inputPath = argumentValue("--input")
  ?? process.env.AGENT_RUNTIME_STAGE_INPUT_PATH
  ?? process.env.CUSTOM_AGENT_SKILL_INPUT_PATH;
const runtimeInput = readJsonFile(inputPath) ?? {};
const request = mediaAcquisitionRequestFromStageV2(runtimeInput, {
  excludedSources: inputPath ? [inputPath] : [],
});
const outputDir = process.env.AGENT_RUNTIME_STAGE_OUTPUT_DIR
  ?? process.env.CUSTOM_AGENT_STAGE_OUTPUT_DIR
  ?? process.env.CUSTOM_AGENT_OUTPUT_DIR
  ?? join(
    runtimeTmpdir(),
    "agent-runtime-media-acquisition",
    safePathPart(request.runId),
    safePathPart(request.stageId),
  );
mkdirSync(outputDir, { recursive: true });

const result = await executeMediaAcquisition(
  request,
  createNodeMediaAcquisitionHost({ outputDirectory: outputDir }),
);
process.stdout.write(
  `${JSON.stringify(mediaAcquisitionStageResultV2(result, runtimeInput))}\n`,
);
if (result.status === "failed") {
  process.exitCode = 1;
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function readJsonFile(path) {
  if (!path || !existsSync(path)) {
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

function runtimeTmpdir() {
  const stateDir = process.env.AGENT_RUNTIME_STATE_DIR?.trim()
    ?? process.env.CUSTOM_AGENT_STATE_DIR?.trim();
  if (!stateDir) {
    return systemTmpdir();
  }
  const dir = join(stateDir, "tmp");
  try {
    mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return systemTmpdir();
  }
}

function safePathPart(value) {
  return String(value ?? "value")
    .replace(/[^a-z0-9._-]+/gi, "_")
    .replace(/^_+|_+$/g, "") || "value";
}
