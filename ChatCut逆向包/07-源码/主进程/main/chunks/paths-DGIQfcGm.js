import { app } from "electron";
import { join } from "path";
import { existsSync } from "node:fs";
import path__default from "node:path";
import { i as isFullId, dQ as isDeletedLocalProject, j as entryExists, dM as readProjectLocationRegistry$1, d_ as mutateProjectLocationRegistry, d$ as rememberProjectInRegistry, e0 as mutateProjectLocationRegistrySync, e1 as findUnlistedManagedProjects, e2 as forgetProjectInRegistry } from "./file-ref-args-DuLev8h5.js";
import { readFile, lstat, unlink, readdir, mkdir } from "node:fs/promises";
import { w as writeAtomicFile } from "./is-record-De4unD35.js";
function directory() {
  return path__default.join(app.getPath("userData"), "deleted-projects");
}
function isLocalProjectDeleted(projectId) {
  return isFullId(projectId) && isDeletedLocalProject(app.getPath("userData"), projectId);
}
const deletedListeners = /* @__PURE__ */ new Set();
function onLocalProjectDeleted(listener) {
  deletedListeners.add(listener);
  return () => deletedListeners.delete(listener);
}
async function recordLocalProjectDeleted(projectId, options = {}) {
  if (!isFullId(projectId)) throw new Error("Invalid deleted Project ID");
  if (isLocalProjectDeleted(projectId)) return;
  await mkdir(directory(), { recursive: true });
  await writeAtomicFile(
    path__default.join(directory(), `${projectId}.json`),
    JSON.stringify({
      projectId,
      deletedAt: (/* @__PURE__ */ new Date()).toISOString(),
      ...options
    })
  );
  for (const listener of deletedListeners) {
    try {
      listener(projectId);
    } catch (error) {
      console.error("Project deletion listener failed", error);
    }
  }
}
async function listDeletedProjectIds() {
  const entries = await readdir(directory(), { withFileTypes: true }).catch(
    (error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  );
  return entries.flatMap((entry) => {
    const id = entry.name.slice(0, -5);
    return entry.isFile() && entry.name.endsWith(".json") && isFullId(id) ? [id] : [];
  });
}
async function reopenTrashedProject(projectId, projectPath) {
  if (!isLocalProjectDeleted(projectId)) return;
  const marker = path__default.join(directory(), `${projectId}.json`);
  const record = JSON.parse(await readFile(marker, "utf8"));
  if (record.trashed !== true) return;
  if (!await entryExists(projectPath)) return;
  const bundle = await lstat(projectPath);
  const manifestPath = path__default.join(projectPath, "project.json");
  const manifestFile = await lstat(manifestPath);
  if (!bundle.isDirectory() || bundle.isSymbolicLink() || !manifestFile.isFile() || manifestFile.isSymbolicLink())
    throw new Error("Restored Project must be a real project directory");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.projectId !== projectId)
    throw new Error("Restored Project ID does not match");
  assertProjectNotDeleting(projectId);
  if (existsSync(
    path__default.join(
      app.getPath("userData"),
      "project-deletions",
      `${projectId}.json`
    )
  ))
    throw new Error("Local Project deletion is unfinished; retry deleting it");
  await unlink(marker);
}
const writes = /* @__PURE__ */ new Map();
const deleting = /* @__PURE__ */ new Set();
function assertProjectNotDeleting(projectId) {
  if (deleting.has(projectId)) {
    throw new Error("Local Project deletion is in progress");
  }
}
function isLocalProjectDeleting(projectId) {
  return deleting.has(projectId);
}
async function withLocalProjectWrite(projectId, write) {
  assertProjectNotDeleting(projectId);
  if (isLocalProjectDeleted(projectId))
    throw new Error("Local Project was removed");
  const pending = Promise.resolve().then(write);
  const active = writes.get(projectId) ?? /* @__PURE__ */ new Set();
  active.add(pending);
  writes.set(projectId, active);
  try {
    return await pending;
  } finally {
    active.delete(pending);
    if (active.size === 0) writes.delete(projectId);
  }
}
async function withLocalProjectDeletion(projectId, remove, beforeDrain) {
  assertProjectNotDeleting(projectId);
  deleting.add(projectId);
  let timer;
  try {
    beforeDrain?.();
    await Promise.race([
      Promise.allSettled([...writes.get(projectId) ?? []]),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Local Project still has pending file writes")),
          1e4
        );
      })
    ]);
    return await remove();
  } finally {
    clearTimeout(timer);
    deleting.delete(projectId);
  }
}
const projectWindows = /* @__PURE__ */ new Map();
const projectWindowGenerations = /* @__PURE__ */ new Map();
let focusedRendererId = 0;
function advanceProjectWindowGeneration(rendererId) {
  projectWindowGenerations.set(
    rendererId,
    (projectWindowGenerations.get(rendererId) ?? 0) + 1
  );
}
function clearOpenProject(rendererId) {
  if (rendererId === void 0) {
    projectWindows.clear();
    for (const id of projectWindowGenerations.keys())
      advanceProjectWindowGeneration(id);
    focusedRendererId = 0;
    return;
  }
  advanceProjectWindowGeneration(rendererId);
  for (const [id, project] of projectWindows)
    if (project.rendererId === rendererId) projectWindows.delete(id);
}
function getProjectWindowGeneration(rendererId) {
  return projectWindowGenerations.get(rendererId) ?? 0;
}
function setFocusedProjectRenderer(rendererId) {
  focusedRendererId = rendererId;
}
function getOpenProjectId(rendererId = focusedRendererId) {
  for (const [id, project] of projectWindows)
    if (project.rendererId === rendererId && project.projectPath) return id;
  return null;
}
function listOpenProjects() {
  return [...projectWindows].flatMap(
    ([projectId, entry]) => entry.projectPath ? [
      {
        projectId,
        projectPath: entry.projectPath,
        rendererId: entry.rendererId
      }
    ] : []
  );
}
function getProjectWindowProjectId(rendererId) {
  for (const [projectId, owner] of projectWindows)
    if (owner.rendererId === rendererId) return projectId;
  return null;
}
function getOpenProjectRendererId(projectId) {
  const project = projectWindows.get(projectId);
  return project?.projectPath ? project.rendererId : null;
}
function getProjectWindowRendererId(projectId) {
  return projectWindows.get(projectId)?.rendererId ?? null;
}
function claimProjectWindow(projectId, rendererId) {
  assertProjectCanOpen(projectId, rendererId);
  for (const [id, entry] of projectWindows)
    if (entry.rendererId === rendererId && !entry.projectPath && id !== projectId)
      projectWindows.delete(id);
  if (!projectWindows.has(projectId))
    projectWindows.set(projectId, { rendererId });
}
function hasProjectWindowClaim(rendererId) {
  return [...projectWindows.values()].some(
    (entry) => entry.rendererId === rendererId
  );
}
function releaseProjectWindowClaim(projectId, rendererId) {
  const project = projectWindows.get(projectId);
  if (project?.rendererId === rendererId && !project.projectPath)
    projectWindows.delete(projectId);
}
function getOpenProjectPath(projectId, rendererId) {
  const id = projectId ?? getOpenProjectId(rendererId);
  const project = id ? projectWindows.get(id) : void 0;
  if (rendererId !== void 0 && project?.rendererId !== rendererId)
    return null;
  return project?.projectPath ?? null;
}
function resolveProjectPath(projectId) {
  return getOpenProjectPath(projectId) ?? findRememberedProjectPath(projectId);
}
function assertProjectCanOpen(projectId, rendererId) {
  assertProjectNotDeleting(projectId);
  if (isLocalProjectDeleted(projectId))
    throw new Error("Local Project was removed");
  if (existsSync(
    path__default.join(
      app.getPath("userData"),
      "project-deletions",
      `${projectId}.json`
    )
  ))
    throw new Error("Local Project deletion is unfinished; retry deleting it");
  const owner = getProjectWindowRendererId(projectId);
  if (rendererId !== void 0 && owner !== null && owner !== rendererId)
    throw Object.assign(
      new Error("This Project is already open in another ChatCut window."),
      { code: "project-already-open", rendererId: owner }
    );
}
async function registerOpenProjectAsync(projectId, projectPath, name, rendererId, assertCurrent) {
  assertCurrent?.();
  assertProjectCanOpen(projectId, rendererId);
  claimProjectWindow(projectId, rendererId);
  const resolvedPath = path__default.resolve(projectPath);
  await rememberProjectPathAsync(
    projectId,
    resolvedPath,
    { ...name ? { name } : {}, lastOpenedAt: Date.now() },
    { rendererId, assertCurrent }
  );
  assertCurrent?.();
  assertProjectCanOpen(projectId, rendererId);
  if (getProjectWindowRendererId(projectId) !== rendererId)
    throw new Error("Project window no longer owns this registration");
  clearOpenProject(rendererId);
  projectWindows.set(projectId, { rendererId, projectPath: resolvedPath });
}
async function rememberProjectPathAsync(projectId, projectPath, metadata = {}, owner) {
  const assertOwner = () => {
    owner?.signal?.throwIfAborted();
    owner?.assertCurrent?.();
    if (owner) {
      assertProjectCanOpen(projectId, owner.rendererId);
      if (getProjectWindowRendererId(projectId) !== owner.rendererId)
        throw new Error("Project window no longer owns this location");
    }
  };
  await mutateProjectLocationRegistry(
    app.getPath("userData"),
    (registry) => {
      assertOwner();
      rememberProjectInRegistry(registry, projectId, projectPath, metadata);
    },
    (error, registry) => {
      assertOwner();
      deferRegisteredProjectMetadata(error, registry, projectId, projectPath);
    }
  );
}
function rememberProjectPath(projectId, projectPath, metadata = {}) {
  mutateProjectLocationRegistrySync(
    app.getPath("userData"),
    (registry) => rememberProjectInRegistry(registry, projectId, projectPath, metadata),
    (error, registry) => deferRegisteredProjectMetadata(error, registry, projectId, projectPath)
  );
}
function deferRegisteredProjectMetadata(error, registry, projectId, projectPath) {
  const remembered = registry.projects[projectId];
  if (!remembered || path__default.resolve(remembered.path) !== path__default.resolve(projectPath))
    throw error;
  console.warn(
    "[project-location] Deferred registered Project metadata refresh",
    error
  );
}
function findRememberedProjectPath(projectId) {
  const projectPath = getRememberedProjectPath(projectId);
  if (!projectPath) return null;
  return existsSync(path__default.join(projectPath, "project.json")) ? projectPath : null;
}
function rememberedProjectName(projectId) {
  return readProjectLocations()[projectId]?.name ?? null;
}
function getRememberedProjectPath(projectId) {
  return readProjectLocations()[projectId]?.path ?? null;
}
function forgetProjectPath(projectId) {
  mutateProjectLocationRegistrySync(
    app.getPath("userData"),
    (registry) => forgetProjectInRegistry(registry, projectId)
  );
}
function listRememberedProjectPaths(projectIds) {
  const locations = readProjectLocations();
  if (!projectIds)
    return Object.entries(locations).map(([id, entry]) => [id, entry.path]);
  return projectIds.flatMap((projectId) => {
    const projectPath = locations[projectId]?.path;
    return projectPath ? [[projectId, projectPath]] : [];
  });
}
function getRememberedProject(projectId) {
  return readProjectLocations()[projectId];
}
function updateRememberedProjectMetadata(projectId, metadata) {
  const previous = readProjectLocations()[projectId];
  if (!previous || Object.entries(metadata).every(
    ([key, value]) => previous[key] === value
  ))
    return;
  mutateProjectLocationRegistrySync(app.getPath("userData"), (registry) => {
    if (registry.projects[projectId])
      registry.projects[projectId] = {
        ...registry.projects[projectId],
        ...metadata
      };
  });
}
async function registerUnlistedManagedProjects() {
  const userData = app.getPath("userData");
  const registry = readProjectLocationRegistry();
  try {
    const found = await findUnlistedManagedProjects(userData, registry);
    if (found.length === 0 && registry.managedDiscoveryComplete && registry.removedFromRecents)
      return;
    await mutateProjectLocationRegistry(userData, (latest) => {
      const removed = new Set(latest.removedFromRecents);
      for (const [projectId, projectPath] of found)
        if (!latest.projects[projectId] && !removed.has(projectId))
          latest.projects[projectId] = { path: projectPath };
      latest.managedDiscoveryComplete = true;
    });
  } catch (error) {
    console.warn(
      "[project-location] Failed to discover managed projects",
      error
    );
  }
}
function readProjectLocations() {
  return readProjectLocationRegistry().projects;
}
function readProjectLocationRegistry() {
  return readProjectLocationRegistry$1(app.getPath("userData"));
}
function projectMediaDir(projectId) {
  return join(requireOpenProjectPath(projectId), "media");
}
function generatedAssetDirectory(projectId, assetType) {
  return join(requireOpenProjectPath(projectId), "assets", assetType);
}
function projectsRoot() {
  return join(app.getPath("userData"), "projects");
}
function requireOpenProjectPath(projectId) {
  const projectPath = getOpenProjectPath(projectId);
  if (!projectPath) {
    throw new Error(`Project ${projectId} is not open`);
  }
  return projectPath;
}
export {
  findRememberedProjectPath as A,
  setFocusedProjectRenderer as B,
  hasProjectWindowClaim as C,
  rememberProjectPathAsync as D,
  getProjectWindowGeneration as E,
  rememberedProjectName as F,
  getRememberedProject as G,
  generatedAssetDirectory as H,
  projectMediaDir as I,
  registerUnlistedManagedProjects as J,
  updateRememberedProjectMetadata as K,
  assertProjectNotDeleting as a,
  getOpenProjectRendererId as b,
  getOpenProjectPath as c,
  assertProjectCanOpen as d,
  rememberProjectPath as e,
  getProjectWindowRendererId as f,
  getOpenProjectId as g,
  listOpenProjects as h,
  isLocalProjectDeleted as i,
  withLocalProjectDeletion as j,
  getRememberedProjectPath as k,
  listRememberedProjectPaths as l,
  forgetProjectPath as m,
  recordLocalProjectDeleted as n,
  isLocalProjectDeleting as o,
  projectsRoot as p,
  listDeletedProjectIds as q,
  resolveProjectPath as r,
  releaseProjectWindowClaim as s,
  clearOpenProject as t,
  reopenTrashedProject as u,
  claimProjectWindow as v,
  withLocalProjectWrite as w,
  registerOpenProjectAsync as x,
  onLocalProjectDeleted as y,
  getProjectWindowProjectId as z
};
