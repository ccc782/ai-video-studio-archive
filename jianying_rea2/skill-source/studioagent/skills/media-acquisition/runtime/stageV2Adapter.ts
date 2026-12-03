import type {
  MediaAcquisitionKind,
  MediaAcquisitionRequest,
  MediaAcquisitionResult,
} from "./contracts";
import { mediaAcquisitionKinds } from "./contracts";
import { mediaExtensionFromPath } from "./mediaKind";

export const mediaAcquisitionStageInputSchemaV2 =
  "agent-runtime.stage-input.v2";
export const mediaAcquisitionStageResultSchemaV2 =
  "agent-runtime.stage-result.v2";

const legacyStageInputSchemaV2 = "custom-agent.stage-input.v2";
const legacyStageResultSchemaV2 = "custom-agent.stage-result.v2";

export function mediaAcquisitionRequestFromStageV2(
  value: unknown,
  options: Readonly<{ excludedSources?: readonly string[] }> = {},
): MediaAcquisitionRequest {
  const input = objectValue(value);
  const output = primaryOutputSpec(input);
  const excluded = new Set(
    (options.excludedSources ?? [])
      .map(stringValue)
      .filter((source): source is string => Boolean(source)),
  );
  return {
    runId: stringValue(input.runId) ?? "run",
    stageId: stringValue(input.stageId) ?? "media_acquisition",
    sources: uniqueStrings(sourceRefs(input)).filter((source) => !excluded.has(source)),
    output,
  };
}

export function mediaAcquisitionStageResultV2(
  result: MediaAcquisitionResult,
  input?: unknown,
): Record<string, unknown> {
  return {
    schema: mediaAcquisitionStageResultSchemaForInputV2(input),
    stageId: result.stageId,
    status: result.status,
    summary: result.summary,
    ...(result.status === "failed" ? { error: result.error } : {}),
    outputs: [result.output],
  };
}

export function mediaAcquisitionStageResultSchemaForInputV2(input: unknown): string {
  return objectValue(input).schema === legacyStageInputSchemaV2
    ? legacyStageResultSchemaV2
    : mediaAcquisitionStageResultSchemaV2;
}

function primaryOutputSpec(
  input: Record<string, unknown>,
): MediaAcquisitionRequest["output"] {
  const outputs = Array.isArray(input.outputRequirements)
    ? input.outputRequirements.map(objectValue)
    : [];
  const output = outputs.find((candidate) => producesMediaKind(candidate, "video"))
    ?? outputs.find((candidate) => producesMediaKind(candidate, "image"))
    ?? outputs.find((candidate) => producesMediaKind(candidate, "audio"))
    ?? outputs[0];
  const produces = Array.isArray(output?.produces)
    ? output.produces.map(objectValue)
    : [];
  const kind = stringValue(
    produces.find((item) => isMediaAcquisitionKind(stringValue(item.kind)))?.kind,
  );
  return {
    outputId: stringValue(output?.outputId) ?? "source_media",
    kind: isMediaAcquisitionKind(kind) ? kind : "video",
    expectedCount: positiveInteger(output?.expectedCount) ?? 20,
  };
}

function producesMediaKind(
  output: Record<string, unknown>,
  kind: MediaAcquisitionKind,
): boolean {
  return Array.isArray(output.produces)
    && output.produces.some((item) => objectValue(item).kind === kind);
}

function sourceRefs(value: unknown): string[] {
  const refs: string[] = [];
  walk(value, (candidate, key) => {
    if (typeof candidate !== "string" || !candidate.trim()) {
      return;
    }
    if (looksLikeMediaRef(candidate) || sourceKeyLooksRelevant(key)) {
      refs.push(candidate.trim());
    }
  });
  return refs;
}

function walk(
  value: unknown,
  visit: (candidate: unknown, key: string) => void,
  key = "",
): void {
  visit(value, key);
  if (Array.isArray(value)) {
    for (const item of value) {
      walk(item, visit, key);
    }
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  for (const [childKey, childValue] of Object.entries(value)) {
    walk(childValue, visit, childKey);
  }
}

function sourceKeyLooksRelevant(key: string): boolean {
  return /^(ref|url|uri|path|localFilePath|sourceRef|assetRef)$/i.test(key);
}

function looksLikeMediaRef(value: string): boolean {
  return /^(https?:|file:|local:)/i.test(value)
    || mediaExtensionFromPath(value) !== "";
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return Number.isInteger(value) && Number(value) > 0 ? Number(value) : undefined;
}

function isMediaAcquisitionKind(
  value: string | undefined,
): value is MediaAcquisitionKind {
  return mediaAcquisitionKinds.includes(value as MediaAcquisitionKind);
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.map(stringValue).filter((value): value is string => Boolean(value)))];
}
