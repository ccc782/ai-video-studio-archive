import type {
  MediaCollectionArtifact,
  MediaCollectionKind,
  MediaCollectionManifest,
} from "./contracts";

export type MediaCollectionLocalInput = Readonly<{
  source: string;
  outputId: string;
  outputIndex: number;
  kind: MediaCollectionKind;
  signal?: AbortSignal;
}>;

export type MediaCollectionFetchInput = Readonly<{
  url: string;
  signal: AbortSignal;
}>;

export type MediaCollectionFetchResult = Readonly<{
  url: string;
  status: number;
  statusText: string;
  contentType: string;
  body: Uint8Array;
}>;

export type MediaCollectionPersistInput = Readonly<{
  source: string;
  body: Uint8Array;
  outputId: string;
  outputIndex: number;
  kind: MediaCollectionKind;
}>;

export interface MediaCollectionHostPort {
  importLocal(
    input: MediaCollectionLocalInput,
  ): Promise<MediaCollectionArtifact | undefined>;
  fetch(
    input: MediaCollectionFetchInput,
  ): Promise<MediaCollectionFetchResult>;
  persistMedia(
    input: MediaCollectionPersistInput,
  ): Promise<MediaCollectionArtifact>;
  persistManifest(
    manifest: MediaCollectionManifest,
  ): Promise<MediaCollectionArtifact>;
  now?(): number;
}
