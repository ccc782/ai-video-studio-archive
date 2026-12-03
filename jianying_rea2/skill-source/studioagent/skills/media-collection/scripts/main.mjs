#!/usr/bin/env bun
import {
  existsSync,
  mkdirSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir as systemTmpdir } from "node:os";
import { executeMediaCollection } from "../runtime/executor.ts";
import { createNodeMediaCollectionHost } from "../runtime/nodeHostAdapter.ts";
import {
  mediaCollectionRequestFromStageV2,
  mediaCollectionStageResultV2,
} from "../runtime/stageV2Adapter.ts";

const inputPath = argumentValue("--input")
  ?? process.env.AGENT_RUNTIME_STAGE_INPUT_PATH
  ?? process.env.CUSTOM_AGENT_SKILL_INPUT_PATH;
const runtimeInput = readJsonFile(inputPath) ?? {};
const request = mediaCollectionRequestFromStageV2(runtimeInput, {
  excludedSources: inputPath ? [inputPath] : [],
  totalCollectionTimeoutMs: positiveInteger(
    process.env.CUSTOM_AGENT_MEDIA_COLLECTION_TOTAL_TIMEOUT_MS,
  ),
});
const outputDir = process.env.AGENT_RUNTIME_STAGE_OUTPUT_DIR
  ?? process.env.CUSTOM_AGENT_STAGE_OUTPUT_DIR
  ?? process.env.CUSTOM_AGENT_OUTPUT_DIR
  ?? join(
    runtimeTmpdir(),
    "agent-runtime-media-collection",
    safePathPart(request.runId),
    safePathPart(request.stageId),
  );
mkdirSync(outputDir, { recursive: true });

const result = await executeMediaCollection(
  request,
  createNodeMediaCollectionHost({
    outputDirectory: outputDir,
    allowPrivateNetwork: booleanEnvironment(
      "AGENT_RUNTIME_ALLOW_PRIVATE_NETWORK",
      "CUSTOM_AGENT_WEBFETCH_ALLOW_LOCAL",
    ),
    privateNetworkGuidance:
      "Allow private-network access only for local development or verification.",
    requestHeaders: {
      "user-agent": "AgentRuntime/1.0",
    },
  }),
);
process.stdout.write(
  `${JSON.stringify(mediaCollectionStageResultV2(result, runtimeInput))}\n`,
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

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function booleanEnvironment(...names) {
  const value = names
    .map((name) => process.env[name]?.trim().toLowerCase())
    .find(Boolean);
  return value === "1"
    || value === "true"
    || value === "yes"
    || value === "on";
}

function safePathPart(value) {
  return String(value ?? "value")
    .replace(/[^a-z0-9._-]+/gi, "_")
    .replace(/^_+|_+$/g, "") || "value";
}
