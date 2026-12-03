import {
  copyFileSync,
  existsSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  MediaAcquisitionArtifact,
  MediaAcquisitionKind,
} from "./contracts";
import type {
  MediaAcquisitionHostPort,
  MediaAcquisitionMaterializeInput,
} from "./hostPort";
import {
  mediaExtensionFromKind,
  mediaExtensionFromPath,
  mediaExtensionFromUrlOrKind,
  mediaKindFromContentType,
  mediaKindFromExtension,
} from "./mediaKind";

export type NodeMediaAcquisitionHostOptions = Readonly<{
  outputDirectory: string;
  fetcher?: typeof fetch;
}>;

export function createNodeMediaAcquisitionHost(
  options: NodeMediaAcquisitionHostOptions,
): MediaAcquisitionHostPort {
  mkdirSync(options.outputDirectory, { recursive: true });
  return {
    materialize: (input) => materialize(input, options),
  };
}

async function materialize(
  input: MediaAcquisitionMaterializeInput,
  options: NodeMediaAcquisitionHostOptions,
): Promise<MediaAcquisitionArtifact | undefined> {
  if (/^https?:\/\//i.test(input.source)) {
    return downloadSource(input, options);
  }
  const localPath = localPathFromRef(input.source);
  if (!localPath || !existsSync(localPath) || !statSync(localPath).isFile()) {
    return undefined;
  }
  const target = targetPath(
    options.outputDirectory,
    localPath,
    input.outputIndex,
    input.kind,
  );
  copyFileSync(localPath, target);
  return mediaItemFor(target, input);
}

async function downloadSource(
  input: MediaAcquisitionMaterializeInput,
  options: NodeMediaAcquisitionHostOptions,
): Promise<MediaAcquisitionArtifact> {
  const response = await (options.fetcher ?? fetch)(input.source, {
    signal: input.signal,
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while downloading ${input.source}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  const urlKind = mediaKindFromExtension(input.source);
  const contentKind = mediaKindFromContentType(contentType);
  if (contentKind !== "unknown" && contentKind !== input.kind) {
    throw new Error(
      `Downloaded ${input.source} returned ${contentType}, not ${input.kind} media.`,
    );
  }
  if (urlKind === "unknown" && contentKind === "unknown") {
    throw new Error(
      `Downloaded ${input.source} did not advertise a ${input.kind} media type.`,
    );
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) {
    throw new Error(`Downloaded empty response from ${input.source}`);
  }
  const extension = mediaExtensionFromUrlOrKind(input.source, input.kind);
  const target = join(
    options.outputDirectory,
    `${safePathPart(input.outputId)}_${String(input.outputIndex + 1).padStart(2, "0")}${extension}`,
  );
  writeFileSync(target, buffer);
  return mediaItemFor(target, input);
}

function mediaItemFor(
  localPath: string,
  input: MediaAcquisitionMaterializeInput,
): MediaAcquisitionArtifact {
  return {
    assetId: `${input.outputId}-${input.outputIndex + 1}`,
    title: basename(localPath),
    kind: input.kind,
    format: extname(localPath).replace(/^\./, "").toLowerCase(),
    ref: `local://${localPath}`,
    metadata: {
      stageOutputId: input.outputId,
      sourceRef: input.source,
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

function targetPath(
  outputDirectory: string,
  sourcePath: string,
  outputIndex: number,
  kind: MediaAcquisitionKind,
): string {
  const extension = mediaExtensionFromPath(sourcePath)
    || mediaExtensionFromKind(kind);
  return join(
    outputDirectory,
    `source_${String(outputIndex + 1).padStart(2, "0")}${extension}`,
  );
}

function safePathPart(value: unknown): string {
  return String(value ?? "value")
    .replace(/[^a-z0-9._-]+/gi, "_")
    .replace(/^_+|_+$/g, "") || "value";
}
