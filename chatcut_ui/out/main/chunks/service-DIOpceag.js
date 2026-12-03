import { j as persistGeneratedAsset$1, k as ensureLocalSource, o as observeFileSource, n as hasVerifiedPreparedFile, c as commitManagedAsset, w as waitForAssetMaterialization, l as listActiveMaterializations, s as subscribeToAssetMaterializationProgress } from "./ensure-local-source-CpFFWgGl.js";
import { dS as isProjectFileSourcePath, y as matchesIdReference, n as checkReadableLocalFile, g as revokeSharedAssetRegistration, e as extractErrorMessage, H as getSharedAssetServer, k as computeLocalFileContentSha256 } from "./file-ref-args-DuLev8h5.js";
import { app, net } from "electron";
import { H as generatedAssetDirectory, I as projectMediaDir, w as withLocalProjectWrite, h as listOpenProjects, p as projectsRoot, c as getOpenProjectPath } from "./paths-DGIQfcGm.js";
import { d as describeUrlForLog, l as logMainTelemetry } from "./main-telemetry-logger-BcFjHpl0.js";
import { realpath, stat, unlink, link as link$1, copyFile as copyFile$1, writeFile } from "fs/promises";
import { dirname, join, relative, resolve, isAbsolute, basename } from "path";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, copyFile, rm, realpath as realpath$1, mkdtemp, lstat, rename, unlink as unlink$1 } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute as isAbsolute$1, resolve as resolve$1, join as join$1, relative as relative$1 } from "node:path";
import Database from "better-sqlite3";
import { mkdirSync, existsSync } from "fs";
import { SourceFileWatcher } from "@chatcut/flux/assets/source-watcher";
let db;
function dbFile() {
  return process.env["CHATCUT_LOCAL_ASSETS_DB"] || join(app.getPath("userData"), "local-assets.db");
}
function getDb() {
  if (db) return db;
  const file = dbFile();
  mkdirSync(dirname(file), { mode: 448, recursive: true });
  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(
    `CREATE TABLE IF NOT EXISTS local_assets (
       asset_id TEXT PRIMARY KEY,
       path TEXT NOT NULL,
       project_id TEXT,
       managed INTEGER NOT NULL DEFAULT 0,
       availability TEXT NOT NULL DEFAULT 'ready',
       source_revision INTEGER NOT NULL DEFAULT 1,
       source_version TEXT,
       updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
       created_at INTEGER NOT NULL DEFAULT (unixepoch())
     );`
  );
  const columns = new Set(
    db.prepare("PRAGMA table_info(local_assets)").all().map((column) => column.name)
  );
  if (!columns.has("project_id")) {
    db.exec("ALTER TABLE local_assets ADD COLUMN project_id TEXT");
  }
  if (!columns.has("managed")) {
    db.exec(
      "ALTER TABLE local_assets ADD COLUMN managed INTEGER NOT NULL DEFAULT 0"
    );
  }
  if (!columns.has("updated_at")) {
    db.exec(
      "ALTER TABLE local_assets ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0"
    );
  }
  if (!columns.has("availability")) {
    db.exec(
      "ALTER TABLE local_assets ADD COLUMN availability TEXT NOT NULL DEFAULT 'ready'"
    );
  }
  if (!columns.has("source_revision")) {
    db.exec(
      "ALTER TABLE local_assets ADD COLUMN source_revision INTEGER NOT NULL DEFAULT 1"
    );
  }
  if (!columns.has("source_version")) {
    db.exec("ALTER TABLE local_assets ADD COLUMN source_version TEXT");
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS local_assets_project_id_idx ON local_assets(project_id)"
  );
  return db;
}
function upsertLocalAsset(assetId, path, options = {}) {
  if (!assetId || !path) return void 0;
  getDb().prepare(
    `INSERT INTO local_assets (
         asset_id, path, project_id, managed, availability, source_revision,
         source_version, updated_at
       )
       VALUES (?, ?, ?, ?, 'ready', 1, ?, unixepoch())
       ON CONFLICT(asset_id) DO UPDATE SET
         path = excluded.path,
         project_id = excluded.project_id,
         managed = excluded.managed,
         availability = 'ready',
         source_revision = local_assets.source_revision + 1,
         source_version = excluded.source_version,
         updated_at = unixepoch()`
  ).run(
    assetId,
    path,
    options.projectId ?? null,
    options.managed ? 1 : 0,
    options.sourceVersion ?? null
  );
  return getLocalAssetRecord(assetId);
}
function getLocalAssetRecord(assetId) {
  if (!assetId) return void 0;
  const row = getDb().prepare(
    `SELECT asset_id, path, project_id, managed, availability, source_revision,
              source_version
       FROM local_assets WHERE asset_id = ?`
  ).get(assetId);
  return row ? toLocalAssetRecord(row) : void 0;
}
function listLocalAssetRecords(projectId) {
  const rows = projectId ? getDb().prepare(
    `SELECT asset_id, path, project_id, managed, availability, source_revision,
                  source_version
           FROM local_assets WHERE project_id = ?`
  ).all(projectId) : getDb().prepare(
    `SELECT asset_id, path, project_id, managed, availability, source_revision,
                  source_version
           FROM local_assets`
  ).all();
  return rows.map(toLocalAssetRecord);
}
function setLocalAssetAvailability(assetId, availability) {
  if (!assetId) return { changed: false, record: void 0 };
  const result = getDb().prepare(
    `UPDATE local_assets
       SET availability = ?, source_revision = source_revision + 1,
           updated_at = unixepoch()
       WHERE asset_id = ? AND availability <> ?`
  ).run(availability, assetId, availability);
  return {
    changed: result.changes > 0,
    record: getLocalAssetRecord(assetId)
  };
}
function bumpLocalAssetSourceRevision(assetId) {
  if (!assetId) return void 0;
  getDb().prepare(
    `UPDATE local_assets
       SET source_revision = source_revision + 1, updated_at = unixepoch()
       WHERE asset_id = ?`
  ).run(assetId);
  return getLocalAssetRecord(assetId);
}
function deleteLocalAssetRecord(assetId) {
  getDb().prepare("DELETE FROM local_assets WHERE asset_id = ?").run(assetId);
}
function listProjectAssetIdsForDeletion(projectId) {
  if (!db && !existsSync(dbFile())) return [];
  return getDb().prepare(
    "SELECT asset_id FROM local_assets WHERE project_id = ?"
  ).all(projectId).map((row) => row.asset_id);
}
function deleteProjectLocalAssetRecords(projectId) {
  if (!db && !existsSync(dbFile())) return;
  getDb().prepare("DELETE FROM local_assets WHERE project_id = ?").run(projectId);
}
function toLocalAssetRecord(row) {
  return {
    assetId: row.asset_id,
    availability: isLocalAssetAvailability(row.availability) ? row.availability : "ready",
    managed: row.managed === 1,
    path: row.path,
    projectId: row.project_id,
    sourceRevision: Math.max(1, Math.trunc(row.source_revision || 1)),
    sourceVersion: row.source_version
  };
}
function isLocalAssetAvailability(value) {
  return value === "missing" || value === "ready" || value === "unreadable";
}
const materializerHost = {
  fetch: (input, init) => net.fetch(input instanceof URL ? input.toString() : input, init),
  withProjectWrite: withLocalProjectWrite,
  projectMediaDir,
  generatedAssetDirectory,
  logDiagnostic: logMainTelemetry,
  describeUrlForLog
};
async function removeManagedFile(filePath) {
  if (/(?:^|[\\/])assets[\\/]files[\\/][a-f0-9]{64}[\\/][a-f0-9]{64}[\\/]source$/.test(
    filePath
  ))
    return 0;
  if (!isManagedAssetPath(filePath)) return 0;
  let bytes = 0;
  try {
    const actualPath = await realpath(filePath);
    const projectPath = listOpenProjects().find(
      (project) => isPathInsideProjectMedia(filePath, project.projectPath)
    )?.projectPath;
    if (projectPath) {
      if (!isPathInsideProjectMedia(actualPath, await realpath(projectPath)))
        return 0;
    } else if (relative(await realpath(projectsRoot()), actualPath) !== relative(resolve(projectsRoot()), resolve(filePath))) {
      return 0;
    }
    const entry = await stat(filePath);
    if (!entry.isFile()) return 0;
    bytes = entry.size;
    await unlink(filePath);
  } catch {
    return 0;
  }
  return bytes;
}
function isManagedAssetPath(filePath) {
  const openProjectPath = listOpenProjects().find(
    (project) => isPathInsideProjectMedia(filePath, project.projectPath)
  )?.projectPath;
  if (openProjectPath) {
    return true;
  }
  const pathFromRoot = relative(resolve(projectsRoot()), resolve(filePath));
  if (pathFromRoot.length === 0 || pathFromRoot.startsWith("..") || isAbsolute(pathFromRoot)) {
    return false;
  }
  const segments = pathFromRoot.split(/[\\/]/);
  return segments.length === 3 && segments[1] === "media" || segments.length === 4 && segments[1]?.endsWith(".chatcutproject") === true && segments[2] === "media" || segments.length === 5 && segments[1]?.endsWith(".chatcutproject") === true && segments[2] === "assets" && (segments[3] === "audio" || segments[3] === "image" || segments[3] === "video");
}
function isPathInsideProjectMedia(filePath, projectPath) {
  const pathFromProject = relative(resolve(projectPath), resolve(filePath));
  if (pathFromProject.length === 0 || pathFromProject.startsWith("..") || isAbsolute(pathFromProject)) {
    return false;
  }
  const segments = pathFromProject.split(/[\\/]/);
  return isProjectFileSourcePath(filePath, projectPath) || segments.length === 2 && segments[0] === "media" || segments.length === 3 && segments[0] === "assets" && (segments[1] === "audio" || segments[1] === "image" || segments[1] === "video");
}
const deletions = /* @__PURE__ */ new Map();
async function stageProjectMediaDeletion(projectPath, sources, referencedPaths) {
  const result = { errors: [], token: null };
  const candidates = /* @__PURE__ */ new Map();
  for (const { assetId, localPath } of sources) {
    if (!isAbsolute$1(localPath))
      throw new Error("Asset source path must be absolute");
    const path = resolve$1(localPath);
    if (isProjectFileSourcePath(path, projectPath)) continue;
    if (isPathInsideProjectMedia(path, projectPath) && !referencedPaths.has(path)) {
      candidates.set(path, assetId);
    }
  }
  if (candidates.size === 0) return result;
  const root = await realpath$1(projectPath);
  const deletion = {
    directory: await mkdtemp(join$1(tmpdir(), "chatcut-deleted-media-")),
    files: []
  };
  const token = randomUUID();
  deletions.set(token, deletion);
  result.token = token;
  for (const [originalPath, assetId] of candidates) {
    try {
      const entry = await lstat(originalPath);
      if (!entry.isFile()) continue;
      const pathFromRoot = relative$1(root, await realpath$1(originalPath));
      if (pathFromRoot.startsWith("..") || isAbsolute$1(pathFromRoot)) continue;
      const backupPath = join$1(deletion.directory, randomUUID());
      try {
        await rename(originalPath, backupPath);
      } catch (error) {
        if (error.code !== "EXDEV") throw error;
        await copyFile(originalPath, backupPath, constants.COPYFILE_EXCL);
        await unlink$1(originalPath);
      }
      deletion.files.push({ originalPath, backupPath, restored: false });
    } catch (error) {
      if (error.code !== "ENOENT") {
        result.errors.push({ assetId, message: String(error) });
      }
    }
  }
  return result;
}
async function restoreLocalAssetDeletion(token) {
  const deletion = deletions.get(token);
  if (!deletion) return;
  for (const file of deletion.files) {
    if (file.restored) continue;
    try {
      await link(file.backupPath, file.originalPath);
    } catch (error) {
      if (error.code !== "EXDEV") throw error;
      await copyFile(
        file.backupPath,
        file.originalPath,
        constants.COPYFILE_EXCL
      );
    }
    file.restored = true;
  }
  await purgeLocalAssetDeletion(token);
}
async function purgeLocalAssetDeletion(token) {
  const deletion = deletions.get(token);
  if (!deletion) return;
  await rm(deletion.directory, { recursive: true, force: true });
  deletions.delete(token);
}
const managedAssetHost = {
  withProjectWrite: withLocalProjectWrite,
  projectMediaDir,
  generatedAssetDirectory,
  persistManagedPath: persistManagedLocalAssetPath,
  resolveLocalSource: resolveLocalAssetSource
};
const genericSourceObservations = /* @__PURE__ */ new Map();
const genericSourceAssets = /* @__PURE__ */ new Map();
const locatorListeners = /* @__PURE__ */ new Set();
const ephemeralLocalProjectAssets = /* @__PURE__ */ new Map();
const activeLocalProjectIds = /* @__PURE__ */ new Set();
const localProjectReconciliationTails = /* @__PURE__ */ new Map();
const localProjectReconciliationEpochs = /* @__PURE__ */ new Map();
let localProjectReconciliationEpoch = 0;
const localAssetWatcher = new SourceFileWatcher({
  getPath: (key) => ephemeralLocalProjectAssets.get(key)?.path ?? getLocalAssetPath(key),
  onChange: ({ path, sourceId, previous, state }) => persistWatchedLocatorChange({
    assetId: sourceId,
    change: state.kind === "ready" ? previous.kind === "ready" ? "upserted" : "restored" : state.kind,
    path
  })
});
function subscribeToAssetLocatorChanges(listener) {
  locatorListeners.add(listener);
  return () => locatorListeners.delete(listener);
}
function beginLocalProjectReconciliation(projectId) {
  const previous = localProjectReconciliationTails.get(projectId);
  let release;
  const promise = new Promise((resolve2) => {
    release = resolve2;
  });
  const tail = previous ? previous.then(() => promise) : promise;
  localProjectReconciliationTails.set(projectId, tail);
  localProjectReconciliationEpochs.set(
    projectId,
    (localProjectReconciliationEpochs.get(projectId) ?? 0) + 1
  );
  localProjectReconciliationEpoch += 1;
  return { previous, promise: tail, release };
}
function endLocalProjectReconciliation(projectId, lease) {
  lease.release();
  if (localProjectReconciliationTails.get(projectId) === lease.promise)
    localProjectReconciliationTails.delete(projectId);
}
function waitForLocalProjectReconciliation(projectId) {
  if (projectId) return localProjectReconciliationTails.get(projectId);
  if (localProjectReconciliationTails.size === 0) return void 0;
  return Promise.all(localProjectReconciliationTails.values()).then(
    () => void 0
  );
}
function setWatchedLocalAssetIds(assetIds) {
  const requested = new Set(assetIds);
  const projectSources = [...ephemeralLocalProjectAssets.entries()];
  const projectAssetIds = new Set(
    projectSources.map(([, record]) => record.assetId)
  );
  localAssetWatcher.setSourceIds([
    ...assetIds.filter((id) => !projectAssetIds.has(id)),
    ...projectSources.filter(([, record]) => requested.has(record.assetId)).map(([key]) => key)
  ]);
}
function getLocalAssetPath(assetId, projectId) {
  return getEffectiveLocalAssetRecord(assetId, projectId)?.path;
}
function findLocalAssetPath(assetId, projectId) {
  const direct = getEffectiveLocalAssetRecord(assetId, projectId);
  if (direct) {
    return { assetId, path: direct.path };
  }
  const matches = listEffectiveLocalAssetRecords(projectId).filter(
    (record) => matchesIdReference(record.assetId, assetId)
  );
  if (matches.length === 1) {
    return { assetId: matches[0].assetId, path: matches[0].path };
  }
  if (matches.length > 1) return { ambiguous: matches.length };
  return null;
}
async function listLocalAssetSources(assetIds, projectId) {
  try {
    let reconciliation = waitForLocalProjectReconciliation(projectId);
    while (reconciliation) {
      await reconciliation;
      reconciliation = waitForLocalProjectReconciliation(projectId);
    }
    const reconciliationEpoch = projectId ? localProjectReconciliationEpochs.get(projectId) ?? 0 : void 0;
    const { locators, missingAssetIds, unavailableSources } = inspectLocalAssetLocators(assetIds, projectId);
    if (locators.length === 0) {
      return { missingAssetIds, sources: [], unavailableSources };
    }
    const server = await getSharedAssetServer();
    assertNoLocalProjectReconciliationSince(reconciliationEpoch, projectId);
    return {
      missingAssetIds,
      sources: locators.map((locator) => {
        assertLocalAssetLocatorCurrent(locator);
        return {
          locator,
          ok: true,
          url: server.register(locator.localPath, {
            label: assetRegistrationLabel(locator.assetId, locator.projectId),
            version: locator.sourceRevision,
            ...genericRegistrationOptions(locator.assetId, locator.projectId)
          })
        };
      }),
      unavailableSources
    };
  } catch (error) {
    if (!isAssetSourceSupersession(error)) throw error;
    return {
      missingAssetIds: [],
      sources: [],
      superseded: true,
      unavailableSources: []
    };
  }
}
async function reconcileLocalProjectAssetSources(projectId, sources, projectPath, validateFileSources = true) {
  if (!projectId.trim()) throw new Error("projectId is required");
  const reconciliation = beginLocalProjectReconciliation(projectId);
  try {
    if (reconciliation.previous) await reconciliation.previous;
    const desired = /* @__PURE__ */ new Map();
    for (const source of sources) {
      if (!source.assetId?.trim() || !source.localPath?.trim() || !isAbsolute(source.localPath)) {
        throw new Error(
          "Local Project assets require an id and an absolute source path"
        );
      }
      desired.set(source.assetId, source.localPath);
    }
    activeLocalProjectIds.add(projectId);
    for (const [key, file] of genericSourceAssets) {
      if (file.projectId === projectId && !desired.has(file.id)) {
        genericSourceAssets.delete(key);
        genericSourceObservations.delete(key);
      }
    }
    for (const [assetId, record] of ephemeralLocalProjectAssets) {
      if (record.projectId !== projectId || desired.has(record.assetId))
        continue;
      ephemeralLocalProjectAssets.delete(assetId);
      localAssetWatcher.remove(assetId);
      await revokeSharedAssetRegistration(ephemeralAssetLabel(assetId));
      emitLocatorChange({
        assetId: record.assetId,
        projectId,
        availability: "not-recorded",
        change: "deleted"
      });
    }
    for (const source of sources) {
      if (!source.file || !projectPath) continue;
      const key = ephemeralKey(projectId, source.assetId);
      const previous = genericSourceAssets.get(key);
      const observation = validateFileSources || previous?.sourceRevision !== source.file.sourceRevision || previous?.path !== source.file.path || !genericSourceObservations.has(key) ? !validateFileSources && hasVerifiedPreparedFile(projectPath, projectId, source.file) ? {
        assetId: source.assetId,
        sourceRevision: source.file.sourceRevision,
        availability: "available"
      } : await observeFileSource(projectPath, source.file) : genericSourceObservations.get(key);
      genericSourceAssets.set(key, source.file);
      genericSourceObservations.set(key, observation);
    }
    for (const [assetId, localPath] of desired) {
      await upsertLocalProjectAssetSource({
        assetId,
        localPath,
        projectId,
        ...projectPath ? {
          managed: isPathInsideProjectMedia(localPath, projectPath) || isProjectFileSourcePath(localPath, projectPath)
        } : {}
      });
    }
  } finally {
    endLocalProjectReconciliation(projectId, reconciliation);
  }
}
async function upsertLocalProjectAssetSource(input) {
  const sourceKey = ephemeralKey(input.projectId, input.assetId);
  const previous = ephemeralLocalProjectAssets.get(sourceKey);
  const sameSource = previous?.path === input.localPath;
  const projectPath = getOpenProjectPath(input.projectId);
  const managed = input.managed ?? (sameSource ? previous.managed : Boolean(
    projectPath && isPathInsideProjectMedia(input.localPath, projectPath)
  ));
  const sourceVersion = input.sourceVersion === void 0 ? sameSource ? previous.sourceVersion : null : input.sourceVersion;
  if (sameSource && previous.managed === managed && previous.sourceVersion === sourceVersion) {
    return;
  }
  const readable = checkReadableLocalFile(input.localPath);
  const availability = readable.ok ? "ready" : availabilityForFailure(readable.reason);
  const record = {
    assetId: input.assetId,
    availability,
    managed,
    path: input.localPath,
    projectId: input.projectId,
    sourceRevision: (previous?.sourceRevision ?? 0) + 1,
    sourceVersion
  };
  ephemeralLocalProjectAssets.set(sourceKey, record);
  localAssetWatcher.refresh(sourceKey);
  await revokeSharedAssetRegistration(ephemeralAssetLabel(sourceKey));
  emitLocatorChange({
    assetId: input.assetId,
    projectId: input.projectId,
    availability,
    change: availability === "ready" ? "upserted" : availability === "missing" ? "missing" : "unreadable",
    sourceRevision: record.sourceRevision
  });
}
async function clearEphemeralLocalProjectAssets(projectId) {
  if (projectId === void 0) {
    const projectIds = /* @__PURE__ */ new Set([
      ...activeLocalProjectIds,
      ...[...ephemeralLocalProjectAssets.values()].map(
        (record) => record.projectId
      ),
      ...[...genericSourceAssets.values()].map((file) => file.projectId)
    ]);
    for (const id of projectIds) await clearEphemeralLocalProjectAssets(id);
    return;
  }
  const reconciliation = beginLocalProjectReconciliation(projectId);
  try {
    if (reconciliation.previous) await reconciliation.previous;
    await clearEphemeralLocalProjectAssetsCore(projectId);
  } finally {
    endLocalProjectReconciliation(projectId, reconciliation);
  }
}
async function clearEphemeralLocalProjectAssetsCore(projectId) {
  const assetIds = [];
  for (const [assetId, record] of ephemeralLocalProjectAssets) {
    if (record.projectId !== projectId) continue;
    assetIds.push(assetId);
    ephemeralLocalProjectAssets.delete(assetId);
  }
  for (const [key, file] of genericSourceAssets) {
    if (file.projectId !== projectId) continue;
    genericSourceAssets.delete(key);
    genericSourceObservations.delete(key);
  }
  activeLocalProjectIds.delete(projectId);
  await Promise.all(
    assetIds.map(async (assetId) => {
      localAssetWatcher.remove(assetId);
      await revokeSharedAssetRegistration(ephemeralAssetLabel(assetId));
    })
  );
}
async function cloneLocalAssetLocators(input) {
  const clonedAssetIds = [];
  const failedSourceAssetIds = [];
  if (!input.sourceProjectId?.trim() || !input.targetProjectId?.trim() || !input.assetIdMap || typeof input.assetIdMap !== "object") {
    return { clonedAssetIds, failedSourceAssetIds };
  }
  for (const [sourceAssetId, targetAssetId] of Object.entries(
    input.assetIdMap
  )) {
    if (!sourceAssetId.trim() || !targetAssetId?.trim()) continue;
    const source = getEffectiveLocalAssetRecord(
      sourceAssetId,
      input.sourceProjectId
    );
    if (!source) continue;
    try {
      if (source.managed) {
        await commitManagedAsset(
          {
            assetId: targetAssetId,
            filename: basename(source.path),
            partialSuffix: ".part",
            produce: (partialPath) => link$1(source.path, partialPath).catch(
              () => copyFile$1(source.path, partialPath)
            ),
            projectId: input.targetProjectId,
            sourceVersion: source.sourceVersion
          },
          managedAssetHost
        );
      } else {
        await upsertLocalProjectAssetSource({
          assetId: targetAssetId,
          localPath: source.path,
          projectId: input.targetProjectId
        });
      }
      clonedAssetIds.push(targetAssetId);
    } catch {
      failedSourceAssetIds.push(sourceAssetId);
    }
  }
  return { clonedAssetIds, failedSourceAssetIds };
}
async function ensureLocalAssetSource(input, signal, assertCurrent) {
  assertCurrent?.();
  const result = await ensureLocalSource(
    input,
    {
      host: materializerHost,
      getLocalSource: (assetId) => {
        assertCurrent?.();
        const record = getEffectiveLocalAssetRecord(assetId, input.projectId);
        return record ? {
          localPath: record.path,
          managed: record.managed,
          sourceVersion: record.sourceVersion
        } : void 0;
      },
      persistManagedPath: async (assetId, localPath, projectId, sourceVersion) => {
        assertCurrent?.();
        if (assertCurrent && !activeLocalProjectIds.has(projectId))
          throw Object.assign(
            new Error("Project changed while materializing the asset source"),
            { code: "project-changed" }
          );
        await persistManagedLocalAssetPath(
          assetId,
          localPath,
          projectId,
          sourceVersion
        );
      },
      resolveLocalSource: (assetId) => resolveLocalAssetSource(assetId, input.projectId, assertCurrent)
    },
    signal
  );
  assertCurrent?.();
  return result;
}
async function stageLocalAssetDeletion(input) {
  const projectPath = getOpenProjectPath(input.projectId);
  if (!projectPath || !activeLocalProjectIds.has(input.projectId)) {
    throw new Error("Asset deletion requires the same open local Project");
  }
  return withLocalProjectWrite(input.projectId, async () => {
    for (const source of input.sources)
      await waitForAssetMaterialization(source.assetId);
    const referencedPaths = new Set(
      [...ephemeralLocalProjectAssets.values()].map(
        (record) => resolve(record.path)
      )
    );
    return stageProjectMediaDeletion(
      projectPath,
      input.sources,
      referencedPaths
    );
  });
}
async function deleteLocalAsset(assetId, projectId) {
  if (typeof assetId !== "string" || !assetId.trim()) {
    return { bytesFreed: 0, ok: false };
  }
  await waitForAssetMaterialization(assetId);
  const key = projectId ? ephemeralKey(projectId, assetId) : findEphemeralKey(assetId);
  const ephemeral = key ? ephemeralLocalProjectAssets.get(key) : void 0;
  if (key) ephemeralLocalProjectAssets.delete(key);
  const useEphemeral = activeLocalProjectIds.size > 0;
  const record = useEphemeral ? ephemeral : getLocalAssetRecord(assetId);
  if (!useEphemeral) deleteLocalAssetRecord(assetId);
  await notifyLocatorDeleted(assetId, record?.projectId ?? void 0);
  if (ephemeral && key) {
    localAssetWatcher.remove(key);
    await revokeSharedAssetRegistration(ephemeralAssetLabel(key));
  }
  if (!record?.managed) return { bytesFreed: 0, ok: true };
  const bytesFreed = await removeManagedFile(record.path);
  return { bytesFreed, ok: true };
}
async function getLocalAssetContentSha256(assetId, projectId) {
  if (typeof assetId !== "string" || !assetId.trim()) return null;
  const localPath = getLocalAssetPath(assetId, projectId);
  return localPath ? computeLocalFileContentSha256(localPath) : null;
}
async function persistAssetBytes(input) {
  if (!input.assetId?.trim() || !input.projectId?.trim() || !input.filename?.trim() || !(input.bytes instanceof Uint8Array)) {
    return {
      message: "assetId, projectId, filename, and bytes are required",
      ok: false,
      reason: "invalid_input"
    };
  }
  try {
    await commitManagedAsset(
      {
        assetId: input.assetId,
        filename: input.filename,
        partialSuffix: ".part",
        produce: (partialPath) => writeFile(partialPath, input.bytes, { mode: 384 }),
        projectId: input.projectId
      },
      managedAssetHost
    );
    const source = await resolveLocalAssetSource(
      input.assetId,
      input.projectId
    );
    if (!source.ok) return source;
    return { ...source, bytesWritten: input.bytes.byteLength };
  } catch (error) {
    return {
      message: `Failed to persist asset bytes: ${extractErrorMessage(error)}`,
      ok: false,
      reason: "write_failed"
    };
  }
}
async function persistGeneratedAsset(input) {
  return persistGeneratedAsset$1(input, {
    ...managedAssetHost,
    resolveLocalSource: (assetId) => resolveLocalAssetSource(assetId, input.projectId)
  });
}
async function resolveLocalAssetSource(assetId, projectId, assertCurrent) {
  try {
    return await resolveLocalAssetSourceUncaught(
      assetId,
      projectId,
      assertCurrent
    );
  } catch (error) {
    if (!isAssetSourceSupersession(error)) throw error;
    return {
      message: "The asset source changed while it was being resolved.",
      ok: false,
      reason: "superseded"
    };
  }
}
async function resolveLocalAssetSourceUncaught(assetId, projectId, assertCurrent) {
  if (typeof assetId !== "string" || assetId.trim().length === 0) {
    return {
      message: "Invalid asset id",
      ok: false,
      reason: "invalid_asset_id"
    };
  }
  let reconciliation = waitForLocalProjectReconciliation(projectId);
  while (reconciliation) {
    await reconciliation;
    reconciliation = waitForLocalProjectReconciliation(projectId);
  }
  const reconciliationEpoch = projectId ? localProjectReconciliationEpochs.get(projectId) ?? 0 : void 0;
  const record = getEffectiveLocalAssetRecord(assetId, projectId);
  if (!record) {
    return {
      message: "No local source file is recorded for this asset",
      ok: false,
      reason: "not_recorded",
      sourceRevision: 0
    };
  }
  const recordSnapshot = {
    assetId: record.assetId,
    availability: record.availability,
    managed: record.managed,
    path: record.path,
    projectId: record.projectId,
    sourceRevision: record.sourceRevision,
    sourceVersion: record.sourceVersion,
    requireIdentity: ephemeralLocalProjectAssets.get(
      ephemeralKey(record.projectId, record.assetId)
    ) === record,
    record
  };
  const genericSourceKey = projectId ? ephemeralKey(projectId, assetId) : void 0;
  const genericSourceFile = genericSourceKey ? genericSourceAssets.get(genericSourceKey) : void 0;
  if (projectId) {
    const projectPath = getOpenProjectPath(projectId);
    if (genericSourceFile && genericSourceKey && projectPath) {
      const observation = await observeFileSource(
        projectPath,
        genericSourceFile
      );
      assertNoLocalProjectReconciliationSince(reconciliationEpoch, projectId);
      assertCurrent?.();
      assertLocalAssetRecordCurrent(assetId, projectId, recordSnapshot);
      assertGenericSourceCurrent(genericSourceKey, genericSourceFile);
      genericSourceObservations.set(genericSourceKey, observation);
      if (observation.availability !== "available")
        return {
          ok: false,
          reason: observation.availability === "missing" ? "missing" : "unreadable",
          message: observation.message ?? "This file source is unavailable.",
          sourceRevision: record.sourceRevision
        };
    }
  }
  const readable = checkReadableLocalFile(record.path);
  if (!readable.ok) {
    assertCurrent?.();
    assertLocalAssetRecordCurrent(assetId, projectId, recordSnapshot);
    const unavailable = reconcileRecordAvailability(
      record,
      availabilityForFailure(readable.reason)
    );
    assertResolvedLocalAssetRecordCurrent(assetId, projectId, unavailable);
    return {
      ...readable,
      locatorKind: unavailable.managed ? "managed-local" : "linked-local",
      sourceRevision: unavailable.sourceRevision
    };
  }
  const server = await getSharedAssetServer();
  assertNoLocalProjectReconciliationSince(reconciliationEpoch, projectId);
  assertCurrent?.();
  assertLocalAssetRecordCurrent(assetId, projectId, recordSnapshot);
  assertGenericSourceCurrent(genericSourceKey, genericSourceFile);
  const ready = reconcileRecordAvailability(record, "ready");
  assertResolvedLocalAssetRecordCurrent(assetId, projectId, ready);
  return {
    locator: {
      assetId: ready.assetId,
      kind: ready.managed ? "managed-local" : "linked-local",
      localPath: ready.path,
      projectId: ready.projectId,
      sourceRevision: ready.sourceRevision
    },
    ok: true,
    url: server.register(ready.path, {
      label: assetRegistrationLabel(assetId, ready.projectId),
      version: ready.sourceRevision,
      ...genericRegistrationOptions(assetId, ready.projectId)
    })
  };
}
function assertGenericSourceCurrent(key, file) {
  if (file && (!key || genericSourceAssets.get(key) !== file))
    throw Object.assign(
      new Error("Asset source changed while resolving the local asset source"),
      { code: "asset-source-changed" }
    );
}
function assertNoLocalProjectReconciliationSince(epoch, projectId) {
  if (epoch === void 0) return;
  const current = projectId ? localProjectReconciliationEpochs.get(projectId) ?? 0 : localProjectReconciliationEpoch;
  if (current !== epoch)
    throw Object.assign(
      new Error("Asset source changed while resolving the local asset source"),
      { code: "asset-source-changed" }
    );
}
function assertLocalAssetLocatorCurrent(locator) {
  const current = getEffectiveLocalAssetRecord(
    locator.assetId,
    locator.projectId ?? void 0
  );
  if (!current || current.assetId !== locator.assetId || current.path !== locator.localPath || current.projectId !== locator.projectId || current.sourceRevision !== locator.sourceRevision || (current.managed ? "managed-local" : "linked-local") !== locator.kind)
    throw Object.assign(
      new Error("Asset source changed while resolving the local asset source"),
      { code: "asset-source-changed" }
    );
}
function assertLocalAssetRecordCurrent(assetId, projectId, snapshot) {
  const current = getEffectiveLocalAssetRecord(assetId, projectId);
  if (!current || snapshot.requireIdentity && current !== snapshot.record || current.assetId !== snapshot.assetId || current.availability !== snapshot.availability || current.managed !== snapshot.managed || current.path !== snapshot.path || current.projectId !== snapshot.projectId || current.sourceRevision !== snapshot.sourceRevision || current.sourceVersion !== snapshot.sourceVersion)
    throw Object.assign(
      new Error("Asset source changed while resolving the local asset source"),
      { code: "asset-source-changed" }
    );
}
function assertResolvedLocalAssetRecordCurrent(assetId, projectId, expected) {
  const current = getEffectiveLocalAssetRecord(assetId, projectId);
  if (!current || current.assetId !== expected.assetId || current.availability !== expected.availability || current.managed !== expected.managed || current.path !== expected.path || current.projectId !== expected.projectId || current.sourceRevision !== expected.sourceRevision || current.sourceVersion !== expected.sourceVersion)
    throw Object.assign(
      new Error("Asset source changed while resolving the local asset source"),
      { code: "asset-source-changed" }
    );
}
function inspectLocalAssetLocators(assetIds, projectId) {
  const requestedIds = Array.isArray(assetIds) ? new Set(
    assetIds.filter(
      (assetId) => typeof assetId === "string" && assetId.length > 0
    )
  ) : null;
  const locators = [];
  const missingAssetIds = [];
  const unavailableSources = [];
  const records = new Map(
    listEffectiveLocalAssetRecords(projectId).map((record) => [
      record.assetId,
      record
    ])
  );
  const ids = requestedIds ?? new Set(records.keys());
  for (const assetId of ids) {
    const record = records.get(assetId);
    if (!record) {
      unavailableSources.push({
        assetId,
        reason: "not_recorded",
        sourceRevision: 0
      });
      continue;
    }
    const observation = record.projectId ? genericSourceObservations.get(
      ephemeralKey(record.projectId, record.assetId)
    ) : void 0;
    if (observation && observation.availability !== "available") {
      if (observation.availability === "missing")
        missingAssetIds.push(record.assetId);
      unavailableSources.push({
        assetId: record.assetId,
        locatorKind: record.managed ? "managed-local" : "linked-local",
        reason: observation.availability === "missing" ? "missing" : "unreadable",
        sourceRevision: record.sourceRevision
      });
      continue;
    }
    const readable = checkReadableLocalFile(record.path);
    if (!readable.ok) {
      if (readable.reason === "missing") missingAssetIds.push(record.assetId);
      const unavailable = reconcileRecordAvailability(
        record,
        availabilityForFailure(readable.reason)
      );
      unavailableSources.push({
        assetId: unavailable.assetId,
        locatorKind: unavailable.managed ? "managed-local" : "linked-local",
        reason: readable.reason,
        sourceRevision: unavailable.sourceRevision
      });
      continue;
    }
    const ready = reconcileRecordAvailability(record, "ready");
    locators.push({
      assetId: ready.assetId,
      kind: ready.managed ? "managed-local" : "linked-local",
      localPath: ready.path,
      projectId: ready.projectId,
      sourceRevision: ready.sourceRevision
    });
  }
  return { locators, missingAssetIds, unavailableSources };
}
function genericRegistrationOptions(assetId, projectId) {
  const file = projectId && genericSourceAssets.get(ephemeralKey(projectId, assetId));
  return file ? { inert: true, filename: file.filename } : void 0;
}
function ephemeralKey(projectId, assetId) {
  return JSON.stringify([projectId, assetId]);
}
function findEphemeralKey(assetId) {
  const matches = [...ephemeralLocalProjectAssets.entries()].filter(
    ([, record]) => record.assetId === assetId
  );
  return matches.length === 1 ? matches[0][0] : void 0;
}
function ephemeralAssetLabel(key) {
  return `local-project:${key}`;
}
function assetRegistrationLabel(assetId, projectId) {
  const key = projectId ? ephemeralKey(projectId, assetId) : findEphemeralKey(assetId);
  return key && ephemeralLocalProjectAssets.has(key) ? ephemeralAssetLabel(key) : assetId;
}
function getEffectiveLocalAssetRecord(assetId, projectId) {
  const key = projectId ? ephemeralKey(projectId, assetId) : findEphemeralKey(assetId);
  const ephemeral = key ? ephemeralLocalProjectAssets.get(key) : void 0;
  if (activeLocalProjectIds.size > 0) {
    return ephemeral && activeLocalProjectIds.has(ephemeral.projectId) ? ephemeral : void 0;
  }
  if (ephemeral) return ephemeral;
  const persisted = getLocalAssetRecord(assetId);
  return persisted && (!projectId || persisted.projectId === projectId) ? persisted : void 0;
}
function listEffectiveLocalAssetRecords(projectId) {
  if (activeLocalProjectIds.size > 0) {
    if (projectId && !activeLocalProjectIds.has(projectId)) return [];
    return [...ephemeralLocalProjectAssets.values()].filter(
      (record) => activeLocalProjectIds.has(record.projectId) && (!projectId || record.projectId === projectId)
    );
  }
  const records = new Map(
    listLocalAssetRecords(projectId).map((record) => [record.assetId, record])
  );
  for (const record of ephemeralLocalProjectAssets.values()) {
    if (projectId && record.projectId !== projectId) continue;
    records.set(record.assetId, record);
  }
  return [...records.values()];
}
async function persistManagedLocalAssetPath(assetId, localPath, projectId, sourceVersion = null) {
  if (activeLocalProjectIds.has(projectId)) {
    await upsertLocalProjectAssetSource({
      assetId,
      localPath,
      managed: true,
      projectId,
      sourceVersion
    });
    return;
  }
  const previous = getLocalAssetRecord(assetId);
  const current = upsertLocalAsset(assetId, localPath, {
    managed: true,
    projectId,
    sourceVersion
  });
  await notifyLocatorUpserted(assetId, current?.sourceRevision);
  if (previous?.managed && previous.path !== localPath) {
    await removeManagedFile(previous.path);
  }
}
function isAssetSourceSupersession(error) {
  return typeof error === "object" && error !== null && ["asset-source-changed", "project-changed"].includes(
    error.code
  );
}
async function notifyLocatorUpserted(assetId, sourceRevision) {
  localAssetWatcher.refresh(assetId);
  await revokeSharedAssetRegistration(assetId);
  emitLocatorChange({
    assetId,
    availability: "ready",
    change: "upserted",
    ...sourceRevision === void 0 ? {} : { sourceRevision }
  });
}
async function notifyLocatorDeleted(assetId, projectId) {
  localAssetWatcher.remove(assetId);
  await revokeSharedAssetRegistration(assetId);
  emitLocatorChange({
    assetId,
    ...projectId ? { projectId } : {},
    availability: "not-recorded",
    change: "deleted"
  });
}
function persistWatchedLocatorChange({
  path,
  ...change
}) {
  const sourceKey = change.assetId;
  const original = ephemeralLocalProjectAssets.get(sourceKey);
  if (original) {
    if (original.path !== path) return;
    const current = checkReadableLocalFile(path);
    if ((change.change === "upserted" || change.change === "restored") !== current.ok)
      return;
  }
  if (original)
    change = {
      ...change,
      assetId: original.assetId,
      ...original.projectId ? { projectId: original.projectId } : {}
    };
  if (original && genericSourceAssets.has(sourceKey)) {
    genericSourceObservations.set(sourceKey, {
      assetId: original.assetId,
      availability: "changed",
      message: "The source changed and must be verified again."
    });
    void revokeSharedAssetRegistration(ephemeralAssetLabel(sourceKey)).catch(
      (error) => console.warn("Could not revoke a changed file source", error)
    );
  }
  if (change.change === "upserted") {
    const ephemeral2 = ephemeralLocalProjectAssets.get(sourceKey);
    if (ephemeral2) {
      const updated2 = {
        ...ephemeral2,
        sourceRevision: ephemeral2.sourceRevision + 1
      };
      ephemeralLocalProjectAssets.set(sourceKey, updated2);
      emitLocatorChange({
        ...change,
        availability: updated2.availability,
        sourceRevision: updated2.sourceRevision
      });
      return;
    }
    if (activeLocalProjectIds.size > 0) return;
    const record = bumpLocalAssetSourceRevision(change.assetId);
    if (!record) return;
    emitLocatorChange({
      ...change,
      availability: record.availability,
      sourceRevision: record.sourceRevision
    });
    return;
  }
  const availability = change.change === "restored" ? "ready" : change.change === "missing" ? "missing" : "unreadable";
  const ephemeral = ephemeralLocalProjectAssets.get(sourceKey);
  if (ephemeral) {
    if (ephemeral.availability === availability) return;
    const updated2 = {
      ...ephemeral,
      availability,
      sourceRevision: ephemeral.sourceRevision + 1
    };
    ephemeralLocalProjectAssets.set(sourceKey, updated2);
    emitLocatorChange({
      ...change,
      availability,
      sourceRevision: updated2.sourceRevision
    });
    return;
  }
  if (activeLocalProjectIds.size > 0) return;
  const updated = setLocalAssetAvailability(change.assetId, availability);
  if (!updated.changed) return;
  emitLocatorChange({
    ...change,
    availability,
    ...updated.record ? { sourceRevision: updated.record.sourceRevision } : {}
  });
}
function reconcileRecordAvailability(record, availability) {
  if (record.availability === availability) return record;
  const ephemeral = ephemeralLocalProjectAssets.get(
    ephemeralKey(record.projectId, record.assetId)
  );
  let updated;
  if (ephemeral && ephemeral === record) {
    const current = {
      ...ephemeral,
      availability,
      sourceRevision: ephemeral.sourceRevision + 1
    };
    ephemeralLocalProjectAssets.set(
      ephemeralKey(ephemeral.projectId, ephemeral.assetId),
      current
    );
    updated = current;
  } else {
    const result = setLocalAssetAvailability(record.assetId, availability);
    if (!result.changed || !result.record) return result.record ?? record;
    updated = result.record;
  }
  emitLocatorChange({
    assetId: updated.assetId,
    ...ephemeral && ephemeral === record ? { projectId: ephemeral.projectId } : {},
    availability,
    change: availability === "ready" ? "restored" : availability,
    sourceRevision: updated.sourceRevision
  });
  return updated;
}
function availabilityForFailure(reason) {
  return reason === "missing" ? "missing" : "unreadable";
}
function emitLocatorChange(change) {
  for (const listener of locatorListeners) {
    try {
      listener(change);
    } catch (error) {
      console.warn("[desktop-local-assets] locator listener failed", {
        assetId: change.assetId,
        error: extractErrorMessage(error)
      });
    }
  }
}
const service = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  clearEphemeralLocalProjectAssets,
  cloneLocalAssetLocators,
  deleteLocalAsset,
  ensureLocalAssetSource,
  findLocalAssetPath,
  getLocalAssetContentSha256,
  getLocalAssetPath,
  listActiveMaterializations,
  listLocalAssetSources,
  persistAssetBytes,
  persistGeneratedAsset,
  reconcileLocalProjectAssetSources,
  resolveLocalAssetSource,
  setWatchedLocalAssetIds,
  stageLocalAssetDeletion,
  subscribeToAssetLocatorChanges,
  subscribeToAssetMaterializationProgress
}, Symbol.toStringTag, { value: "Module" }));
export {
  getLocalAssetRecord as a,
  resolveLocalAssetSource as b,
  clearEphemeralLocalProjectAssets as c,
  deleteProjectLocalAssetRecords as d,
  ensureLocalAssetSource as e,
  listLocalAssetSources as f,
  getLocalAssetPath as g,
  cloneLocalAssetLocators as h,
  deleteLocalAsset as i,
  stageLocalAssetDeletion as j,
  restoreLocalAssetDeletion as k,
  listProjectAssetIdsForDeletion as l,
  materializerHost as m,
  getLocalAssetContentSha256 as n,
  persistAssetBytes as o,
  purgeLocalAssetDeletion as p,
  setWatchedLocalAssetIds as q,
  reconcileLocalProjectAssetSources as r,
  subscribeToAssetLocatorChanges as s,
  findLocalAssetPath as t,
  persistGeneratedAsset as u,
  service as v
};
