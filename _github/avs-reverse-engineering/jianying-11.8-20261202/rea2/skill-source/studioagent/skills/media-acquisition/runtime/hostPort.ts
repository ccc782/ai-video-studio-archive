import type {
  MediaAcquisitionArtifact,
  MediaAcquisitionKind,
} from "./contracts";

export type MediaAcquisitionMaterializeInput = Readonly<{
  source: string;
  outputId: string;
  outputIndex: number;
  kind: MediaAcquisitionKind;
  signal?: AbortSignal;
}>;

export interface MediaAcquisitionHostPort {
  materialize(
    input: MediaAcquisitionMaterializeInput,
  ): Promise<MediaAcquisitionArtifact | undefined>;
}
