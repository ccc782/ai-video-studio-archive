export const mediaCollectionKinds = ["video", "image", "audio"] as const;

export type MediaCollectionKind = typeof mediaCollectionKinds[number];

export type MediaCollectionLimits = Readonly<{
  maxHttpSources: number;
  maxMediaLinksPerPage: number;
  pageFetchTimeoutMs: number;
  mediaFetchTimeoutMs: number;
  totalCollectionTimeoutMs: number;
}>;

export const defaultMediaCollectionLimits: MediaCollectionLimits = {
  maxHttpSources: 5,
  maxMediaLinksPerPage: 3,
  pageFetchTimeoutMs: 10_000,
  mediaFetchTimeoutMs: 30_000,
  totalCollectionTimeoutMs: 90_000,
};

export type MediaCollectionRequest = Readonly<{
  runId: string;
  stageId: string;
  sources: readonly string[];
  output: Readonly<{
    outputId: string;
    kind: MediaCollectionKind;
    expectedCount: number;
  }>;
  manifestOutputId: string;
  limits?: Partial<MediaCollectionLimits>;
}>;

export type MediaCollectionArtifact = Readonly<{
  assetId: string;
  title: string;
  kind: MediaCollectionKind | "text";
  format: string;
  ref: string;
  metadata: Readonly<Record<string, string | number | boolean | readonly string[]>>;
}>;

export type MediaCollectionSourceError = Readonly<{
  source: string;
  message: string;
}>;

export type MediaCollectionManifest = Readonly<{
  stageId: string;
  outputId: string;
  kind: MediaCollectionKind;
  sources: readonly string[];
  importedItems: readonly MediaCollectionArtifact[];
  errors: readonly MediaCollectionSourceError[];
}>;

export type MediaCollectionOutput = Readonly<{
  id: string;
  kind: MediaCollectionKind | "text";
  status: "completed" | "failed";
  items: readonly MediaCollectionArtifact[];
  error?: Readonly<{ message: string }>;
}>;

export type MediaCollectionResult =
  | Readonly<{
      status: "completed";
      stageId: string;
      summary: string;
      output: MediaCollectionOutput;
      manifestOutput: MediaCollectionOutput;
    }>
  | Readonly<{
      status: "failed";
      stageId: string;
      summary: string;
      error: Readonly<{
        code:
          | "MEDIA_COLLECTION_NO_USABLE_SOURCE"
          | "MEDIA_COLLECTION_CANCELLED";
        message: string;
        details: readonly MediaCollectionSourceError[];
      }>;
      output: MediaCollectionOutput;
      manifestOutput: MediaCollectionOutput;
    }>;
