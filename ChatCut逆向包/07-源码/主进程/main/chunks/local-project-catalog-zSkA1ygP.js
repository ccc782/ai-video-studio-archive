import { J as findManagedProject, m as managedProjectPath, i as isFullId, g as revokeSharedAssetRegistration, h as projectCoverLabel, dN as readProjectCoverUrl$1, dU as projectCoverDirectory$1, dV as readLocalProjectMetadata, dW as PROJECT_SAVE_PENDING, dX as unavailableLocalProject, j as entryExists, dY as parseProjectLibraryManifest, dZ as forgetLocalProjectMetadata } from "./file-ref-args-DuLev8h5.js";
import { withProjectFileAccess, beginProjectFileTransaction } from "@chatcut/flux/project/file-transaction";
import { mkdir, lstat, rm, readFile, rename, open, unlink } from "node:fs/promises";
import path__default from "node:path";
import { d as assertProjectCanOpen, k as getRememberedProjectPath, A as findRememberedProjectPath, p as projectsRoot, J as registerUnlistedManagedProjects, l as listRememberedProjectPaths, i as isLocalProjectDeleted, c as getOpenProjectPath, w as withLocalProjectWrite, G as getRememberedProject, K as updateRememberedProjectMetadata } from "./paths-DGIQfcGm.js";
import { nativeImage, net, app } from "electron";
import { w as writeAtomicFile } from "./is-record-De4unD35.js";
import { l as logMainTelemetry } from "./main-telemetry-logger-BcFjHpl0.js";
async function locateProject(projectId) {
  assertProjectCanOpen(projectId);
  const remembered = getRememberedProjectPath(projectId);
  const existing = remembered ? findRememberedProjectPath(projectId) : await findManagedProject(projectsRoot(), projectId);
  return {
    exists: existing !== null,
    ok: true,
    projectPath: existing ?? remembered ?? managedProjectPath(projectsRoot(), projectId)
  };
}
async function listLocalProjectLocations(projectIds) {
  await registerUnlistedManagedProjects();
  return new Map(
    listRememberedProjectPaths(projectIds).filter(
      ([id]) => !isLocalProjectDeleted(id)
    )
  );
}
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const updates = /* @__PURE__ */ new Map();
const downloads = /* @__PURE__ */ new Map();
const listeners = /* @__PURE__ */ new Set();
function projectCoverDirectory(projectId) {
  return projectCoverDirectory$1(app.getPath("sessionData"), projectId);
}
function readProjectCoverUrl(projectId) {
  return readProjectCoverUrl$1(app.getPath("sessionData"), projectId);
}
function subscribeProjectCoverChanges(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
async function saveProjectCover(input) {
  if (!input || !isFullId(input.projectId) || input.dataUrl !== null && (typeof input.dataUrl !== "string" || !input.dataUrl.startsWith("data:image/png;base64,") || input.dataUrl.length > MAX_COVER_BYTES * 1.4)) {
    return Promise.reject(new Error("Invalid Project cover"));
  }
  const projectPath = getOpenProjectPath(input.projectId);
  if (!projectPath) return Promise.reject(new Error("Project is not open"));
  const bytes = input.dataUrl === null ? null : normalizeCover(
    Buffer.from(
      input.dataUrl.slice("data:image/png;base64,".length),
      "base64"
    )
  );
  return updateCover(input.projectId, bytes, () => {
    if (getOpenProjectPath(input.projectId) !== projectPath)
      throw new Error("Project changed before saving its cover");
    return true;
  });
}
function downloadProjectCover(input, signal) {
  if (!input || !isFullId(input.projectId) || typeof input.url !== "string")
    return Promise.reject(new Error("Invalid Project cover download"));
  const existing = downloads.get(input.projectId);
  if (existing) return existing.work;
  const controller = new AbortController();
  const ownedSignal = controller.signal;
  const release = () => {
    if (downloads.get(input.projectId)?.work === pending)
      downloads.delete(input.projectId);
  };
  const pending = withLocalProjectWrite(
    input.projectId,
    () => downloadCover(input, ownedSignal).finally(release)
  ).finally(release);
  downloads.set(input.projectId, { controller, work: pending });
  return pending;
}
function cancelProjectCoverDownload(projectId) {
  downloads.get(projectId)?.controller.abort(
    new DOMException("Project cover download canceled", "AbortError")
  );
}
async function downloadCover({ projectId, url }, signal) {
  if (await readProjectCoverUrl(projectId) !== void 0) return;
  if (!(await locateProject(projectId)).exists) return;
  const parsed = new URL(url);
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password)
    throw new Error("Unsupported Project cover URL");
  const timeout = AbortSignal.timeout(8e3);
  const downloadSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await net.fetch(parsed.toString(), {
    signal: downloadSignal
  });
  if (!response.ok || !response.body)
    throw new Error(`Project cover download failed (HTTP ${response.status})`);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_COVER_BYTES)
        throw new Error("Project cover image is too large");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => void 0);
    reader.releaseLock();
  }
  downloadSignal.throwIfAborted();
  const bytes = normalizeCover(Buffer.concat(chunks));
  await updateCover(projectId, bytes, async () => {
    downloadSignal.throwIfAborted();
    return (await locateProject(projectId)).exists && await readProjectCoverUrl(projectId) === void 0;
  });
}
function normalizeCover(bytes) {
  const image = nativeImage.createFromBuffer(bytes);
  if (image.isEmpty()) throw new Error("Invalid Project cover image");
  const { width, height } = image.getSize();
  return (Math.max(width, height) > 640 ? image.resize(width >= height ? { width: 640 } : { height: 640 }) : image).toPNG();
}
function updateCover(projectId, bytes, shouldWrite) {
  return withLocalProjectWrite(projectId, async () => {
    const previous = updates.get(projectId);
    const pending = (previous ?? Promise.resolve()).catch(() => void 0).then(async () => {
      if (!await shouldWrite()) return;
      const directory = projectCoverDirectory(projectId);
      await mkdir(directory, { recursive: true });
      const entry = await lstat(directory);
      if (!entry.isDirectory() || entry.isSymbolicLink())
        throw new Error("Project cover cache must be a real directory");
      if (bytes === null) {
        await writeAtomicFile(path__default.join(directory, "cover.empty"), "");
        await rm(path__default.join(directory, "cover.png"), { force: true });
        await revokeSharedAssetRegistration(projectCoverLabel(projectId));
      } else {
        await writeAtomicFile(path__default.join(directory, "cover.png"), bytes);
        await rm(path__default.join(directory, "cover.empty"), { force: true });
      }
      const thumbnailUrl = await readProjectCoverUrl(projectId);
      if (thumbnailUrl !== void 0) {
        for (const listener of listeners) {
          try {
            listener({ projectId, thumbnailUrl });
          } catch {
            logMainTelemetry({
              eventName: "desktop.project_cover_notification_failed",
              fields: { projectId },
              level: "warn"
            });
          }
        }
      }
    });
    updates.set(projectId, pending);
    try {
      await pending;
    } finally {
      if (updates.get(projectId) === pending) updates.delete(projectId);
    }
  });
}
async function readRegisteredProjectMetadata(request = {}) {
  return (await readLocalProjectCatalog(request)).projects;
}
async function readLocalProjectCatalog(request = {}) {
  const locations = await listLocalProjectLocations(request.projectIds);
  const results = [];
  for (const [registeredProjectId, projectPath] of locations) {
    const remembered = getRememberedProject(registeredProjectId);
    try {
      const metadata = await readLocalProjectMetadata(
        registeredProjectId,
        projectPath,
        remembered?.name ?? registeredProjectId
      );
      if (!metadata) throw new Error(PROJECT_SAVE_PENDING);
      const thumbnailUrl = await readProjectCoverUrl(registeredProjectId).catch(
        () => void 0
      );
      try {
        updateRememberedProjectMetadata(registeredProjectId, {
          name: metadata.name
        });
      } catch (error) {
        console.warn("[project-catalog] Failed to refresh project name", error);
      }
      results.push({
        ...metadata,
        projectPath,
        locationStatus: "available",
        lastOpenedAt: remembered?.lastOpenedAt,
        ...thumbnailUrl !== void 0 ? { thumbnailUrl } : {}
      });
    } catch (error) {
      results.push(
        unavailableLocalProject(
          registeredProjectId,
          projectPath,
          remembered ?? {},
          error
        )
      );
    }
  }
  return { localProjectIds: [...locations.keys()], projects: results };
}
async function renameRegisteredProject(request) {
  const projectPath = getRememberedProjectPath(request.projectId) ?? await findManagedProject(projectsRoot(), request.projectId);
  if (!projectPath) return { materialized: false, ok: true };
  const projectFile = path__default.join(projectPath, "project.json");
  try {
    if (!await entryExists(projectFile)) {
      return failure("Registered local Project manifest is missing");
    }
    if (getOpenProjectPath(request.projectId)) {
      return failure("The Project is open and must be renamed by the editor");
    }
    return await withLocalProjectWrite(
      request.projectId,
      () => withProjectFileAccess(projectFile, async () => {
        assertProjectIsNotOpen(request.projectId);
        const text = await readFile(projectFile, "utf8");
        const value = JSON.parse(text);
        const manifest = parseProjectLibraryManifest(value);
        if (manifest.projectId !== request.projectId) {
          throw new Error(
            "Local Project manifest ID does not match the registry"
          );
        }
        if (manifest.name !== request.expectedName) {
          throw new Error("Local Project name changed; refresh and try again");
        }
        if (manifest.name === request.name) {
          return { materialized: true, name: request.name, ok: true };
        }
        const updated = {
          ...value,
          name: request.name
        };
        parseProjectLibraryManifest(updated);
        const updatedText = JSON.stringify(updated, null, 2);
        const transaction = await beginProjectFileTransaction(projectFile, []);
        try {
          if (await transaction.beforeWrite(projectFile, updatedText)) {
            await writeTemporaryFile(
              transaction.temporaryPath(projectFile),
              updatedText
            );
            assertProjectIsNotOpen(request.projectId);
            await rename(transaction.temporaryPath(projectFile), projectFile);
          }
          await transaction.commit();
          forgetLocalProjectMetadata(projectFile);
        } catch (error) {
          await transaction.rollback();
          throw error;
        }
        return { materialized: true, name: request.name, ok: true };
      })
    );
  } catch (error) {
    return failure(error instanceof Error ? error.message : String(error));
  }
}
function assertProjectIsNotOpen(projectId) {
  if (getOpenProjectPath(projectId)) {
    throw new Error("The Project became open before its rename was saved");
  }
}
function failure(message) {
  return { message, ok: false };
}
async function writeTemporaryFile(filePath, text) {
  let handle = null;
  try {
    handle = await open(filePath, "wx");
    await handle.writeFile(text, "utf8");
    await handle.sync();
    await handle.close();
    handle = null;
  } catch (error) {
    await handle?.close().catch(() => void 0);
    await unlink(filePath).catch(() => void 0);
    throw error;
  }
}
const localProjectCatalog = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  readLocalProjectCatalog,
  readRegisteredProjectMetadata,
  renameRegisteredProject
}, Symbol.toStringTag, { value: "Module" }));
export {
  subscribeProjectCoverChanges as a,
  renameRegisteredProject as b,
  cancelProjectCoverDownload as c,
  downloadProjectCover as d,
  readRegisteredProjectMetadata as e,
  localProjectCatalog as f,
  locateProject as l,
  projectCoverDirectory as p,
  readLocalProjectCatalog as r,
  saveProjectCover as s
};
