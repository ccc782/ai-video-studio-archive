import { e6 as validateFileSourceFilename, e7 as FileSourceError, f as fileSourcePath, e8 as withPinnedDirectory, e9 as sourceFs, F as FileSourceStore, eu as isEqual, aY as isSensitiveFileSourceName, dS as isProjectFileSourcePath, e as extractErrorMessage, ci as getErrorCode, n as checkReadableLocalFile, j$ as safePathSegment, s as safeFilename, k0 as remoteFilename } from "./file-ref-args-DuLev8h5.js";
import { randomUUID, createHash } from "node:crypto";
import path__default, { join as join$1 } from "node:path";
import { realpath, stat, unlink as unlink$1, mkdir as mkdir$1, rename as rename$1 } from "node:fs/promises";
import { statSync as statSync$1 } from "node:fs";
import { statSync } from "fs";
import { unlink, mkdir, open, rename } from "fs/promises";
import { join } from "path";
const FILE_SOURCE_WINDOW_BYTES = 4 * 1024 ** 2;
function resolveFileSourceRecord(projectPath, asset) {
  validateFileSourceFilename(asset.filename);
  if (!asset.path || !asset.sourceRevision || !asset.fullContentSha256)
    throw new FileSourceError(
      "source-revision-unavailable",
      "This file has no saved source revision on this device. Choose the file again."
    );
  if (asset.path !== fileSourcePath(projectPath, asset.id, asset.sourceRevision))
    throw new FileSourceError(
      "unsafe-source-path",
      "The source path does not match this saved project revision."
    );
  return {
    assetId: asset.id,
    filename: asset.filename,
    fullContentSha256: asset.fullContentSha256,
    mimeType: asset.mimeType,
    path: asset.path,
    sizeBytes: asset.sizeBytes,
    sourceRevision: asset.sourceRevision
  };
}
function readFileSourceBytes(projectPath, asset, options = {}) {
  return new FileSourceStore(projectPath, {
    maxReadBytes: FILE_SOURCE_WINDOW_BYTES
  }).read(resolveFileSourceRecord(projectPath, asset), options);
}
function copyVerifiedFileSource(projectPath, asset, destination, signal) {
  return new FileSourceStore(projectPath).copyTo(
    resolveFileSourceRecord(projectPath, asset),
    destination,
    signal
  );
}
async function publishVerifiedFileSource(projectPath, asset, destination, options) {
  if (!path__default.isAbsolute(destination) || destination !== path__default.normalize(destination))
    throw new FileSourceError(
      "unsafe-source-path",
      "An absolute normalized copy destination is required."
    );
  await withPinnedDirectory(
    path__default.dirname(destination),
    async (directory) => {
      const temporary = path__default.join(directory, `.chatcut-copy-${randomUUID()}`);
      const target = path__default.join(directory, path__default.basename(destination));
      const output = await sourceFs.open(temporary, "wx", 384);
      let published = false;
      try {
        await copyVerifiedFileSource(
          projectPath,
          asset,
          output,
          options.signal
        );
        await output.sync();
        options.signal?.throwIfAborted();
        if (options.replace) {
          const existing = await sourceFs.lstat(target).catch((error) => {
            if (error.code === "ENOENT") return null;
            throw error;
          });
          if (existing && !existing.isFile())
            throw new FileSourceError(
              "EISDIR",
              "A folder or link already uses that name."
            );
          await sourceFs.rename(temporary, target, { replace: true });
        } else {
          await sourceFs.link(temporary, target);
        }
        published = true;
      } finally {
        await output.close();
        if (!published || !options.replace)
          await sourceFs.unlink(temporary).catch((error) => {
            if (error.code !== "ENOENT") throw error;
          });
      }
    },
    { writable: true }
  );
}
function fileSourceIdentity(asset) {
  if (!isRecord(asset) || asset.type !== "file") return null;
  return JSON.stringify([
    asset.type,
    asset.path,
    asset.sourceRevision,
    asset.fullContentSha256,
    asset.sizeBytes
  ]);
}
function createMemoryProjectPatch(before, after) {
  if (before.projectId !== after.projectId)
    throw new Error(
      `Project changed before persistence (baseline ${before.projectId}, edited ${after.projectId})`
    );
  const changes = [];
  function visit(previous, next, path) {
    if (previous === next) return;
    if (Array.isArray(previous) && Array.isArray(next) && isEqual(previous, next))
      return;
    if (isRecord(previous) && isRecord(next)) {
      for (const key of Object.keys(previous)) {
        if (!Object.hasOwn(next, key))
          changes.push({ path: [...path, key], remove: true });
      }
      for (const key of Object.keys(next))
        visit(previous[key], next[key], [...path, key]);
      return;
    }
    changes.push({ path, value: next });
  }
  visit(before, after, []);
  const fileSources = {};
  const fileSourceAssets = [];
  for (const id of /* @__PURE__ */ new Set([
    ...Object.keys(before.assets),
    ...Object.keys(after.assets)
  ])) {
    const previous = fileSourceIdentity(before.assets[id]);
    const next = fileSourceIdentity(after.assets[id]);
    if (previous !== next) {
      const oldAsset = before.assets[id];
      const newAsset = after.assets[id];
      if (oldAsset?.type === "file" && newAsset?.type === "file" && oldAsset.sourceRevision === newAsset.sourceRevision)
        throw new Error(
          "A changed file source requires a fresh source revision."
        );
      fileSources[id] = previous;
      if (oldAsset?.type === "file") fileSourceAssets.push(oldAsset);
    }
  }
  return {
    projectId: after.projectId,
    changes,
    ...Object.keys(fileSources).length ? { fileSources, fileSourceAssets } : {}
  };
}
function applyMemoryProjectPatch(project, patch) {
  if (patch.projectId !== project.projectId || !Array.isArray(patch.changes)) {
    throw new Error(
      `Project changed before persistence (open ${project.projectId}, patch ${patch.projectId})`
    );
  }
  for (const [id, expected] of Object.entries(patch.fileSources ?? {})) {
    if (fileSourceIdentity(project.assets[id]) !== expected || expected === null && project.assets[id] !== void 0) {
      throw Object.assign(
        new Error(
          "The file source changed before persistence. Read the current revision and retry."
        ),
        {
          code: "file-source-conflict"
        }
      );
    }
  }
  const result = { ...project };
  const copied = new WeakSet([result]);
  for (const change of patch.changes) {
    if (!Array.isArray(change.path) || change.path.length === 0 || change.path.some(
      (key2) => typeof key2 !== "string" || ["__proto__", "prototype", "constructor"].includes(key2)
    ))
      throw new Error("Invalid Memory Project patch path");
    let parent = result;
    for (const key2 of change.path.slice(0, -1)) {
      const child = parent[key2];
      if (!isRecord(child))
        throw new Error("Invalid Memory Project patch parent");
      if (!copied.has(child)) {
        parent[key2] = { ...child };
        copied.add(parent[key2]);
      }
      parent = parent[key2];
    }
    const key = change.path.at(-1);
    if (change.remove) delete parent[key];
    else parent[key] = change.value;
  }
  if (result.projectId !== project.projectId)
    throw new Error(
      `Project changed before persistence (open ${project.projectId}, result ${result.projectId})`
    );
  for (const id of /* @__PURE__ */ new Set([
    ...Object.keys(project.assets),
    ...Object.keys(result.assets)
  ])) {
    if (fileSourceIdentity(project.assets[id]) !== fileSourceIdentity(result.assets[id]) && !Object.hasOwn(patch.fileSources ?? {}, id)) {
      throw new Error(
        "File source changes require an expected source revision."
      );
    }
  }
  return result;
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}
const LOCAL_FILE_PATH_HINT = 'Pass "filePath" as an absolute path to an existing regular local file on this device.';
function checkSensitiveSourceNames(filePath, allowSensitiveName, ...names) {
  if (!allowSensitiveName && names.some(isSensitiveFileSourceName))
    throw Object.assign(
      new Error(
        `Not added: local file ${JSON.stringify(filePath)} looks like keys or passwords. Use allowSensitiveName:true for explicitly requested retention; agent text inspection still excludes its contents.`
      ),
      {
        code: "sensitive-source-name",
        hint: "Use allowSensitiveName:true for explicitly requested retention, or choose another local file."
      }
    );
}
async function resolveSelectedFilePath(filePath, signal) {
  signal?.throwIfAborted();
  if (!path__default.isAbsolute(filePath))
    throw Object.assign(
      new Error(
        `Cannot import local path ${JSON.stringify(filePath)}: "filePath" must be an absolute path to a local file.`
      ),
      { code: "unsafe-source-path", hint: LOCAL_FILE_PATH_HINT }
    );
  let checkedPath = filePath;
  let metadata;
  try {
    checkedPath = await realpath(filePath);
    metadata = await stat(checkedPath);
  } catch (cause) {
    throw Object.assign(
      new Error(
        `Cannot access local file ${JSON.stringify(checkedPath)}: ${cause instanceof Error ? cause.message : String(cause)}`,
        { cause }
      ),
      {
        ...cause instanceof Error && "code" in cause && typeof cause.code === "string" ? { code: cause.code } : {},
        hint: LOCAL_FILE_PATH_HINT
      }
    );
  }
  signal?.throwIfAborted();
  if (!metadata.isFile())
    throw Object.assign(
      new Error(
        `Cannot import local path ${JSON.stringify(checkedPath)}: expected a regular file${metadata.isDirectory() ? ", but this path is a directory" : ""}.`
      ),
      { code: "not-regular-source", hint: LOCAL_FILE_PATH_HINT }
    );
  return checkedPath;
}
const prepared = /* @__PURE__ */ new Map();
async function prepareSelectedRetainedFile(projectPath, input) {
  if (input.bytes !== void 0) return prepareRetainedFile(projectPath, input);
  const sourceFilename = path__default.basename(input.sourcePath);
  checkSensitiveSourceNames(
    input.sourcePath,
    input.allowSensitiveName,
    sourceFilename,
    input.filename ?? sourceFilename
  );
  const sourcePath = await resolveSelectedFilePath(
    input.sourcePath,
    input.signal
  );
  checkSensitiveSourceNames(
    sourcePath,
    input.allowSensitiveName,
    path__default.basename(sourcePath)
  );
  return prepareRetainedFile(projectPath, {
    ...input,
    sourcePath,
    filename: input.filename ?? sourceFilename
  });
}
async function prepareRetainedFile(projectPath, input) {
  if ([...prepared.values()].filter(
    (entry) => entry.projectPath === path__default.resolve(projectPath)
  ).length >= 256)
    throw new Error(
      "This Project has reached its pending file candidate limit."
    );
  const store = new FileSourceStore(projectPath);
  const staging = {
    assetId: input.assetId ?? randomUUID(),
    sourceRevision: randomUUID(),
    expectedRevision: input.expectedRevision,
    expectedSourceIdentity: input.expectedSourceIdentity,
    filename: input.filename,
    allowSensitiveName: input.allowSensitiveName,
    signal: input.signal,
    onProgress: input.onProgress
  };
  const candidate = input.bytes !== void 0 ? await store.stageBytes({
    ...staging,
    filename: input.filename,
    bytes: input.bytes
  }) : await store.stage({
    ...staging,
    sourcePath: input.sourcePath
  });
  const record = await store.promote(candidate, input.signal);
  const publicationId = randomUUID();
  const body = {
    id: record.assetId,
    type: "file",
    filename: record.filename,
    ...record.provenance?.originalFilename ? { originalFilename: record.provenance.originalFilename } : {},
    path: record.path,
    fullContentSha256: record.fullContentSha256,
    sizeBytes: record.sizeBytes,
    sourceRevision: record.sourceRevision,
    mimeType: record.mimeType,
    publicationId,
    needSpeechTranscribe: false
  };
  prepared.set(publicationId, {
    projectId: input.projectId,
    projectPath: path__default.resolve(projectPath),
    candidate,
    record,
    body: structuredClone(body)
  });
  return body;
}
async function validatePreparedFile(projectPath, projectId, body) {
  const publication = body.publicationId && prepared.get(body.publicationId);
  if (!publication || publication.projectId !== projectId || publication.projectPath !== path__default.resolve(projectPath))
    throw new Error(
      "The prepared file receipt does not belong to this Project session. Prepare the source again."
    );
  for (const field of [
    "id",
    "type",
    "filename",
    "originalFilename",
    "useError",
    "path",
    "fullContentSha256",
    "sizeBytes",
    "sourceRevision"
  ])
    if (body[field] !== publication.body[field])
      throw new Error("The prepared source receipt was modified.");
  await new FileSourceStore(projectPath).validatePrepared(publication.record);
  publication.verified = true;
}
async function completePreparedFile(projectPath, projectId, publicationId) {
  const publication = prepared.get(publicationId);
  if (!publication || publication.projectId !== projectId || publication.projectPath !== path__default.resolve(projectPath))
    return;
  const store = new FileSourceStore(projectPath);
  await store.discard(publication.candidate);
  prepared.delete(publicationId);
}
async function prepareRetainedFileRevision(projectPath, projectId, asset) {
  const store = new FileSourceStore(projectPath);
  let record;
  try {
    record = await store.getRecord(asset.id, asset.sourceRevision);
  } catch (error) {
    if (error.code !== "ENOENT" || !isProjectFileSourcePath(asset.path, projectPath))
      throw error;
  }
  if (record && (record.fullContentSha256 !== asset.fullContentSha256 || record.sizeBytes !== asset.sizeBytes))
    throw new Error(
      "The retained revision no longer matches its history evidence."
    );
  const sourcePath = asset.path;
  if (!sourcePath)
    throw new Error("This revision has no retained source bytes.");
  const body = await prepareRetainedFile(projectPath, {
    projectId,
    assetId: asset.id,
    filename: asset.filename,
    sourcePath,
    allowSensitiveName: true
  });
  if (body.fullContentSha256 !== asset.fullContentSha256 || body.sizeBytes !== asset.sizeBytes)
    throw new Error(
      "The retained source changed; its history cannot overwrite the current file."
    );
  return body;
}
function forgetPreparedFileRecovery(projectPath, projectId, candidateId) {
  for (const [id, entry] of prepared)
    if (entry.projectId === projectId && entry.projectPath === path__default.resolve(projectPath) && entry.candidate.candidateId === candidateId)
      prepared.delete(id);
}
function hasVerifiedPreparedFile(projectPath, projectId, asset) {
  return [...prepared.values()].some(
    (entry) => entry.verified && entry.projectId === projectId && entry.projectPath === path__default.resolve(projectPath) && entry.body.id === asset.id && entry.body.path === asset.path && entry.body.sourceRevision === asset.sourceRevision && entry.body.fullContentSha256 === asset.fullContentSha256 && entry.body.sizeBytes === asset.sizeBytes
  );
}
async function bindPreparedFileBases(projectPath, before, after) {
  const store = new FileSourceStore(projectPath);
  for (const asset of Object.values(after.assets)) {
    if (asset.type !== "file") continue;
    const prior = before.assets[asset.id];
    if (fileSourceIdentity(prior) === fileSourceIdentity(asset)) continue;
    const entry = [...prepared.values()].find(
      (candidate) => candidate.projectPath === path__default.resolve(projectPath) && candidate.projectId === after.projectId && candidate.body.id === asset.id && candidate.body.sourceRevision === asset.sourceRevision && candidate.body.path === asset.path && candidate.body.fullContentSha256 === asset.fullContentSha256 && candidate.body.sizeBytes === asset.sizeBytes
    );
    if (!entry)
      throw Object.assign(
        new Error(
          "A new file source requires a live prepared receipt; its recovery candidate was abandoned or changed."
        ),
        { code: "source-publication-abandoned" }
      );
    if (prior?.type !== "file") continue;
    entry.candidate = await store.bindCandidateBase(
      entry.candidate.candidateId,
      {
        expectedRevision: prior.sourceRevision,
        expectedSourceIdentity: fileSourceIdentity(prior)
      }
    );
  }
}
function getPreparedFileSourcePaths(projectPath) {
  const paths = /* @__PURE__ */ new Set();
  for (const entry of prepared.values())
    if (entry.projectPath === path__default.resolve(projectPath)) {
      paths.add(entry.body.path);
      paths.add(entry.record.path);
    }
  return paths;
}
function fileSourceProblem(error) {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : void 0;
  const problem = code === "source-revision-unavailable" || code === "unsafe-source-path" ? "not-here" : code === "ENOENT" || code === "ENOTDIR" ? "missing" : code === "EACCES" || code === "EPERM" ? "denied" : code === "source-changed" ? "changed" : "failed";
  return {
    ...code ? { errorCode: code } : {},
    message: error instanceof Error ? error.message : String(error),
    ok: false,
    problem
  };
}
async function observeFileSource(projectPath, asset, options = {}) {
  const base = { assetId: asset.id, sourceRevision: asset.sourceRevision };
  try {
    if (!asset.path) return { ...base, availability: "missing" };
    const record = resolveFileSourceRecord(projectPath, asset);
    const store = new FileSourceStore(projectPath);
    if (options.verify) await store.validate(record);
    else await store.observeMetadata(record);
    return {
      ...base,
      availability: "available",
      integrity: options.verify ? "verified" : "not-verified"
    };
  } catch (error) {
    const failure = fileSourceProblem(error);
    return {
      ...base,
      availability: failure.problem,
      errorCode: failure.errorCode,
      message: failure.message
    };
  }
}
async function observeProjectFileSources(projectPath, project) {
  const observations = [];
  for (const asset of Object.values(project.assets))
    if (asset.type === "file")
      observations.push(await observeFileSource(projectPath, asset));
  return observations;
}
const ALTERNATE_DOWNLOAD_SOURCES = ["cdn", "volcengine"];
function isAlternateDownloadSource(value) {
  return ALTERNATE_DOWNLOAD_SOURCES.includes(value);
}
const materializationListeners = /* @__PURE__ */ new Set();
const materializations = /* @__PURE__ */ new Map();
const pendingSourceRequests = /* @__PURE__ */ new Map();
const DOWNLOAD_STALL_MS = 15e3;
const RESPONSE_HEADER_TIMEOUT_MS = 3e4;
const FINALIZE_TIMEOUT_MS = 6e4;
const FILE_OPERATION_TIMEOUT_MS = 3e4;
const MAX_DOWNLOAD_ATTEMPTS = 3;
const ALTERNATE_DOWNLOAD_ATTEMPTS = 2;
const MAX_DOWNLOAD_CANDIDATES = 4;
const RETRY_BASE_DELAY_MS = 500;
const MAX_CONCURRENT_DOWNLOADS = 4;
let activeDownloads = 0;
const waitingForDownloadSlot = [];
function subscribeToAssetMaterializationProgress(listener) {
  materializationListeners.add(listener);
  return () => materializationListeners.delete(listener);
}
async function waitForAssetMaterialization(assetId) {
  while (true) {
    const pending = [...pendingSourceRequests].filter(([, request]) => request.assetId === assetId).map(([work]) => work);
    if (pending.length === 0) return;
    await Promise.allSettled(pending);
  }
}
function listActiveMaterializations(projectId) {
  return [
    ...new Set(
      [...pendingSourceRequests.values()].filter((request) => !projectId || request.projectId === projectId).map((request) => request.assetId)
    )
  ];
}
async function materializeRemoteAsset(input, deps) {
  if (typeof input.projectId !== "string")
    return materializeRemoteAssetUnlocked(input, deps);
  try {
    return await deps.host.withProjectWrite(
      input.projectId,
      () => materializeRemoteAssetUnlocked(input, deps)
    );
  } catch (error) {
    deps.signal?.throwIfAborted();
    return attachThumbnailFailure({
      message: extractErrorMessage(error),
      ok: false,
      reason: "write_failed"
    });
  }
}
async function materializeRemoteAssetUnlocked(input, deps) {
  if (typeof input.assetId !== "string" || typeof input.projectId !== "string")
    return materializeSource(input, deps);
  const work = Promise.resolve().then(() => materializeSource(input, deps));
  pendingSourceRequests.set(work, {
    assetId: input.assetId,
    projectId: input.projectId
  });
  try {
    return await work;
  } finally {
    pendingSourceRequests.delete(work);
  }
}
async function materializeSource(input, deps) {
  if (typeof input.assetId !== "string" || input.assetId.trim().length === 0 || typeof input.projectId !== "string" || input.projectId.trim().length === 0 || typeof input.remoteUrl !== "string" || input.remoteUrl.trim().length === 0) {
    return attachThumbnailFailure({
      message: "assetId, projectId, and remoteUrl are required",
      ok: false,
      reason: "invalid_input"
    });
  }
  const sourceVersion = normalizeSourceVersion(
    input.sourceVersion,
    input.remoteUrl
  );
  deps.signal?.throwIfAborted();
  const key = deps.directory ? `${input.assetId}\0${deps.directory}` : input.assetId;
  const pendingDownload = materializations.get(key);
  if (pendingDownload?.sourceVersion === sourceVersion) {
    const reused = await pendingDownload.work;
    deps.host.logDiagnostic({
      eventName: "desktop.asset_materialization_inflight_reused",
      fields: {
        assetId: input.assetId,
        inFlightReused: true,
        materializationId: reused.materialization.materializationId,
        outcome: reused.materialization.outcome,
        projectId: input.projectId
      },
      level: "info"
    });
    return {
      ...reused,
      materialization: {
        ...reused.materialization,
        inFlightReused: true
      }
    };
  }
  if (pendingDownload) {
    const queued = pendingDownload.work.then(
      () => materializeRemoteAsset(input, deps),
      () => materializeRemoteAsset(input, deps)
    );
    return queued;
  }
  const run = createMaterializationRun(
    input.assetId,
    input.projectId,
    deps.host,
    deps.signal
  );
  const expectedBytes = normalizeExpectedBytes(input.expectedBytes);
  const work = runMaterialization(
    {
      assetId: input.assetId,
      // 没有合法的权威字节数就无法校验备用来源，此时完全不用备用地址
      downloadCandidates: expectedBytes === void 0 ? [] : normalizeDownloadCandidates(
        input.downloadCandidates,
        input.remoteUrl
      ),
      expectedBytes,
      filename: input.filename,
      projectAssetType: input.projectAssetType,
      projectId: input.projectId,
      remoteUrl: input.remoteUrl,
      reportDownloadSource: input.reportDownloadSource === true,
      sourceVersion
    },
    deps,
    run
  ).then((outcome) => ({
    ...outcome,
    materialization: run.getReport()
  }));
  const entry = { sourceVersion, work };
  materializations.set(key, entry);
  try {
    return await work;
  } finally {
    if (materializations.get(key) === entry) {
      materializations.delete(key);
    }
  }
}
async function runMaterialization(input, deps, run) {
  try {
    const result = await downloadRemoteAsset(input, deps, run);
    if (!run.isTerminal()) {
      const message = result.ok ? "Asset materialization finished without reporting completion" : result.message;
      run.fail(message, "missing_terminal_event", 0, null, void 0, {
        failureCode: "unexpected_error",
        failureStage: "unexpected"
      });
    }
    return result;
  } catch (error) {
    const message = `Asset materialization failed unexpectedly: ${extractErrorMessage(error)}`;
    run.fail(message, "unexpected_error", 0, null, void 0, {
      failureCode: "unexpected_error",
      failureStage: "unexpected",
      systemErrorCode: getErrorCode(error)
    });
    deps.signal?.throwIfAborted();
    return { message, ok: false, reason: "download_failed" };
  }
}
async function downloadRemoteAsset(input, deps, run) {
  const { assetId, projectId } = input;
  run.emit({
    assetId,
    bytesDownloaded: 0,
    phase: "queued",
    progress: 0,
    projectId,
    totalBytes: null
  });
  let url;
  try {
    url = new URL(input.remoteUrl);
  } catch {
    const result = {
      message: "remoteUrl is invalid",
      ok: false,
      reason: "invalid_input"
    };
    run.fail(result.message, result.reason, 0, null, void 0, {
      failureCode: "invalid_input",
      failureStage: "url_validation"
    });
    return result;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    const result = {
      message: "Only http(s) asset URLs can be mirrored locally",
      ok: false,
      reason: "unsupported_url"
    };
    run.fail(result.message, result.reason, 0, null, void 0, {
      failureCode: "unsupported_url",
      failureStage: "url_validation"
    });
    return result;
  }
  const existingSource = deps.getLocalSource(assetId);
  const existingPath = existingSource?.localPath;
  const existing = existingPath ? checkReadableLocalFile(existingPath) : null;
  const existingVersionMatches = !existingSource?.managed || existingSource.sourceVersion === input.sourceVersion;
  if (existingPath && existing?.ok && existingVersionMatches) {
    run.succeed(existing.size, existing.size, true);
    return {
      bytesWritten: existing.size,
      localPath: existingPath,
      ok: true,
      reused: true
    };
  }
  await acquireDownloadSlot(deps.signal);
  try {
    return await downloadFromCandidates(input, deps, run, url);
  } finally {
    releaseDownloadSlot();
  }
}
async function downloadFromCandidates(input, deps, run, canonicalUrl) {
  const paths = resolveDownloadPaths(input, deps, canonicalUrl);
  const alternates = input.downloadCandidates.map((candidate) => ({
    raw: candidate.url,
    source: candidate.source,
    url: new URL(candidate.url)
  }));
  run.setCandidateCount(alternates.length + 1, input.reportDownloadSource);
  for (let index = 0; index < alternates.length; index++) {
    const candidate = alternates[index];
    run.useCandidate(index, candidate.source);
    run.logStart(candidate.url);
    const candidatePaths = {
      ...paths,
      partialPath: `${paths.localPath}.${candidate.source}.part`
    };
    let captured = null;
    const candidateRun = {
      ...run,
      fail(message, reason, bytesDownloaded = 0, totalBytes = null, httpStatus, details = {
        failureCode: "unexpected_error",
        failureStage: "unexpected"
      }) {
        captured = {
          bytesDownloaded,
          details,
          httpStatus,
          message,
          reason,
          totalBytes
        };
      }
    };
    const outcome2 = await downloadToDisk(input, deps, candidateRun, {
      expectedBytes: input.expectedBytes,
      maxAttempts: ALTERNATE_DOWNLOAD_ATTEMPTS,
      paths: candidatePaths,
      url: candidate.url
    });
    deps.signal?.throwIfAborted();
    if (outcome2.ok) {
      await discardStalePartials(input, deps, paths);
      return outcome2;
    }
    run.logCandidateFailure(
      redactCandidateFailure(
        captured ?? unexpectedAttemptFailure(outcome2.message),
        candidate,
        deps.host
      )
    );
    await unlink(candidatePaths.partialPath).catch(() => void 0);
  }
  run.useCandidate(alternates.length, "canonical");
  run.logStart(canonicalUrl);
  const outcome = await downloadToDisk(input, deps, run, {
    maxAttempts: MAX_DOWNLOAD_ATTEMPTS,
    paths,
    url: canonicalUrl
  });
  if (outcome.ok) await discardStalePartials(input, deps, paths);
  return outcome;
}
async function discardStalePartials(input, deps, paths) {
  const partials = [
    paths.partialPath,
    ...ALTERNATE_DOWNLOAD_SOURCES.map(
      (source) => `${paths.localPath}.${source}.part`
    )
  ];
  for (const partial of partials) {
    try {
      await unlink(partial);
    } catch (error) {
      if (getErrorCode(error) === "ENOENT") continue;
      deps.host.logDiagnostic({
        eventName: "desktop.asset_materialization_partial_cleanup_failed",
        fields: {
          assetId: input.assetId,
          errorMessage: extractErrorMessage(error),
          projectId: input.projectId,
          systemErrorCode: getErrorCode(error) ?? null
        },
        level: "warn"
      });
    }
  }
}
function redactCandidateFailure(failure, candidate, host) {
  let message = failure.message;
  for (const full of /* @__PURE__ */ new Set([candidate.raw, candidate.url.href])) {
    message = message.split(full).join(host.describeUrlForLog(full));
  }
  const queries = /* @__PURE__ */ new Set([
    candidate.url.search.slice(1),
    candidate.raw.split("?")[1]?.split("#")[0] ?? ""
  ]);
  for (const query of queries) {
    if (query) message = message.split(query).join("[redacted]");
  }
  return { ...failure, message };
}
function resolveDownloadPaths(input, deps, canonicalUrl) {
  const { assetId, projectId } = input;
  const mediaDir = deps.directory ?? (isProjectFileAssetType(input.projectAssetType) ? deps.host.generatedAssetDirectory(projectId, input.projectAssetType) : deps.host.projectMediaDir(projectId));
  const localPath = deps.destinationPath ?? join(
    mediaDir,
    `${safePathSegment(assetId)}-${hashSourceVersion(input.sourceVersion)}-${safeFilename(
      typeof input.filename === "string" && input.filename.trim() ? input.filename : remoteFilename(canonicalUrl)
    )}`
  );
  return { localPath, mediaDir, partialPath: `${localPath}.part` };
}
async function downloadToDisk(input, deps, run, options) {
  const { assetId, projectId } = input;
  const { expectedBytes, maxAttempts, url } = options;
  const { localPath, mediaDir, partialPath } = options.paths;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    deps.signal?.throwIfAborted();
    let capturedFailure = null;
    const attemptRun = {
      ...run,
      fail(message2, reason, bytesDownloaded = 0, totalBytes = null, httpStatus, details = {
        failureCode: "unexpected_error",
        failureStage: "unexpected"
      }) {
        capturedFailure = {
          bytesDownloaded,
          details,
          httpStatus,
          message: message2,
          reason,
          totalBytes
        };
      }
    };
    const outcome = await attemptDownload({
      assetId,
      deps,
      expectedBytes,
      localPath,
      mediaDir,
      partialPath,
      projectId,
      run: attemptRun,
      sourceVersion: input.sourceVersion,
      url
    });
    deps.signal?.throwIfAborted();
    if (outcome === "restart") continue;
    if (outcome.ok) return outcome;
    const failure = capturedFailure ?? unexpectedAttemptFailure(outcome.message);
    const retryable = isRetryableMaterializationFailure(failure);
    if (retryable && attempt + 1 < maxAttempts) {
      const retryDelayMs = RETRY_BASE_DELAY_MS * 2 ** attempt;
      run.logRetry(failure, retryDelayMs);
      await delay(retryDelayMs);
      continue;
    }
    run.fail(
      failure.message,
      failure.reason,
      failure.bytesDownloaded,
      failure.totalBytes,
      failure.httpStatus,
      { ...failure.details, retryable }
    );
    return outcome;
  }
  const message = "Download could not resume and restarting did not help";
  run.fail(message, "download_failed", 0, null, void 0, {
    failureCode: "resume_restart_failed",
    failureStage: "response_validation",
    retryable: false
  });
  return { message, ok: false, reason: "download_failed" };
}
function isProjectFileAssetType(value) {
  return value === "audio" || value === "gif" || value === "image" || value === "svg" || value === "video";
}
async function attemptDownload(args) {
  const {
    assetId,
    deps,
    expectedBytes,
    localPath,
    mediaDir,
    partialPath,
    projectId,
    run,
    sourceVersion,
    url
  } = args;
  const completed = checkReadableLocalFile(localPath);
  if (completed.ok) {
    run.beginAttempt(false, 0);
    return persistCompletedAsset({
      assetId,
      bytesDownloaded: completed.size,
      deps,
      localPath,
      projectId,
      run,
      sourcePath: localPath,
      sourceVersion,
      totalBytes: completed.size
    });
  }
  await unlink(localPath).catch(() => void 0);
  let partialBytes = 0;
  try {
    const partialStat = statSync(partialPath);
    if (partialStat.isFile()) partialBytes = partialStat.size;
  } catch {
  }
  run.beginAttempt(partialBytes > 0, partialBytes);
  try {
    await withTimeout(
      () => mkdir(mediaDir, { recursive: true }),
      FILE_OPERATION_TIMEOUT_MS,
      "Preparing the local asset directory stalled"
    );
  } catch (error) {
    const result = {
      message: `Failed to prepare local asset directory: ${extractErrorMessage(error)}`,
      ok: false,
      reason: "write_failed"
    };
    run.fail(result.message, result.reason, partialBytes, null, void 0, {
      failureCode: "media_directory_create_failed",
      failureStage: "file_prepare",
      systemErrorCode: getErrorCode(error)
    });
    return result;
  }
  let response;
  const requestController = new AbortController();
  try {
    response = await withTimeout(
      () => deps.host.fetch(url.toString(), {
        headers: partialBytes > 0 ? { Range: `bytes=${partialBytes}-` } : {},
        signal: deps.signal ? AbortSignal.any([requestController.signal, deps.signal]) : requestController.signal
      }),
      RESPONSE_HEADER_TIMEOUT_MS,
      "Waiting for the asset response headers stalled",
      deps.signal
    );
  } catch (error) {
    const timedOut = extractErrorMessage(error) === "Waiting for the asset response headers stalled";
    requestController.abort();
    deps.signal?.throwIfAborted();
    const result = {
      message: timedOut ? `Failed to download asset: no response after ${Math.round(RESPONSE_HEADER_TIMEOUT_MS / 1e3)}s` : `Failed to download asset: ${extractErrorMessage(error)}`,
      ok: false,
      reason: "download_failed"
    };
    run.fail(result.message, result.reason, partialBytes, null, void 0, {
      failureCode: timedOut ? "response_header_timeout" : "request_failed",
      failureStage: "request_headers",
      systemErrorCode: getErrorCode(error)
    });
    return result;
  }
  if (response.status === 416 && partialBytes > 0) {
    requestController.abort();
    const total = response.headers.get("content-range")?.match(/^bytes \*\/(\d+)$/)?.[1];
    if (total && Number(total) === partialBytes) {
      return persistCompletedAsset({
        assetId,
        bytesDownloaded: partialBytes,
        deps,
        expectedBytes,
        localPath,
        projectId,
        run,
        sourcePath: partialPath,
        sourceVersion,
        totalBytes: partialBytes
      });
    }
    await unlink(partialPath).catch(() => void 0);
    return "restart";
  }
  if (!response.ok) {
    requestController.abort();
    const result = {
      message: `Failed to download asset: HTTP ${response.status}`,
      ok: false,
      reason: "download_failed",
      status: response.status
    };
    run.fail(
      result.message,
      result.reason,
      partialBytes,
      null,
      response.status,
      {
        failureCode: "http_error",
        failureStage: "response_validation"
      }
    );
    return result;
  }
  if (partialBytes > 0 && response.status === 200) {
    await unlink(partialPath).catch(() => void 0);
    partialBytes = 0;
  }
  const contentLengthHeader = response.headers.get("content-length");
  const remainingBytes = contentLengthHeader === null ? Number.NaN : Number(contentLengthHeader);
  let totalBytes = Number.isFinite(remainingBytes) ? partialBytes + remainingBytes : null;
  if (response.status === 206) {
    const contentRange = response.headers.get("content-range")?.match(/^bytes (\d+)-(\d+)\/(\d+|\*)$/);
    const rangeStart = Number(contentRange?.[1]);
    const rangeEnd = Number(contentRange?.[2]);
    const rangeTotal = Number(contentRange?.[3]);
    const rangeLength = rangeEnd - rangeStart + 1;
    const invalidRange = !contentRange || !Number.isSafeInteger(rangeStart) || !Number.isSafeInteger(rangeEnd) || rangeStart !== partialBytes || rangeEnd < rangeStart || Number.isFinite(remainingBytes) && rangeLength !== remainingBytes || contentRange[3] !== "*" && (!Number.isSafeInteger(rangeTotal) || rangeTotal <= rangeEnd || rangeTotal < partialBytes + rangeLength);
    if (invalidRange) {
      requestController.abort();
      if (partialBytes > 0) {
        await unlink(partialPath).catch(() => void 0);
        return "restart";
      }
      const result = {
        message: "Download server returned an invalid byte range",
        ok: false,
        reason: "download_failed"
      };
      run.fail(
        result.message,
        result.reason,
        partialBytes,
        totalBytes,
        void 0,
        {
          failureCode: "invalid_byte_range",
          failureStage: "response_validation",
          retryable: false
        }
      );
      return result;
    }
    if (contentRange[3] !== "*") totalBytes = rangeTotal;
  }
  if (expectedBytes !== void 0 && totalBytes !== null && totalBytes !== expectedBytes) {
    requestController.abort();
    const result = {
      message: `Download source size mismatch: expected ${expectedBytes} bytes, source reports ${totalBytes}`,
      ok: false,
      reason: "download_failed"
    };
    run.fail(
      result.message,
      result.reason,
      partialBytes,
      totalBytes,
      void 0,
      {
        failureCode: "expected_size_mismatch",
        failureStage: "response_validation",
        retryable: false
      }
    );
    return result;
  }
  let bytesDownloaded = partialBytes;
  let file;
  try {
    file = await open(partialPath, partialBytes > 0 ? "a" : "w", 384);
  } catch (error) {
    requestController.abort();
    void response.body?.cancel().catch(() => void 0);
    const result = {
      message: `Failed to open local asset partial file: ${extractErrorMessage(error)}`,
      ok: false,
      reason: "write_failed"
    };
    run.fail(
      result.message,
      result.reason,
      bytesDownloaded,
      totalBytes,
      void 0,
      {
        failureCode: "partial_file_open_failed",
        failureStage: "file_prepare",
        systemErrorCode: getErrorCode(error)
      }
    );
    return result;
  }
  const reader = response.body?.getReader();
  let bodyFailureCode = "response_body_missing";
  let bodyFailureStage = "download_body";
  let bodyError;
  try {
    if (!reader) throw new Error("Download response has no readable body");
    while (true) {
      bodyFailureCode = "download_read_failed";
      bodyFailureStage = "download_body";
      const chunk = await withStallTimeout(
        () => reader.read(),
        "Asset download stalled",
        deps.signal
      );
      if (chunk.done) break;
      if (!chunk.value) continue;
      bodyFailureCode = "download_write_failed";
      bodyFailureStage = "download_write";
      await withStallTimeout(
        () => writeEntireChunk(file, chunk.value),
        "Writing the downloaded asset stalled"
      );
      bytesDownloaded += chunk.value.byteLength;
      run.emit({
        assetId,
        bytesDownloaded,
        phase: "downloading",
        progress: totalBytes && totalBytes > 0 ? Math.min(bytesDownloaded / totalBytes, 1) : null,
        projectId,
        totalBytes
      });
    }
    bodyFailureCode = "file_sync_failed";
    bodyFailureStage = "download_write";
    await withStallTimeout(
      () => file.sync(),
      "Flushing the downloaded asset stalled"
    );
  } catch (error) {
    requestController.abort();
    void reader?.cancel().catch(() => void 0);
    bodyError = error;
  }
  let closeError;
  try {
    await withTimeout(
      () => file.close(),
      FILE_OPERATION_TIMEOUT_MS,
      "Closing the downloaded asset stalled"
    );
  } catch (error) {
    closeError = error;
  }
  if (bodyError && !closeError) {
    const result = {
      message: `Failed to read downloaded asset bytes: ${extractErrorMessage(bodyError)}`,
      ok: false,
      reason: "download_failed"
    };
    run.fail(
      result.message,
      result.reason,
      bytesDownloaded,
      totalBytes,
      void 0,
      {
        failureCode: classifyBodyFailureCode(bodyError, bodyFailureCode),
        failureStage: bodyFailureStage,
        systemErrorCode: getErrorCode(bodyError)
      }
    );
    return result;
  }
  if (closeError) {
    const result = {
      message: `Failed to close local asset partial file: ${extractErrorMessage(closeError)}`,
      ok: false,
      reason: "write_failed"
    };
    run.fail(
      result.message,
      result.reason,
      bytesDownloaded,
      totalBytes,
      void 0,
      {
        failureCode: extractErrorMessage(closeError) === "Closing the downloaded asset stalled" ? "file_close_timeout" : "file_close_failed",
        failureStage: "download_write",
        retryable: false,
        systemErrorCode: getErrorCode(closeError)
      }
    );
    return result;
  }
  return persistCompletedAsset({
    assetId,
    bytesDownloaded,
    deps,
    expectedBytes,
    localPath,
    projectId,
    run,
    sourcePath: partialPath,
    sourceVersion,
    totalBytes
  });
}
async function persistCompletedAsset(args) {
  const {
    assetId,
    bytesDownloaded,
    deps,
    expectedBytes,
    localPath,
    projectId,
    run,
    sourcePath,
    sourceVersion,
    totalBytes
  } = args;
  run.emit({
    assetId,
    bytesDownloaded,
    phase: "verifying",
    progress: 1,
    projectId,
    totalBytes
  });
  deps.signal?.throwIfAborted();
  if (totalBytes !== null && bytesDownloaded !== totalBytes) {
    const result = {
      message: `Downloaded asset size mismatch: expected ${totalBytes} bytes, received ${bytesDownloaded}`,
      ok: false,
      reason: "download_failed"
    };
    run.fail(
      result.message,
      result.reason,
      bytesDownloaded,
      totalBytes,
      void 0,
      {
        failureCode: "content_length_mismatch",
        failureStage: "download_verify",
        retryable: bytesDownloaded < totalBytes
      }
    );
    return result;
  }
  if (expectedBytes !== void 0 && sourcePath !== localPath && bytesDownloaded !== expectedBytes) {
    const result = {
      message: `Downloaded asset size mismatch: expected ${expectedBytes} bytes from the canonical copy, received ${bytesDownloaded}`,
      ok: false,
      reason: "download_failed"
    };
    run.fail(
      result.message,
      result.reason,
      bytesDownloaded,
      totalBytes,
      void 0,
      {
        failureCode: "expected_size_mismatch",
        failureStage: "download_verify",
        retryable: false
      }
    );
    return result;
  }
  if (sourcePath !== localPath) {
    try {
      await withTimeout(
        () => rename(sourcePath, localPath),
        FILE_OPERATION_TIMEOUT_MS,
        "Promoting the downloaded asset stalled"
      );
    } catch (error) {
      const timedOut = extractErrorMessage(error) === "Promoting the downloaded asset stalled";
      const result = {
        message: `Failed to promote local asset copy: ${extractErrorMessage(error)}`,
        ok: false,
        reason: "write_failed"
      };
      run.fail(
        result.message,
        result.reason,
        bytesDownloaded,
        totalBytes,
        void 0,
        {
          failureCode: timedOut ? "file_rename_timeout" : "file_rename_failed",
          failureStage: "file_finalize",
          retryable: timedOut || isRetryableFileOperation(error),
          systemErrorCode: getErrorCode(error)
        }
      );
      return result;
    }
  }
  try {
    await withTimeout(
      () => deps.persistManagedPath(assetId, localPath, projectId, sourceVersion),
      FINALIZE_TIMEOUT_MS,
      "Recording the downloaded asset stalled"
    );
  } catch (error) {
    const persisted = deps.getLocalSource(assetId);
    const readable = checkReadableLocalFile(localPath);
    if (persisted?.managed && persisted.localPath === localPath && persisted.sourceVersion === sourceVersion && readable.ok) {
      run.succeed(bytesDownloaded, totalBytes ?? bytesDownloaded);
      return { bytesWritten: bytesDownloaded, localPath, ok: true };
    }
    const timedOut = extractErrorMessage(error) === "Recording the downloaded asset stalled";
    const result = {
      message: `Failed to record local asset copy: ${extractErrorMessage(error)}`,
      ok: false,
      reason: "write_failed"
    };
    run.fail(
      result.message,
      result.reason,
      bytesDownloaded,
      totalBytes,
      void 0,
      {
        failureCode: timedOut ? "locator_persist_timeout" : "locator_persist_failed",
        failureStage: "locator_persist",
        retryable: timedOut || isRetryableFileOperation(error),
        systemErrorCode: getErrorCode(error)
      }
    );
    return result;
  }
  run.succeed(bytesDownloaded, totalBytes ?? bytesDownloaded);
  return { bytesWritten: bytesDownloaded, localPath, ok: true };
}
async function writeEntireChunk(file, chunk) {
  let offset = 0;
  while (offset < chunk.byteLength) {
    const { bytesWritten } = await file.write(
      chunk,
      offset,
      chunk.byteLength - offset
    );
    if (bytesWritten <= 0) {
      throw new Error("Writing the downloaded asset made no progress");
    }
    offset += bytesWritten;
  }
}
async function acquireDownloadSlot(signal) {
  signal?.throwIfAborted();
  if (activeDownloads < MAX_CONCURRENT_DOWNLOADS) {
    activeDownloads++;
    return;
  }
  await new Promise((resolve, reject) => {
    const ready = () => {
      signal?.removeEventListener("abort", cancel);
      activeDownloads++;
      resolve();
    };
    const cancel = () => {
      const index = waitingForDownloadSlot.indexOf(ready);
      if (index >= 0) waitingForDownloadSlot.splice(index, 1);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", cancel, { once: true });
    waitingForDownloadSlot.push(ready);
  });
}
function releaseDownloadSlot() {
  activeDownloads = Math.max(0, activeDownloads - 1);
  waitingForDownloadSlot.shift()?.();
}
function withStallTimeout(start, message, signal) {
  return withTimeout(start, DOWNLOAD_STALL_MS, message, signal);
}
async function withTimeout(start, timeoutMs, message, signal) {
  signal?.throwIfAborted();
  let timer;
  let cancel;
  try {
    return await Promise.race([
      start(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
        cancel = () => reject(signal?.reason);
        signal?.addEventListener("abort", cancel, { once: true });
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (cancel) signal?.removeEventListener("abort", cancel);
  }
}
function createMaterializationRun(assetId, projectId, host, signal) {
  const materializationId = randomUUID();
  const startedAt = Date.now();
  let attemptCount = 0;
  let lastProgressAt = startedAt;
  let resumeOffsetBytes = 0;
  let resumeUsed = false;
  let terminal = false;
  let terminalReport = null;
  let candidateCount = 1;
  let reportSource = false;
  let candidateIndex = null;
  let downloadSource = null;
  const candidateReport = () => ({
    candidateFallbacks: candidateIndex ?? 0,
    candidateIndex,
    downloadSource
  });
  const candidateProgress = () => (candidateCount > 1 || reportSource) && candidateIndex !== null && downloadSource !== null ? {
    candidateFallbacks: candidateIndex,
    candidateIndex,
    downloadSource,
    durationMs: Date.now() - startedAt
  } : {};
  const emit = (progress) => {
    if (progress.phase === "ready" || progress.phase === "failed") {
      terminal = true;
    } else {
      lastProgressAt = Date.now();
    }
    emitMaterializationProgress(progress);
  };
  return {
    beginAttempt(resumed, offsetBytes) {
      attemptCount++;
      resumeUsed ||= resumed;
      if (resumed) resumeOffsetBytes = Math.max(resumeOffsetBytes, offsetBytes);
    },
    emit,
    fail(message, reason, bytesDownloaded = 0, totalBytes = null, httpStatus, details = {
      failureCode: "unexpected_error",
      failureStage: "unexpected"
    }) {
      const alreadyTerminal = terminal;
      host.logDiagnostic({
        eventName: "desktop.asset_materialization_failed",
        fields: {
          alreadyTerminal,
          assetId,
          attemptCount,
          bytesDownloaded,
          ...candidateReport(),
          elapsedMs: Date.now() - startedAt,
          failureCode: details.failureCode,
          failureStage: details.failureStage,
          httpStatus: httpStatus ?? null,
          inFlightReused: false,
          lastProgressAgeMs: Date.now() - lastProgressAt,
          materializationId,
          message,
          projectId,
          reason,
          resumeOffsetBytes,
          resumeUsed,
          retryable: details.retryable ?? false,
          systemErrorCode: details.systemErrorCode ?? null,
          totalBytes
        },
        level: "error"
      });
      if (alreadyTerminal) return;
      terminalReport = {
        attemptCount,
        bytesDownloaded,
        ...candidateReport(),
        durationMs: Date.now() - startedAt,
        failureCode: details.failureCode,
        failureReason: reason,
        failureStage: details.failureStage,
        httpStatus: httpStatus ?? null,
        inFlightReused: false,
        lastProgressAgeMs: Date.now() - lastProgressAt,
        materializationId,
        outcome: "failed",
        resumeOffsetBytes,
        resumeUsed,
        reused: false,
        retryable: details.retryable ?? false,
        systemErrorCode: details.systemErrorCode ?? null,
        totalBytes
      };
      emit({
        aborted: signal?.aborted === true,
        assetId,
        bytesDownloaded,
        ...candidateProgress(),
        error: message,
        errorCode: details.systemErrorCode ?? details.failureCode,
        failureReason: reason,
        failureStage: details.failureStage,
        ...httpStatus === void 0 ? {} : { httpStatus },
        phase: "failed",
        progress: null,
        projectId,
        totalBytes
      });
    },
    getReport() {
      return terminalReport ?? {
        attemptCount,
        bytesDownloaded: 0,
        ...candidateReport(),
        durationMs: Date.now() - startedAt,
        failureCode: "unexpected_error",
        failureReason: "missing_terminal_event",
        failureStage: "unexpected",
        httpStatus: null,
        inFlightReused: false,
        lastProgressAgeMs: Date.now() - lastProgressAt,
        materializationId,
        outcome: "failed",
        resumeOffsetBytes,
        resumeUsed,
        reused: false,
        retryable: false,
        systemErrorCode: null,
        totalBytes: null
      };
    },
    isTerminal: () => terminal,
    logCandidateFailure(failure) {
      host.logDiagnostic({
        eventName: "desktop.asset_materialization_candidate_failed",
        fields: {
          assetId,
          attemptCount,
          bytesDownloaded: failure.bytesDownloaded,
          ...candidateReport(),
          failureCode: failure.details.failureCode,
          failureStage: failure.details.failureStage,
          httpStatus: failure.httpStatus ?? null,
          errorMessage: failure.message,
          materializationId,
          projectId,
          systemErrorCode: failure.details.systemErrorCode ?? null,
          totalBytes: failure.totalBytes
        },
        level: "warn"
      });
    },
    logRetry(failure, retryDelayMs) {
      host.logDiagnostic({
        eventName: "desktop.asset_materialization_retrying",
        fields: {
          assetId,
          attemptCount,
          bytesDownloaded: failure.bytesDownloaded,
          ...candidateReport(),
          failureCode: failure.details.failureCode,
          failureStage: failure.details.failureStage,
          httpStatus: failure.httpStatus ?? null,
          inFlightReused: false,
          lastProgressAgeMs: Date.now() - lastProgressAt,
          materializationId,
          projectId,
          resumeOffsetBytes,
          resumeUsed,
          retryDelayMs,
          retryable: true,
          systemErrorCode: failure.details.systemErrorCode ?? null,
          totalBytes: failure.totalBytes
        },
        level: "warn"
      });
    },
    logStart(url) {
      host.logDiagnostic({
        eventName: "desktop.asset_materialization_started",
        fields: {
          activeDownloads,
          assetId,
          ...candidateReport(),
          inFlightReused: false,
          materializationId,
          projectId,
          queuedDownloads: waitingForDownloadSlot.length,
          url: host.describeUrlForLog(url.toString())
        },
        level: "info"
      });
    },
    setCandidateCount(count, report) {
      candidateCount = count;
      reportSource = report;
    },
    succeed(bytesDownloaded, totalBytes, reused = false) {
      host.logDiagnostic({
        eventName: "desktop.asset_materialization_completed",
        fields: {
          assetId,
          attemptCount,
          bytesDownloaded,
          ...candidateReport(),
          elapsedMs: Date.now() - startedAt,
          inFlightReused: false,
          lastProgressAgeMs: Date.now() - lastProgressAt,
          materializationId,
          projectId,
          resumeOffsetBytes,
          resumeUsed,
          reused,
          totalBytes
        },
        level: "info"
      });
      terminalReport = {
        attemptCount,
        bytesDownloaded,
        ...candidateReport(),
        durationMs: Date.now() - startedAt,
        failureCode: null,
        failureReason: null,
        failureStage: null,
        httpStatus: null,
        inFlightReused: false,
        lastProgressAgeMs: Date.now() - lastProgressAt,
        materializationId,
        outcome: "ready",
        resumeOffsetBytes,
        resumeUsed,
        reused,
        retryable: null,
        systemErrorCode: null,
        totalBytes
      };
      emit({
        assetId,
        bytesDownloaded,
        ...candidateProgress(),
        phase: "ready",
        progress: 1,
        projectId,
        totalBytes
      });
    },
    useCandidate(index, source) {
      candidateIndex = index;
      downloadSource = source;
    }
  };
}
function attachThumbnailFailure(outcome) {
  return {
    ...outcome,
    materialization: {
      attemptCount: 0,
      bytesDownloaded: 0,
      candidateFallbacks: 0,
      candidateIndex: null,
      downloadSource: null,
      durationMs: 0,
      failureCode: "invalid_input",
      failureReason: "invalid_input",
      failureStage: "input_validation",
      httpStatus: null,
      inFlightReused: false,
      lastProgressAgeMs: 0,
      materializationId: randomUUID(),
      outcome: "failed",
      resumeOffsetBytes: 0,
      resumeUsed: false,
      reused: false,
      retryable: false,
      systemErrorCode: null,
      totalBytes: null
    }
  };
}
function emitMaterializationProgress(progress) {
  for (const listener of materializationListeners) {
    try {
      listener(progress);
    } catch (error) {
      console.warn("[desktop-local-assets] progress listener failed", {
        assetId: progress.assetId,
        error: extractErrorMessage(error)
      });
    }
  }
}
function normalizeSourceVersion(value, remoteUrl) {
  if (typeof value === "string") {
    const normalized = value.trim();
    if (normalized.length > 0 && normalized.length <= 128 && /^[a-z0-9][a-z0-9._:-]*$/i.test(normalized)) {
      return normalized;
    }
  }
  return `source-url-v1-${hashSourceVersion(remoteUrl)}`;
}
function normalizeDownloadCandidates(value, remoteUrl) {
  if (!Array.isArray(value)) return [];
  const seen = /* @__PURE__ */ new Set([remoteUrl]);
  const candidates = [];
  for (const item of value) {
    if (candidates.length >= MAX_DOWNLOAD_CANDIDATES) break;
    if (!item || typeof item !== "object") continue;
    const { source, url } = item;
    if (typeof url !== "string" || !isAlternateDownloadSource(source)) {
      continue;
    }
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || seen.has(url)) {
      continue;
    }
    seen.add(url);
    candidates.push({ source, url });
  }
  return candidates;
}
function normalizeExpectedBytes(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : void 0;
}
function hashSourceVersion(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}
function unexpectedAttemptFailure(message) {
  return {
    bytesDownloaded: 0,
    details: {
      failureCode: "unexpected_error",
      failureStage: "unexpected",
      retryable: false
    },
    message,
    reason: "unexpected_error",
    totalBytes: null
  };
}
function isRetryableMaterializationFailure(failure) {
  if (failure.details.retryable !== void 0) {
    return failure.details.retryable;
  }
  if (failure.details.failureCode === "http_error") {
    return failure.httpStatus === 408 || failure.httpStatus === 425 || failure.httpStatus === 429 || failure.httpStatus !== void 0 && failure.httpStatus >= 500;
  }
  return failure.details.failureCode === "download_read_failed" || failure.details.failureCode === "download_read_stalled" || failure.details.failureCode === "request_failed" || failure.details.failureCode === "response_body_missing" || failure.details.failureCode === "response_header_timeout";
}
function isRetryableFileOperation(error) {
  const code = getErrorCode(error);
  return code === "EAGAIN" || code === "EBUSY" || code === "EMFILE" || code === "ENFILE" || code === "ETXTBSY" || code === "SQLITE_BUSY" || code === "SQLITE_LOCKED";
}
async function delay(milliseconds) {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}
function classifyBodyFailureCode(error, fallback) {
  const message = extractErrorMessage(error);
  if (message === "Asset download stalled") return "download_read_stalled";
  if (message === "Writing the downloaded asset stalled" || message === "Flushing the downloaded asset stalled") {
    return "download_write_stalled";
  }
  return fallback;
}
async function persistGeneratedAsset(input, host) {
  if (!input.assetId?.trim() || !isGeneratedFileAssetType(input.assetType) || !input.projectId?.trim() || !input.filename?.trim()) {
    return {
      message: "assetId, projectId, and filename are required",
      ok: false,
      reason: "invalid_input"
    };
  }
  try {
    const localPath = await commitManagedAsset(
      {
        assetId: input.assetId,
        directory: host.generatedAssetDirectory(
          input.projectId,
          input.assetType
        ),
        filename: input.filename,
        partialSuffix: ".part.wav",
        produce: async (partialPath) => {
          await unlink$1(partialPath).catch(() => void 0);
          await input.generate(partialPath);
        },
        projectId: input.projectId
      },
      host
    );
    const source = await host.resolveLocalSource(input.assetId);
    if (!source.ok) return source;
    const file = statSync$1(localPath);
    return { ...source, bytesWritten: file.size };
  } catch (error) {
    return {
      message: `Failed to persist generated asset: ${extractErrorMessage(error)}`,
      ok: false,
      reason: "write_failed"
    };
  }
}
function isGeneratedFileAssetType(value) {
  return value === "audio" || value === "image" || value === "video";
}
async function commitManagedAsset({
  assetId,
  directory,
  filename,
  partialSuffix,
  produce,
  projectId,
  sourceVersion = null
}, host) {
  return host.withProjectWrite(projectId, async () => {
    const mediaDir = directory ?? host.projectMediaDir(projectId);
    const localPath = join$1(
      mediaDir,
      `${safePathSegment(assetId)}-${safeFilename(filename)}`
    );
    const partialPath = `${localPath}${partialSuffix}`;
    try {
      await mkdir$1(mediaDir, { recursive: true });
      await produce(partialPath);
      await rename$1(partialPath, localPath);
      await host.persistManagedPath(
        assetId,
        localPath,
        projectId,
        sourceVersion
      );
      return localPath;
    } catch (error) {
      await unlink$1(partialPath).catch(() => void 0);
      throw error;
    }
  });
}
async function ensureLocalSource(input, deps, signal) {
  if (!input.assetId?.trim() || !input.projectId?.trim()) {
    return {
      message: "assetId and projectId are required",
      ok: false,
      reason: "invalid_input"
    };
  }
  const effectiveRecord = deps.getLocalSource(input.assetId);
  const sourceVersionMismatch = Boolean(
    effectiveRecord?.managed && input.sourceVersion && effectiveRecord.sourceVersion !== input.sourceVersion
  );
  const recorded = effectiveRecord && !sourceVersionMismatch ? await deps.resolveLocalSource(input.assetId) : null;
  if (recorded?.ok) return recorded;
  if (recorded?.reason === "superseded") return recorded;
  if (!input.remoteUrl?.trim()) {
    return recorded ?? {
      message: "No local or cloud source is available for this asset",
      ok: false,
      reason: "no_source"
    };
  }
  const mirrored = await materializeRemoteAsset(input, { ...deps, signal });
  if (!mirrored.ok) return mirrored;
  const resolved = await deps.resolveLocalSource(input.assetId);
  return { ...resolved, materialization: mirrored.materialization };
}
export {
  createMemoryProjectPatch as A,
  observeProjectFileSources as B,
  DOWNLOAD_STALL_MS as D,
  FILE_SOURCE_WINDOW_BYTES as F,
  LOCAL_FILE_PATH_HINT as L,
  RESPONSE_HEADER_TIMEOUT_MS as R,
  resolveFileSourceRecord as a,
  bindPreparedFileBases as b,
  commitManagedAsset as c,
  prepareRetainedFileRevision as d,
  prepareSelectedRetainedFile as e,
  fileSourceProblem as f,
  getPreparedFileSourcePaths as g,
  prepareRetainedFile as h,
  completePreparedFile as i,
  persistGeneratedAsset as j,
  ensureLocalSource as k,
  listActiveMaterializations as l,
  materializeRemoteAsset as m,
  hasVerifiedPreparedFile as n,
  observeFileSource as o,
  publishVerifiedFileSource as p,
  fileSourceIdentity as q,
  readFileSourceBytes as r,
  subscribeToAssetMaterializationProgress as s,
  forgetPreparedFileRecovery as t,
  checkSensitiveSourceNames as u,
  validatePreparedFile as v,
  waitForAssetMaterialization as w,
  resolveSelectedFilePath as x,
  isAlternateDownloadSource as y,
  applyMemoryProjectPatch as z
};
