import type {
  MediaCollectionKind,
  MediaCollectionRequest,
  MediaCollectionResult,
} from "./contracts";
import { mediaCollectionKinds } from "./contracts";
import { mediaExtensionFromPath } from "./mediaKind";

export const mediaCollectionStageInputSchemaV2 =
  "agent-runtime.stage-input.v2";
export const mediaCollectionStageResultSchemaV2 =
  "agent-runtime.stage-result.v2";

const legacyStageInputSchemaV2 = "custom-agent.stage-input.v2";
const legacyStageResultSchemaV2 = "custom-agent.stage-result.v2";

export function mediaCollectionRequestFromStageV2(
  value: unknown,
  options: Readonly<{
    excludedSources?: readonly string[];
    totalCollectionTimeoutMs?: number;
  }> = {},
): MediaCollectionRequest {
  const input = objectValue(value);
  const excluded = new Set(
    (options.excludedSources ?? [])
      .map(stringValue)
      .filter((source): source is string => Boolean(source)),
  );
  return {
    runId: stringValue(input.runId) ?? "run",
    stageId: stringValue(input.stageId) ?? "media_collection",
    sources: uniqueStrings(sourceRefs(input))
      .filter((source) => !excluded.has(source)),
    output: primaryOutputSpec(input),
    manifestOutputId: manifestOutputId(value),
    ...(positiveInteger(options.totalCollectionTimeoutMs)
      ? {
          limits: {
            totalCollectionTimeoutMs: options.totalCollectionTimeoutMs,
          },
        }
      : {}),
  };
}

export function mediaCollectionStageResultV2(
  result: MediaCollectionResult,
  input?: unknown,
): Record<string, unknown> {
  return {
    schema: stageResultSchemaForInputV2(input),
    stageId: result.stageId,
    status: result.status,
    summary: result.summary,
    ...(result.status === "failed" ? { error: result.error } : {}),
    outputs: [result.output, result.manifestOutput],
  };
}

function stageResultSchemaForInputV2(input: unknown): string {
  return objectValue(input).schema === legacyStageInputSchemaV2
    ? legacyStageResultSchemaV2
    : mediaCollectionStageResultSchemaV2;
}

function primaryOutputSpec(
  input: Record<string, unknown>,
): MediaCollectionRequest["output"] {
  const outputs = Array.isArray(input.outputRequirements)
    ? input.outputRequirements.map(objectValue)
    : [];
  const output = outputs.find((candidate) =>
    producesMediaKind(candidate, "video")
  )
    ?? outputs.find((candidate) => producesMediaKind(candidate, "image"))
    ?? outputs.find((candidate) => producesMediaKind(candidate, "audio"))
    ?? outputs[0];
  const produces = Array.isArray(output?.produces)
    ? output.produces.map(objectValue)
    : [];
  const kind = stringValue(
    produces.find((item) =>
      isMediaCollectionKind(stringValue(item.kind))
    )?.kind,
  );
  return {
    outputId: stringValue(output?.outputId) ?? "source_media",
    kind: isMediaCollectionKind(kind) ? kind : "video",
    expectedCount: positiveInteger(output?.expectedCount) ?? 20,
  };
}

function producesMediaKind(
  output: Record<string, unknown>,
  kind: MediaCollectionKind,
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

function manifestOutputId(value: unknown): string {
  const input = objectValue(value);
  const outputs = Array.isArray(input.outputRequirements)
    ? input.outputRequirements.map(objectValue)
    : [];
  const output = outputs.find((candidate) =>
    stringValue(candidate.outputId)?.toLowerCase().includes("manifest")
    || (
      Array.isArray(candidate.produces)
      && candidate.produces.some((item) =>
        objectValue(item).kind === "text"
      )
    )
  );
  return stringValue(output?.outputId) ?? "media_collection_manifest";
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return Number.isInteger(value) && Number(value) > 0
    ? Number(value)
    : undefined;
}

function isMediaCollectionKind(
  value: string | undefined,
): value is MediaCollectionKind {
  return mediaCollectionKinds.includes(value as MediaCollectionKind);
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(
    values
      .map(stringValue)
      .filter((value): value is string => Boolean(value)),
  )];
}
