import type { ReadAdjustment } from "./shared/read-adjustments";

export type PreviewTimelineView =
  | "timeline"
  | "transcript"
  | "viewer"
  | "sound"
  | "clip";
export type PreviewTimelineFrameRequest = number | "playhead";

export interface PreviewTimelineArgs {
  fromFrame?: number;
  itemIds?: string[];
  limit?: number;
  offset?: number;
  timelineId?: string;
  toFrame?: number;
  tracks?: string[];
  viewerFrameCount?: number;
  viewerFrames?: PreviewTimelineFrameRequest[];
  views?: PreviewTimelineView[];
}

export interface PreviewTimelineState {
  /** Shortening is safe only after checking reference ambiguity beyond this page. */
  compactIds?: true;
  idPrefixCollisions?: string[];
  canvas: { height: number; width: number };
  durationFrames: number;
  editor?: {
    activeTimelineId?: string;
    asOf: "turn-start";
    playheadFrame?: number;
    selectedItemIds: string[];
    trackLocks: Array<{
      hidden: boolean;
      id: string;
      locked: boolean;
      muted: boolean;
      syncLock?: boolean;
    }>;
    zone?: { endFrameExclusive: number; startFrame: number };
  };
  fps: number;
  id: string;
  name: string;
  range: { fromFrame: number; toFrame: number };
}

export interface PreviewTimelineTrack {
  alias: string;
  omittedEntries?: { count: number; toFrame: null | number };
  autoSelect?: boolean;
  audioDucking?: unknown;
  effects?: Array<{
    assetId: string;
    durationFrames: number;
    enabled: boolean;
    /** Timeline frame; null when targetItemId is not on the timeline. */
    startFrame: null | number;
    id: string;
    propertyOverrides?: unknown;
    targetItemId?: string;
  }>;
  hidden: boolean;
  id: string;
  locked?: boolean;
  muted: boolean;
  name: null | string;
  order: number;
  solo?: boolean;
  syncLock?: boolean;
  trackType: "audio" | "video" | "caption";
}

export type PreviewTimelineEntry =
  | {
      assetId: string;
      enabled: boolean;
      id: string;
      kind: "audio-effect";
      target:
        | { kind: "item"; itemId: string }
        | { kind: "track"; trackId: string }
        | { kind: "master" };
    }
  | {
      asset?: { id: string; name: string; type: string };
      assetId?: string;
      audioState?: "off" | "embedded" | "none" | "unresolved";
      durationFrames?: number;
      enabled?: false;
      /** Audio settings, present only where they differ from the default. */
      fadeInFrames?: number;
      fadeOutFrames?: number;
      gainDb?: number;
      gainKeyframed?: true;
      muted?: true;
      groupIds?: string[];
      startFrame: number;
      id: string;
      itemType: string;
      kind: "item";
      sourceRange?: { end: number; start: number };
      speed?: number | "curve";
      timelineRange: { fromFrame: number; toFrame: number };
      trackAlias: string;
      trackId: string;
    }
  | {
      fromFrame: number;
      kind: "gap";
      timelineRange: { fromFrame: number; toFrame: number };
      trackAlias: string;
      trackId: string;
    }
  | {
      assetId: string;
      durationFrames: number;
      enabled: boolean;
      id: string;
      incomingItemId: string;
      incomingMissing?: true;
      kind: "transition";
      transitionType?: "audio-transition" | "pixel-transition";
      outgoingItemId: string;
      outgoingMissing?: true;
      /** Null when the incoming item is not on the timeline. */
      timelineRange: null | { fromFrame: number; toFrame: number };
      trackAlias: string;
      trackId: string;
    }
  | {
      durationFrames: number;
      startFrame: number;
      id: string;
      itemId?: string;
      assetId?: string;
      trackId?: string;
      kind: "marker";
      note: null | string;
      scope: "asset" | "item" | "project";
    };

export interface PreviewTimelineStructure {
  /** Canonical media links touching an item on this page, including peers outside the page. */
  clipLinks?: Array<{ id: string; itemIds: readonly string[] }>;
  /** Counts preserve canonical memberships omitted by the page budget. */
  manualGroups?: Array<{
    id: string;
    members: readonly { kind: "group" | "item"; id: string }[];
    memberCount: number;
  }>;
  manualGroupCount?: number;
  peerItems?: Array<{
    id: string;
    missing: boolean;
    track?: Pick<
      PreviewTimelineTrack,
      | "alias"
      | "id"
      | "hidden"
      | "muted"
      | "locked"
      | "autoSelect"
      | "solo"
      | "syncLock"
    >;
  }>;
  peerItemCount?: number;
  query?: {
    offset: number;
    limit: number;
    itemIds?: string[];
    tracks?: string[];
  };
  entries: PreviewTimelineEntry[];
  nextOffset?: number;
  totalEntries: number;
  tracks: PreviewTimelineTrack[];
}

export interface PreviewTimelineTranscriptEntry {
  asset: { id: string; name: string };
  itemId: string;
  sourceRange: { end: number; start: number };
  speakerId: null | string;
  text: string;
  timing?: "word" | "segment";
  timelineRange: { fromFrame: number; toFrame: number };
  trackAlias: string;
  trackId: string;
}

export interface PreviewTimelineTranscript {
  coverage: {
    candidateItemCount: number;
    coveredItemCount: number;
    missingItemIds: string[];
  };
  entries: PreviewTimelineTranscriptEntry[];
  maxEntries: number;
  reason?: string;
  status: "available" | "partial" | "unavailable";
  truncated: boolean;
}

export interface PreviewTimelineViewer {
  workspacePath?: string;
  cells?: Array<{ col: number; frame: number; row: number }>;
  error?: string;
  failedFrames?: Array<{ frame: number; errorMessage: string }>;
  fps?: number;
  frames: Array<{
    frame: number;
    timelineTimeMs: number;
    workspacePath?: string;
  }>;
  grid?: { cols: number; rows: number };
  height?: number;
  renderableDurationInFrames?: number;
  renderedBy?: "cloud" | "frontend" | "native";
  status: "available" | "partial" | "unavailable";
  timelineId: string;
  width?: number;
}

/** Half-open timeline frames; fractions mark where sound starts inside a frame. */
export interface PreviewTimelineSoundSegment {
  fromFrame: number;
  /** RMS level of the stretch, dBFS. */
  levelDb: number;
  /** Level of the last 50 ms, present only when the sound stopped without decaying. */
  tailDb?: number;
  toFrame: number;
}

export interface PreviewTimelineSoundTrack {
  alias: string;
  /** Rendered alone, exactly as it contributes to the mix. */
  filePath?: string;
  name?: string | null;
  /** Set when a long range merged pauses up to this length to stay an overview. */
  mergedPauseSeconds?: number;
  /** RMS dBFS for each whole second from the range start; short ranges only. */
  perSecondDb?: number[];
  segments: PreviewTimelineSoundSegment[];
  /** muted: silenced by mute or another track's solo. empty: nothing placed in the range. */
  status: "empty" | "muted" | "rendered";
  trackId: string;
}

/** Measurements of the audio as the native engine renders it; no judgment. */
export interface PreviewTimelineSound {
  error?: string;
  mix?: {
    filePath: string;
    /** Integrated loudness, null when the range is too quiet or short to gate. */
    lufs: number | null;
    peakDb: number;
    perSecondDb?: number[];
    silent: Array<{ fromFrame: number; toFrame: number }>;
    /** Set when a long range lists only silences at least this long. */
    silentMinimumSeconds?: number;
  };
  range: { fromFrame: number; toFrame: number };
  renderSeconds?: number;
  status: "available" | "unavailable";
  tracks: PreviewTimelineSoundTrack[];
}

/** A real render of the range and what its picture does on every frame. */
export interface PreviewTimelineClip {
  /** Runs of near-black frames, half-open. */
  black: Array<{ fromFrame: number; toFrame: number }>;
  /** Frames whose picture differs sharply from the frame before (cuts, flashes). */
  changes: number[];
  error?: string;
  filePath?: string;
  /** Host-owned browser URL for this rendered clip, when available. */
  playbackUrl?: string;
  hasSound?: boolean;
  height?: number;
  /** Black runs beyond the listed ones. */
  omittedBlack?: number;
  /** Sharp changes beyond the listed ones, when a range has too many to list. */
  omittedChanges?: number;
  range: { fromFrame: number; toFrame: number };
  renderSeconds?: number;
  status: "available" | "unavailable";
  width?: number;
}

export interface PreviewTimelineResult {
  adjustments?: ReadAdjustment[];
  clip?: PreviewTimelineClip;
  sound?: PreviewTimelineSound;
  state: PreviewTimelineState;
  timeline?: PreviewTimelineStructure;
  transcript?: PreviewTimelineTranscript;
  viewer?: PreviewTimelineViewer;
  views: PreviewTimelineView[];
}
