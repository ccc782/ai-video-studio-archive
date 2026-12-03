import type {
  MediaAcquisitionRequest,
  MediaAcquisitionResult,
  MediaAcquisitionSourceError,
} from "./contracts";
import type { MediaAcquisitionHostPort } from "./hostPort";
import { mediaKindFromExtension } from "./mediaKind";

export async function executeMediaAcquisition(
  request: MediaAcquisitionRequest,
  hostPort: MediaAcquisitionHostPort,
  options: Readonly<{ signal?: AbortSignal }> = {},
): Promise<MediaAcquisitionResult> {
  const items = [];
  const errors: MediaAcquisitionSourceError[] = [];
  const sources = uniqueStrings(request.sources)
    .filter((source) => sourceMatchesKind(source, request.output.kind));

  for (const source of sources) {
    if (items.length >= request.output.expectedCount) {
      break;
    }
    if (options.signal?.aborted) {
      return failedResult(request, items, errors, "MEDIA_ACQUISITION_CANCELLED");
    }
    try {
      const item = await hostPort.materialize({
        source,
        outputId: request.output.outputId,
        outputIndex: items.length,
        kind: request.output.kind,
        signal: options.signal,
      });
      if (item) {
        items.push(item);
      }
    } catch (error) {
      errors.push({
        source,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (items.length === 0) {
    return failedResult(
      request,
      items,
      errors,
      options.signal?.aborted
        ? "MEDIA_ACQUISITION_CANCELLED"
        : "MEDIA_ACQUISITION_NO_USABLE_SOURCE",
    );
  }

  return {
    status: "completed",
    stageId: request.stageId,
    summary: `Imported ${items.length} ${request.output.kind} media item(s).`,
    output: {
      id: request.output.outputId,
      kind: request.output.kind,
      status: "completed",
      items,
    },
  };
}

function failedResult(
  request: MediaAcquisitionRequest,
  items: MediaAcquisitionResult["output"]["items"],
  errors: readonly MediaAcquisitionSourceError[],
  code: "MEDIA_ACQUISITION_NO_USABLE_SOURCE" | "MEDIA_ACQUISITION_CANCELLED",
): MediaAcquisitionResult {
  const message = code === "MEDIA_ACQUISITION_CANCELLED"
    ? `Importing ${request.output.kind} media was cancelled.`
    : errors.length > 0
      ? `No usable ${request.output.kind} media could be imported. Last error: ${errors.at(-1)?.message}`
      : `No accessible ${request.output.kind} media source was found in the stage input.`;
  return {
    status: "failed",
    stageId: request.stageId,
    summary: message,
    error: { code, message, details: errors },
    output: {
      id: request.output.outputId,
      kind: request.output.kind,
      status: "failed",
      items,
      error: { message },
    },
  };
}

function sourceMatchesKind(source: string, kind: string): boolean {
  const extensionKind = mediaKindFromExtension(source);
  return extensionKind === "unknown" || extensionKind === kind;
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.map(stringValue).filter((value): value is string => Boolean(value)))];
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
