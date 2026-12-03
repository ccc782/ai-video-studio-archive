export type DesktopLocalAssetLocator = {
    assetId: string;
    kind: "linked-local" | "managed-local";
    localPath: string;
    projectId: null | string;
    /** Durable, monotonically increasing revision for path/availability changes. */
    sourceRevision?: number;
};
export type LocalAssetAvailability = "missing" | "ready" | "unreadable";
export type AssetLocatorChanged = {
    assetId: string;
    projectId?: string;
    availability?: LocalAssetAvailability | "not-recorded";
    change: "deleted" | "missing" | "restored" | "unreadable" | "upserted";
    sourceRevision?: number;
};
export type LocalAssetSourceFailureReason = "download_failed" | "invalid_asset_id" | "invalid_input" | "missing" | "no_source" | "not_file" | "not_recorded" | "permission_denied" | "superseded" | "unreadable" | "unsupported_url" | "write_failed";
export type AssetMaterializationFailureReason = "download_failed" | "invalid_input" | "missing_terminal_event" | "unexpected_error" | "unsupported_url" | "write_failed";
export type AssetMaterializationFailureStage = "download_body" | "download_verify" | "download_write" | "file_finalize" | "file_prepare" | "input_validation" | "locator_persist" | "request_headers" | "response_validation" | "unexpected" | "url_validation";
export type AssetMaterializationFailureCode = "content_length_mismatch" | "expected_size_mismatch" | "download_read_failed" | "download_read_stalled" | "download_write_failed" | "download_write_stalled" | "file_close_failed" | "file_close_timeout" | "file_rename_failed" | "file_rename_timeout" | "file_sync_failed" | "http_error" | "invalid_byte_range" | "invalid_input" | "locator_persist_failed" | "locator_persist_timeout" | "media_directory_create_failed" | "partial_file_open_failed" | "request_failed" | "response_body_missing" | "response_header_timeout" | "resume_restart_failed" | "unexpected_error" | "unsupported_url";
export type AssetMaterializationReport = {
    attemptCount: number;
    bytesDownloaded: number;
    /** 在最终结果之前放弃的备用下载地址数量；没有备用地址时为 0。 */
    candidateFallbacks: number;
    /** 最终结果所用地址在候选列表中的位置；未发起下载时为 null。 */
    candidateIndex: null | number;
    /** 最终结果所用地址的来源；未发起下载时为 null。 */
    downloadSource: AssetDownloadSource | null;
    durationMs: number;
    failureCode: AssetMaterializationFailureCode | null;
    failureReason: AssetMaterializationFailureReason | null;
    failureStage: AssetMaterializationFailureStage | null;
    httpStatus: number | null;
    inFlightReused: boolean;
    lastProgressAgeMs: number;
    materializationId: string;
    outcome: "failed" | "ready";
    resumeOffsetBytes: number;
    resumeUsed: boolean;
    reused: boolean;
    retryable: boolean | null;
    systemErrorCode: null | string;
    totalBytes: null | number;
};
export type DesktopLocalAssetSourceResult = {
    locatorKind?: DesktopLocalAssetLocator["kind"];
    materialization?: AssetMaterializationReport;
    message: string;
    ok: false;
    reason: LocalAssetSourceFailureReason;
    sourceRevision?: number;
    status?: number;
} | {
    locator: DesktopLocalAssetLocator;
    materialization?: AssetMaterializationReport;
    ok: true;
    url: string;
};
export type DesktopResolvedLocalAssetSource = Extract<DesktopLocalAssetSourceResult, {
    ok: true;
}>;
export interface DesktopUnavailableLocalAssetSource {
    assetId: string;
    locatorKind?: DesktopLocalAssetLocator["kind"];
    reason: Extract<LocalAssetSourceFailureReason, "missing" | "not_file" | "not_recorded" | "permission_denied" | "unreadable">;
    sourceRevision: number;
}
export interface DesktopLocalAssetSourcesResult {
    missingAssetIds: string[];
    sources: DesktopResolvedLocalAssetSource[];
    /** The request became stale while its source list was being resolved. */
    superseded?: boolean;
    /**
     * Complete per-request unavailability. Optional for compatibility with an
     * older preload during a rolling Desktop update; missingAssetIds remains the
     * legacy subset containing paths that no longer exist.
     */
    unavailableSources?: DesktopUnavailableLocalAssetSource[];
}
/** 备用下载地址允许的来源。埋点只上报这些枚举值，未知来源的地址直接丢弃。 */
export declare const ALTERNATE_DOWNLOAD_SOURCES: readonly ["cdn", "volcengine"];
export type AlternateDownloadSource = (typeof ALTERNATE_DOWNLOAD_SOURCES)[number];
/** canonical 是权威 remoteUrl，由 materializer 内部追加。 */
export type AssetDownloadSource = AlternateDownloadSource | "canonical";
export declare function isAlternateDownloadSource(value: unknown): value is AlternateDownloadSource;
/** 备用下载地址：只用于下载，不参与 sourceVersion，也不决定本地文件名。 */
export interface AssetDownloadCandidate {
    source: AlternateDownloadSource;
    url: string;
}
export interface EnsureLocalAssetSourceInput {
    assetId: string;
    /**
     * 在 remoteUrl 之前依次尝试的备用地址。任一失败都会回退到下一个，
     * remoteUrl 始终是最后的兜底。
     */
    downloadCandidates?: AssetDownloadCandidate[];
    /**
     * 权威副本的字节数。备用地址的下载结果必须与之相等，否则回退；
     * 缺失或不是正整数时不使用任何备用地址。
     */
    expectedBytes?: number;
    filename?: string;
    /** Store a newly downloaded source beside its Stored Project asset JSON. */
    projectAssetType?: "audio" | "gif" | "image" | "svg" | "video";
    projectId: string;
    remoteUrl?: null | string;
    /**
     * 生成产物下载：即使没有备用地址，也在 ready / failed 事件里附带来源（只有
     * remoteUrl 时为 canonical）和总耗时，供埋点对比 S3 与备用来源。
     */
    reportDownloadSource?: boolean;
    /** Stable, path-free identity for the remote bytes (content/key/URL hash). */
    sourceVersion?: string;
}
export interface CloneLocalAssetLocatorsInput {
    assetIdMap: Record<string, string>;
    sourceProjectId: string;
    targetProjectId: string;
}
export interface CloneLocalAssetLocatorsResult {
    clonedAssetIds: string[];
    failedSourceAssetIds: string[];
}
