export const mediaAcquisitionKinds = ["video", "image", "audio"] as const;

export type MediaAcquisitionKind = typeof mediaAcquisitionKinds[number];

export type MediaAcquisitionRequest = Readonly<{
  runId: string;
  stageId: string;
  sources: readonly string[];
  output: Readonly<{
    outputId: string;
    kind: MediaAcquisitionKind;
    expectedCount: number;
  }>;
}>;

export type MediaAcquisitionArtifact = Readonly<{
  assetId: string;
  title: string;
  kind: MediaAcquisitionKind;
  format: string;
  ref: string;
  metadata: Readonly<Record<string, string | number | boolean | readonly string[]>>;
}>;

export type MediaAcquisitionSourceError = Readonly<{
  source: string;
  message: string;
}>;

export type MediaAcquisitionOutput = Readonly<{
  id: string;
  kind: MediaAcquisitionKind;
  status: "completed" | "failed";
  items: readonly MediaAcquisitionArtifact[];
  error?: Readonly<{ message: string }>;
}>;

export type MediaAcquisitionResult =
  | Readonly<{
      status: "completed";
      stageId: string;
      summary: string;
      output: MediaAcquisitionOutput;
    }>
  | Readonly<{
      status: "failed";
      stageId: string;
      summary: string;
      error: Readonly<{
        code: "MEDIA_ACQUISITION_NO_USABLE_SOURCE" | "MEDIA_ACQUISITION_CANCELLED";
        message: string;
        details: readonly MediaAcquisitionSourceError[];
      }>;
      output: MediaAcquisitionOutput;
    }>;
