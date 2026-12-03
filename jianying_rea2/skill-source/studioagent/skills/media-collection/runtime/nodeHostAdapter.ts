import {
  copyFileSync,
  existsSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  mediaExtensionFromKind,
  mediaExtensionFromPath,
  mediaExtensionFromUrlOrKind,
} from "./mediaKind";
import type {
  MediaCollectionArtifact,
  MediaCollectionManifest,
} from "./contracts";
import type {
  MediaCollectionFetchInput,
  MediaCollectionFetchResult,
  MediaCollectionHostPort,
  MediaCollectionLocalInput,
  MediaCollectionPersistInput,
} from "./hostPort";
import {
  mediaCollectionHttpTransportFromFetch,
  validateMediaCollectionUrl,
  type MediaCollectionFetch,
  type MediaCollectionHttpTransport,
} from "./network";

const maxRedirects = 10;

export type NodeMediaCollectionHostOptions = Readonly<{
  outputDirectory: string;
  transport?: MediaCollectionHttpTransport;
  fetcher?: MediaCollectionFetch;
  allowPrivateNetwork?: boolean;
  privateNetworkGuidance?: string;
  requestHeaders?: HeadersInit;
}>;

export function createNodeMediaCollectionHost(
  options: NodeMediaCollectionHostOptions,
): MediaCollectionHostPort {
  mkdirSync(options.outputDirectory, { recursive: true });
  const transport = options.transport
    ?? mediaCollectionHttpTransportFromFetch(options.fetcher);
  return {
    importLocal: (input) => importLocal(input, options.outputDirectory),
    fetch: (input) => fetchRemote(input, transport, options),
    persistMedia: (input) =>
      persistMedia(input, options.outputDirectory),
    persistManifest: (manifest) =>
      persistManifest(manifest, options.outputDirectory),
  };
}

async function importLocal(
  input: MediaCollectionLocalInput,
  outputDirectory: string,
): Promise<MediaCollectionArtifact | undefined> {
  input.signal?.throwIfAborted();
  const localPath = localPathFromRef(input.source);
  if (!localPath || !existsSync(localPath) || !statSync(localPath).isFile()) {
    return undefined;
  }
  const extension = mediaExtensionFromPath(localPath)
    || mediaExtensionFromKind(input.kind);
  const target = join(
    outputDirectory,
    `source_${String(input.outputIndex + 1).padStart(2, "0")}${extension}`,
  );
  copyFileSync(localPath, target);
  return mediaItemFor(target, input.source, input);
}

async function fetchRemote(
  input: MediaCollectionFetchInput,
  transport: MediaCollectionHttpTransport,
  options: NodeMediaCollectionHostOptions,
): Promise<MediaCollectionFetchResult> {
  let currentUrl = validatedUrl(input.url, options);
  for (
    let redirectCount = 0;
    redirectCount <= maxRedirects;
    redirectCount += 1
  ) {
    input.signal.throwIfAborted();
    const response = await transport.fetch(currentUrl, {
      redirect: "manual",
      signal: input.signal,
      headers: options.requestHeaders,
    });
    input.signal.throwIfAborted();
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(
          "Media collection redirect response did not include a Location header.",
        );
      }
      currentUrl = validatedUrl(new URL(location, currentUrl).toString(), options);
      continue;
    }
    return {
      url: currentUrl,
      status: response.status,
      statusText: response.statusText,
      contentType: response.headers.get("content-type") ?? "",
      body: new Uint8Array(await response.arrayBuffer()),
    };
  }
  throw new Error(
    `Media collection exceeded ${maxRedirects} redirects for ${input.url}.`,
  );
}

async function persistMedia(
  input: MediaCollectionPersistInput,
  outputDirectory: string,
): Promise<MediaCollectionArtifact> {
  if (input.body.byteLength === 0) {
    throw new Error(`Downloaded empty response from ${input.source}`);
  }
  const extension = mediaExtensionFromUrlOrKind(input.source, input.kind);
  const target = join(
    outputDirectory,
    `${safePathPart(input.outputId)}_${String(input.outputIndex + 1).padStart(2, "0")}${extension}`,
  );
  writeFileSync(target, input.body);
  return mediaItemFor(target, input.source, input);
}

async function persistManifest(
  manifest: MediaCollectionManifest,
  outputDirectory: string,
): Promise<MediaCollectionArtifact> {
  const localPath = join(
    outputDirectory,
    `${safePathPart(manifest.outputId)}.json`,
  );
  writeFileSync(localPath, JSON.stringify(manifest, null, 2));
  return {
    assetId: `${manifest.outputId}-1`,
    title: basename(localPath),
    kind: "text",
    format: "json",
    ref: `local://${localPath}`,
    metadata: {
      stageOutputId: manifest.outputId,
      localFilePath: localPath,
    },
  };
}

function validatedUrl(
  value: string,
  options: NodeMediaCollectionHostOptions,
): string {
  const validation = validateMediaCollectionUrl(value, {
    allowPrivateNetwork: options.allowPrivateNetwork,
    privateNetworkGuidance: options.privateNetworkGuidance,
  });
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  return validation.url.toString();
}

function mediaItemFor(
  localPath: string,
  source: string,
  input: Readonly<{
    outputId: string;
    outputIndex: number;
    kind: "video" | "image" | "audio";
  }>,
): MediaCollectionArtifact {
  return {
    assetId: `${input.outputId}-${input.outputIndex + 1}`,
    title: basename(localPath),
    kind: input.kind,
    format: extname(localPath).replace(/^\./, "").toLowerCase(),
    ref: `local://${localPath}`,
    metadata: {
      stageOutputId: input.outputId,
      sourceRef: source,
      localFilePath: localPath,
    },
  };
}

function localPathFromRef(ref: string): string {
  if (ref.startsWith("file://")) {
    return fileURLToPath(ref);
  }
  if (ref.startsWith("local://")) {
    return ref.slice("local://".length);
  }
  return resolve(ref);
}

function safePathPart(value: unknown): string {
  return String(value ?? "value")
    .replace(/[^a-z0-9._-]+/gi, "_")
    .replace(/^_+|_+$/g, "") || "value";
}
