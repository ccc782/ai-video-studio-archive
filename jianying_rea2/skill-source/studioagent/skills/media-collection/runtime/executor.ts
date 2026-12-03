import {
  mediaExtensionFromPath,
  mediaKindFromContentType,
  mediaKindFromExtension,
} from "./mediaKind";
import {
  defaultMediaCollectionLimits,
  type MediaCollectionArtifact,
  type MediaCollectionKind,
  type MediaCollectionLimits,
  type MediaCollectionManifest,
  type MediaCollectionRequest,
  type MediaCollectionResult,
  type MediaCollectionSourceError,
} from "./contracts";
import type {
  MediaCollectionFetchResult,
  MediaCollectionHostPort,
} from "./hostPort";
import {
  MediaCollectionNetworkTimeoutError,
  withMediaCollectionNetworkTimeout,
} from "./network";

export async function executeMediaCollection(
  request: MediaCollectionRequest,
  hostPort: MediaCollectionHostPort,
  options: Readonly<{ signal?: AbortSignal }> = {},
): Promise<MediaCollectionResult> {
  const limits = normalizedLimits(request.limits);
  const now = hostPort.now ?? Date.now;
  const deadline = now() + limits.totalCollectionTimeoutMs;
  const sources = budgetedSourceRefs(request.sources, limits.maxHttpSources);
  const importedItems: MediaCollectionArtifact[] = [];
  const errors: MediaCollectionSourceError[] = [];

  for (const source of sources) {
    if (importedItems.length >= request.output.expectedCount) {
      break;
    }
    if (options.signal?.aborted) {
      break;
    }
    try {
      throwIfDeadlineExpired(deadline, now, `collecting ${source}`);
      const items = await collectSource(
        source,
        request,
        hostPort,
        limits,
        deadline,
        importedItems.length,
        options.signal,
      );
      importedItems.push(...items);
    } catch (error) {
      errors.push({
        source,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const manifest: MediaCollectionManifest = {
    stageId: request.stageId,
    outputId: request.manifestOutputId,
    kind: request.output.kind,
    sources,
    importedItems,
    errors,
  };
  const manifestItem = await hostPort.persistManifest(manifest);
  const manifestOutput = {
    id: request.manifestOutputId,
    kind: "text" as const,
    status: "completed" as const,
    items: [manifestItem],
  };

  if (importedItems.length === 0) {
    const cancelled = Boolean(options.signal?.aborted);
    const message = cancelled
      ? `Collecting ${request.output.kind} media was cancelled.`
      : errors.length > 0
        ? `No usable ${request.output.kind} media could be collected. Last error: ${errors.at(-1)?.message}`
        : `No accessible ${request.output.kind} media source was found in the stage input.`;
    return {
      status: "failed",
      stageId: request.stageId,
      summary: message,
      error: {
        code: cancelled
          ? "MEDIA_COLLECTION_CANCELLED"
          : "MEDIA_COLLECTION_NO_USABLE_SOURCE",
        message,
        details: errors,
      },
      output: {
        id: request.output.outputId,
        kind: request.output.kind,
        status: "failed",
        items: [],
        error: { message },
      },
      manifestOutput,
    };
  }

  return {
    status: "completed",
    stageId: request.stageId,
    summary:
      `Collected ${importedItems.length} ${request.output.kind} media item(s).`,
    output: {
      id: request.output.outputId,
      kind: request.output.kind,
      status: "completed",
      items: importedItems,
    },
    manifestOutput,
  };
}

async function collectSource(
  source: string,
  request: MediaCollectionRequest,
  hostPort: MediaCollectionHostPort,
  limits: MediaCollectionLimits,
  deadline: number,
  startIndex: number,
  signal: AbortSignal | undefined,
): Promise<MediaCollectionArtifact[]> {
  if (/^https?:\/\//i.test(source)) {
    return collectHttpSource(
      source,
      request,
      hostPort,
      limits,
      deadline,
      startIndex,
      signal,
    );
  }
  if (!sourceMatchesKind(source, request.output.kind)) {
    return [];
  }
  const item = await hostPort.importLocal({
    source,
    outputId: request.output.outputId,
    outputIndex: startIndex,
    kind: request.output.kind,
    signal,
  });
  return item ? [item] : [];
}

async function collectHttpSource(
  url: string,
  request: MediaCollectionRequest,
  hostPort: MediaCollectionHostPort,
  limits: MediaCollectionLimits,
  deadline: number,
  startIndex: number,
  signal: AbortSignal | undefined,
): Promise<MediaCollectionArtifact[]> {
  const page = await fetchWithBudget(
    url,
    limits.pageFetchTimeoutMs,
    deadline,
    hostPort,
    `reading ${url}`,
    signal,
  );
  requireSuccessfulResponse(page, `reading ${url}`);
  const urlKind = mediaKindFromExtension(url);
  const contentKind = mediaKindFromContentType(page.contentType);
  if (mediaKindMatches(urlKind, contentKind, request.output.kind)) {
    return [await hostPort.persistMedia({
      source: url,
      body: page.body,
      outputId: request.output.outputId,
      outputIndex: startIndex,
      kind: request.output.kind,
    })];
  }
  if (!isTextLikeContent(page.contentType)) {
    throw new Error(
      `Source ${url} is ${page.contentType || "unknown content type"}, not ${request.output.kind} media or a readable page.`,
    );
  }

  const html = new TextDecoder().decode(page.body);
  const mediaLinks = uniqueStrings(extractMediaLinks(html, url))
    .filter((candidate) =>
      sourceMatchesKind(candidate, request.output.kind)
    )
    .slice(0, limits.maxMediaLinksPerPage);
  const items: MediaCollectionArtifact[] = [];
  const linkErrors: string[] = [];
  for (const mediaUrl of mediaLinks) {
    if (
      items.length
      >= request.output.expectedCount - startIndex
    ) {
      break;
    }
    try {
      const response = await fetchWithBudget(
        mediaUrl,
        limits.mediaFetchTimeoutMs,
        deadline,
        hostPort,
        `downloading ${mediaUrl}`,
        signal,
      );
      requireSuccessfulResponse(response, `downloading ${mediaUrl}`);
      const mediaUrlKind = mediaKindFromExtension(response.url);
      const mediaContentKind = mediaKindFromContentType(response.contentType);
      if (
        !mediaKindMatches(
          mediaUrlKind,
          mediaContentKind,
          request.output.kind,
        )
      ) {
        throw new Error(
          `Downloaded ${mediaUrl} returned ${response.contentType || "unknown content type"}, not ${request.output.kind} media.`,
        );
      }
      items.push(await hostPort.persistMedia({
        source: mediaUrl,
        body: response.body,
        outputId: request.output.outputId,
        outputIndex: startIndex + items.length,
        kind: request.output.kind,
      }));
    } catch (error) {
      linkErrors.push(
        `${mediaUrl}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
  if (items.length === 0 && linkErrors.length > 0) {
    throw new Error(
      `No usable ${request.output.kind} media links were imported from ${url}. ${linkErrors.join("; ")}`,
    );
  }
  return items;
}

async function fetchWithBudget(
  url: string,
  timeoutMs: number,
  deadline: number,
  hostPort: MediaCollectionHostPort,
  action: string,
  signal: AbortSignal | undefined,
): Promise<MediaCollectionFetchResult> {
  const now = hostPort.now ?? Date.now;
  const remainingMs = Math.max(0, deadline - now());
  if (remainingMs <= 0) {
    throw new Error(
      `Media collection time budget exceeded before ${action}.`,
    );
  }
  const effectiveTimeoutMs = Math.max(
    1,
    Math.min(timeoutMs, remainingMs),
  );
  try {
    return await withMediaCollectionNetworkTimeout(
      signal,
      effectiveTimeoutMs,
      (requestSignal) => hostPort.fetch({
        url,
        signal: requestSignal,
      }),
    );
  } catch (error) {
    if (error instanceof MediaCollectionNetworkTimeoutError) {
      throw new Error(
        `Timed out after ${effectiveTimeoutMs}ms while ${action}; media collection time budget may be exhausted.`,
      );
    }
    throw error;
  }
}

function requireSuccessfulResponse(
  response: MediaCollectionFetchResult,
  action: string,
): void {
  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `HTTP ${response.status} while ${action.replace(/^(?:reading|downloading)\s+/, "")}`,
    );
  }
}

function normalizedLimits(
  values: Partial<MediaCollectionLimits> | undefined,
): MediaCollectionLimits {
  return {
    maxHttpSources: positiveInteger(values?.maxHttpSources)
      ?? defaultMediaCollectionLimits.maxHttpSources,
    maxMediaLinksPerPage: positiveInteger(values?.maxMediaLinksPerPage)
      ?? defaultMediaCollectionLimits.maxMediaLinksPerPage,
    pageFetchTimeoutMs: positiveInteger(values?.pageFetchTimeoutMs)
      ?? defaultMediaCollectionLimits.pageFetchTimeoutMs,
    mediaFetchTimeoutMs: positiveInteger(values?.mediaFetchTimeoutMs)
      ?? defaultMediaCollectionLimits.mediaFetchTimeoutMs,
    totalCollectionTimeoutMs:
      positiveInteger(values?.totalCollectionTimeoutMs)
      ?? defaultMediaCollectionLimits.totalCollectionTimeoutMs,
  };
}

function budgetedSourceRefs(
  values: readonly string[],
  maxHttpSources: number,
): string[] {
  const sources = uniqueStrings(values);
  const localSources = sources.filter((source) => !isHttpSource(source));
  const httpSources = sources.filter(isHttpSource).slice(0, maxHttpSources);
  return [...localSources, ...httpSources];
}

function extractMediaLinks(html: string, baseUrl: string): string[] {
  const links: string[] = [];
  const attrPattern = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  for (const match of html.matchAll(attrPattern)) {
    const raw = match[1]?.trim();
    if (!raw) {
      continue;
    }
    try {
      links.push(new URL(raw, baseUrl).toString());
    } catch {
      continue;
    }
  }
  return links;
}

function sourceMatchesKind(
  source: string,
  kind: MediaCollectionKind,
): boolean {
  const extensionKind = mediaKindFromExtension(source);
  return extensionKind === "unknown" || extensionKind === kind;
}

function mediaKindMatches(
  urlKind: string,
  contentKind: string,
  expectedKind: MediaCollectionKind,
): boolean {
  if (contentKind !== "unknown") {
    return contentKind === expectedKind;
  }
  return urlKind === expectedKind;
}

function isTextLikeContent(contentType: string): boolean {
  return !contentType
    || /^text\//i.test(contentType)
    || /(?:json|xml|html|xhtml)/i.test(contentType);
}

function isHttpSource(source: string): boolean {
  return /^https?:\/\//i.test(source);
}

function throwIfDeadlineExpired(
  deadline: number,
  now: () => number,
  action: string,
): void {
  if (deadline - now() <= 0) {
    throw new Error(
      `Media collection time budget exceeded before ${action}.`,
    );
  }
}

function positiveInteger(value: unknown): number | undefined {
  return Number.isInteger(value) && Number(value) > 0
    ? Number(value)
    : undefined;
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(
    values
      .map((value) => typeof value === "string" ? value.trim() : "")
      .filter(Boolean),
  )];
}

export function mediaCollectionSourceLooksUsable(value: string): boolean {
  return /^(https?:|file:|local:)/i.test(value)
    || mediaExtensionFromPath(value) !== "";
}
