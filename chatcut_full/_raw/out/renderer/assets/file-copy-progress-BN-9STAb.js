import { gW as resolveChatcutRuntimeSource, g5 as readMemoryAssetContentSha256, E as getDesktopBridge, fw as getLocalProjectStore, fG as isProjectTextDocument, gQ as matchesIdReference, h2 as toPrefixId, gz as fileSourceIdentity, e5 as ProjectSupersededError, e8 as captureOperationalError, e7 as getCurrentLocalProjectSession, hw as convertSecondsToMicroseconds, eN as convertNumberToSeconds, ft as convertMicrosecondsToSeconds, g6 as isEqual, g9 as sameAssetSource, g7 as AssetSourceSupersededError, r as reactExports } from "./index-B3mT3MQl.js";
import { i as isOnDemandTranscriptionEnabled } from "./on-demand-transcription-flag-BDhJ4dZ2.js";
import { dl as isInternalMediaPoolAsset, cK as assetFromIngest, ab as probeVideo, fk as readMediaFile, m5 as probeAudio, hM as getAssetSourceRevision, ma as getLocalProjectAsset, md as updateLocalProjectAsset } from "./app-layout-DcAoVnas.js";
async function startDesktopTranscription(input) {
  if (input.automatic && isOnDemandTranscriptionEnabled()) return "not_requested";
  const {
    asset,
    projectId
  } = input;
  const runtimeSource = input.runtimeSource ?? resolveChatcutRuntimeSource();
  if (asset.type === "video" && !asset.hasAudio) return "no_audio";
  let contentSha256 = readMemoryAssetContentSha256(asset);
  const source = await getDesktopBridge().assets.resolveLocalSource(asset.id);
  if (!source.ok && source.reason === "superseded") return "superseded";
  if (!source.ok || source.locator.projectId !== projectId) {
    return "source_unavailable";
  }
  const store = getLocalProjectStore();
  if (!contentSha256) {
    contentSha256 = await getDesktopBridge().assets.getLocalContentSha256(asset.id);
    if (!contentSha256) throw new Error("Could not hash local transcription source.");
    const hash = contentSha256;
    const result = store.updateProject((project2) => {
      const current = project2.assets[asset.id];
      if (project2.projectId !== projectId || !current || !("path" in current) || current.path !== asset.path) {
        throw new Error("Local Project or source changed before transcription started");
      }
      return {
        ...project2,
        assets: {
          ...project2.assets,
          [asset.id]: {
            ...current,
            contentSha256: hash
          }
        }
      };
    });
    if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  }
  const project = store.getState();
  if (!project || project.projectId !== projectId) {
    throw new Error("Local Project changed before transcription started");
  }
  if (input.automatic && isOnDemandTranscriptionEnabled()) return "not_requested";
  await getDesktopBridge().transcription.start({
    runtimeSource,
    assetType: asset.type,
    assetId: asset.id,
    contentSha256,
    ...input.replace ? {
      replace: true
    } : {},
    ...input.forceRetry ? {
      forceRetry: true
    } : {},
    projectId,
    trigger: input.automatic ? "automatic" : "manual"
  });
  return "started_or_settled";
}
function assertMemoryMediaFolderDestination(project, parentId) {
  folderAncestors(project, parentId);
}
function folderAncestors(project, id) {
  const ancestors = [];
  const seen = /* @__PURE__ */ new Set();
  while (id !== null) {
    if (seen.has(id)) throw new Error("Media folder hierarchy contains a cycle.");
    seen.add(id);
    const folder = project.folders[id];
    if (!folder) throw new Error(`Media folder not found: ${id}.`);
    ancestors.push(folder);
    id = folder.folderId;
  }
  return ancestors;
}
function folderName(name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Media folder name must be non-empty.");
  return trimmed;
}
function finiteSortOrder(sortOrder) {
  if (sortOrder !== void 0 && !Number.isFinite(sortOrder)) throw new Error("sortOrder must be a finite number.");
}
function memoryMediaTexts(project) {
  return Object.values(project.documents ?? {}).filter(isProjectTextDocument);
}
function memoryMediaTextFolderId(project, text) {
  return text.folderId !== null && Object.hasOwn(project.folders, text.folderId) ? text.folderId : null;
}
function nextSortOrder(project, parentId) {
  let maximum = 0;
  for (const entry of [...Object.values(project.folders), ...Object.values(project.assets)]) {
    if (entry.folderId === parentId) maximum = Math.max(maximum, entry.sortOrder ?? 0);
  }
  for (const text of memoryMediaTexts(project)) if (memoryMediaTextFolderId(project, text) === parentId) maximum = Math.max(maximum, text.sortOrder);
  return maximum + 1;
}
function assertSiblingNames(project, folderIds) {
  for (const id of folderIds) {
    const folder = project.folders[id];
    if (Object.values(project.folders).some((sibling) => sibling.id !== id && sibling.folderId === folder.folderId && sibling.name.trim().toLocaleLowerCase() === folder.name.trim().toLocaleLowerCase())) throw new Error(`Media folder "${folder.name}" already exists in the destination.`);
  }
}
function createMemoryMediaFolder(project, input) {
  const name = folderName(input.name);
  if (!input.id.trim() || project.folders[input.id] || project.assets[input.id]) throw new Error(`Media entry ID is empty or already exists: ${input.id}.`);
  assertMemoryMediaFolderDestination(project, input.parentId);
  finiteSortOrder(input.sortOrder);
  const next = {
    ...project,
    folders: {
      ...project.folders,
      [input.id]: {
        folderId: input.parentId,
        id: input.id,
        name,
        sortOrder: input.sortOrder ?? nextSortOrder(project, input.parentId)
      }
    }
  };
  assertSiblingNames(next, [input.id]);
  return next;
}
function renameMemoryMediaFolder(project, id, name) {
  const folder = project.folders[id];
  if (!folder) throw new Error(`Media folder not found: ${id}.`);
  const normalized = folderName(name);
  if (folder.name === normalized) return project;
  assertMemoryMediaFolderDestination(project, folder.folderId);
  const next = {
    ...project,
    folders: {
      ...project.folders,
      [id]: {
        ...folder,
        name: normalized
      }
    }
  };
  assertSiblingNames(next, [id]);
  return next;
}
function selectedFolders(project, folderIds) {
  const selected = new Set(folderIds);
  for (const id of selected) folderAncestors(project, id);
  return selected;
}
function textOf(project, id) {
  const text = project.documents?.[id];
  if (!isProjectTextDocument(text)) throw new Error(`Writing Text not found: ${id}.`);
  return text;
}
function moveMemoryMediaEntries(project, input) {
  assertMemoryMediaFolderDestination(project, input.parentId);
  finiteSortOrder(input.sortOrder);
  const selected = selectedFolders(project, input.folderIds ?? []);
  const assetIds = [...new Set(input.assetIds ?? [])];
  const textIds = [...new Set(input.textIds ?? [])];
  for (const id of assetIds) {
    const asset = project.assets[id];
    if (!asset) throw new Error(`Media asset not found: ${id}.`);
    if (isInternalMediaPoolAsset(asset)) throw new Error("Library presets and Timeline captions are not project media-pool entries.");
    assertMemoryMediaFolderDestination(project, asset.folderId);
  }
  if (folderAncestors(project, input.parentId).some((folder) => selected.has(folder.id))) throw new Error("Cannot move a media folder into itself or one of its descendants.");
  const folderIds = [...selected].filter((id) => !folderAncestors(project, project.folders[id].folderId).some((folder) => selected.has(folder.id)));
  const looseAssetIds = assetIds.filter((id) => !folderAncestors(project, project.assets[id].folderId).some((folder) => selected.has(folder.id)));
  const looseTextIds = textIds.filter((id) => !folderAncestors(project, memoryMediaTextFolderId(project, textOf(project, id))).some((folder) => selected.has(folder.id)));
  let folders = project.folders;
  let assets = project.assets;
  let documents = project.documents;
  let index = 0;
  for (const id of folderIds) {
    const current = project.folders[id];
    const sortOrder = input.sortOrder === void 0 ? current.sortOrder : input.sortOrder + index++;
    if (current.folderId === input.parentId && current.sortOrder === sortOrder) continue;
    if (folders === project.folders) folders = {
      ...folders
    };
    folders[id] = {
      ...current,
      folderId: input.parentId,
      sortOrder
    };
  }
  for (const id of looseAssetIds) {
    const current = project.assets[id];
    const sortOrder = input.sortOrder === void 0 ? current.sortOrder : input.sortOrder + index++;
    if (current.folderId === input.parentId && current.sortOrder === sortOrder) continue;
    if (assets === project.assets) assets = {
      ...assets
    };
    assets[id] = {
      ...current,
      folderId: input.parentId,
      ...sortOrder === void 0 ? {} : {
        sortOrder
      }
    };
  }
  for (const id of looseTextIds) {
    const current = textOf(project, id);
    const sortOrder = input.sortOrder === void 0 ? current.sortOrder : input.sortOrder + index++;
    if (current.folderId === input.parentId && current.sortOrder === sortOrder) continue;
    if (documents === project.documents) documents = {
      ...documents
    };
    documents[id] = {
      ...current,
      folderId: input.parentId,
      sortOrder
    };
  }
  if (folders === project.folders && assets === project.assets && documents === project.documents) return project;
  const next = {
    ...project,
    folders,
    assets,
    ...documents === project.documents ? {} : {
      documents
    }
  };
  assertSiblingNames(next, folderIds.filter((id) => project.folders[id].folderId !== input.parentId));
  return next;
}
function dissolveMemoryMediaFolders(project, folderIds) {
  const selected = selectedFolders(project, folderIds);
  if (selected.size === 0) return project;
  const parentAfter = (parentId) => {
    assertMemoryMediaFolderDestination(project, parentId);
    while (parentId !== null && selected.has(parentId)) parentId = project.folders[parentId].folderId;
    return parentId;
  };
  const folders = {
    ...project.folders
  };
  const assets = {
    ...project.assets
  };
  const movedFolderIds = /* @__PURE__ */ new Set();
  for (const folder of Object.values(project.folders)) {
    if (selected.has(folder.id)) {
      delete folders[folder.id];
    } else if (folder.folderId !== null && selected.has(folder.folderId)) {
      const parentId = parentAfter(folder.folderId);
      folders[folder.id] = {
        ...folder,
        folderId: parentId
      };
      movedFolderIds.add(folder.id);
    }
  }
  for (const asset of Object.values(project.assets)) {
    if (asset.folderId !== null && selected.has(asset.folderId)) assets[asset.id] = {
      ...asset,
      folderId: parentAfter(asset.folderId)
    };
  }
  let documents = project.documents;
  for (const text of memoryMediaTexts(project)) {
    const folderId = memoryMediaTextFolderId(project, text);
    if (folderId === null || !selected.has(folderId)) continue;
    if (documents === project.documents) documents = {
      ...documents
    };
    documents[text.id] = {
      ...text,
      folderId: parentAfter(folderId)
    };
  }
  const next = {
    ...project,
    folders,
    assets,
    ...documents === project.documents ? {} : {
      documents
    }
  };
  assertSiblingNames(next, movedFolderIds);
  return next;
}
function deleteEmptyMemoryMediaFolders(project, folderIds) {
  const selected = selectedFolders(project, folderIds);
  if (selected.size === 0) return project;
  if (Object.values(project.assets).some((asset) => asset.folderId !== null && selected.has(asset.folderId)) || memoryMediaTexts(project).some((text) => {
    const folderId = memoryMediaTextFolderId(project, text);
    return folderId !== null && selected.has(folderId);
  }) || Object.values(project.folders).some((folder) => folder.folderId !== null && selected.has(folder.folderId) && !selected.has(folder.id))) throw new Error("Cannot delete a non-empty media folder. Move its contents or use dissolve_folder to keep them.");
  return {
    ...project,
    folders: Object.fromEntries(Object.entries(project.folders).filter(([id]) => !selected.has(id)))
  };
}
const MEMORY_MEDIA_ROOT_NAME = "Assets";
function getMemoryMediaFolderPath(project, folderId) {
  const names = folderAncestors(project, folderId).reverse().map((folder) => folder.name);
  return [MEMORY_MEDIA_ROOT_NAME, ...names].join("/");
}
function resolveMemoryMediaFolder(project, reference, folderPaths) {
  if (reference === null || reference === void 0) return null;
  const raw = reference.trim();
  if (!raw) throw new Error(`Media folder reference must be non-empty. Use ${MEMORY_MEDIA_ROOT_NAME} for the root.`);
  if (project.folders[raw]) {
    assertMemoryMediaFolderDestination(project, raw);
    return raw;
  }
  if (/^[0-9a-f-]{8,}$/i.test(raw)) {
    const matches22 = Object.values(project.folders).filter((folder) => matchesIdReference(folder.id, raw));
    if (matches22.length > 1) throw new Error(`Ambiguous media folder ID prefix: ${raw}. Use the full ID.`);
    if (matches22.length === 1) {
      assertMemoryMediaFolderDestination(project, matches22[0].id);
      return matches22[0].id;
    }
  }
  const root = /^(?:assets|master)(?:\/|$)/i.exec(raw)?.[0] ?? "";
  if (root.length === raw.length) return null;
  const path = `${MEMORY_MEDIA_ROOT_NAME}/${raw.slice(root.length)}`.toLocaleLowerCase();
  const matches2 = Object.values(project.folders).filter((folder) => (folderPaths?.get(folder.id) ?? getMemoryMediaFolderPath(project, folder.id)).toLocaleLowerCase() === path);
  if (matches2.length === 0) throw new Error(`Media folder not found: ${raw}. Use a path or full ID from manage_media_pool action=list.`);
  if (matches2.length > 1) throw new Error(`Ambiguous media folder path: ${raw}. Use the full ID.`);
  return matches2[0].id;
}
const FOLDER_ID_REFERENCE = /^[0-9a-f-]{8,}$/i;
function ensureMemoryMediaFolder(project, reference) {
  const raw = reference.trim();
  if (!raw) throw new Error(`Media folder reference must be non-empty. Use ${MEMORY_MEDIA_ROOT_NAME} for the root.`);
  if (project.folders[raw]) {
    assertMemoryMediaFolderDestination(project, raw);
    return {
      created: false,
      folderId: raw,
      project
    };
  }
  if (FOLDER_ID_REFERENCE.test(raw)) {
    const matches2 = Object.values(project.folders).filter((folder) => matchesIdReference(folder.id, raw));
    if (matches2.length > 1) throw new Error(`Ambiguous media folder ID prefix: ${raw}. Use the full ID.`);
    if (matches2.length === 0) throw new Error(`No media folder has ID ${raw}. To create a bin with this name, pass the path ${MEMORY_MEDIA_ROOT_NAME}/${raw}.`);
    assertMemoryMediaFolderDestination(project, matches2[0].id);
    return {
      created: false,
      folderId: matches2[0].id,
      project
    };
  }
  const names = raw.split("/").map((name) => name.trim()).filter(Boolean);
  if (/^(?:assets|master)$/i.test(names[0] ?? "")) names.shift();
  let next = project;
  let parentId = null;
  for (const name of names) {
    const key = name.toLocaleLowerCase();
    const matches2 = Object.values(next.folders).filter((folder) => folder.folderId === parentId && folder.name.trim().toLocaleLowerCase() === key);
    if (matches2.length > 1) throw new Error(`Ambiguous media folder path: ${raw}. Use the full ID.`);
    if (matches2[0]) {
      parentId = matches2[0].id;
      continue;
    }
    const id = crypto.randomUUID();
    next = createMemoryMediaFolder(next, {
      id,
      name,
      parentId
    });
    parentId = id;
  }
  return {
    created: next !== project,
    folderId: parentId,
    project: next
  };
}
function resolveMemoryMediaAsset(project, reference) {
  const exact = project.assets[reference];
  if (exact) {
    if (isInternalMediaPoolAsset(exact)) throw new Error("Library presets and Timeline captions are not project media-pool entries.");
    return exact.id;
  }
  const matches2 = Object.values(project.assets).filter((asset) => !isInternalMediaPoolAsset(asset) && matchesIdReference(asset.id, reference));
  if (matches2.length === 0) throw new Error(`Media asset not found: ${reference}.`);
  if (matches2.length > 1) throw new Error(`Ambiguous media asset ID prefix: ${reference}. Use the full ID.`);
  return matches2[0].id;
}
function childrenByParent(project) {
  const children = /* @__PURE__ */ new Map();
  for (const folder of Object.values(project.folders)) {
    const siblings = children.get(folder.folderId) ?? [];
    siblings.push(folder.id);
    children.set(folder.folderId, siblings);
  }
  return children;
}
function listMemoryMediaFolders(project) {
  const children = childrenByParent(project);
  const directCounts = /* @__PURE__ */ new Map();
  for (const asset of Object.values(project.assets).filter((entry) => !isInternalMediaPoolAsset(entry))) directCounts.set(asset.folderId, (directCounts.get(asset.folderId) ?? 0) + 1);
  const textCounts = /* @__PURE__ */ new Map();
  for (const text of memoryMediaTexts(project)) {
    const folderId = memoryMediaTextFolderId(project, text);
    textCounts.set(folderId, (textCounts.get(folderId) ?? 0) + 1);
  }
  const rows = Object.values(project.folders).map((folder) => {
    const ancestors = folderAncestors(project, folder.id).reverse();
    const parentPath = [MEMORY_MEDIA_ROOT_NAME, ...ancestors.slice(0, -1).map((parent) => parent.name)].join("/");
    return {
      depth: ancestors.length,
      id: folder.id,
      idPrefix: toPrefixId(folder.id),
      name: folder.name,
      parentId: folder.folderId,
      parentPath,
      path: `${parentPath}/${folder.name}`,
      sortOrder: folder.sortOrder,
      assetCount: directCounts.get(folder.id) ?? 0,
      textCount: textCounts.get(folder.id) ?? 0,
      folderCount: children.get(folder.id)?.length ?? 0,
      recursiveAssetCount: directCounts.get(folder.id) ?? 0
    };
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const row of [...rows].sort((a, b) => b.depth - a.depth)) {
    const parent = row.parentId === null ? void 0 : byId.get(row.parentId);
    if (parent) parent.recursiveAssetCount += row.recursiveAssetCount;
  }
  return rows.map(({
    depth: _depth,
    ...row
  }) => row).sort((left, right) => left.parentPath.localeCompare(right.parentPath) || left.sortOrder - right.sortOrder || left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
}
function insertProjectAsset(current, asset, options = {}) {
  if (asset.status === "pending" && (asset.type === "motion-graphic" || asset.type === "pixel-effect" || asset.type === "pixel-transition") && !asset.path?.trim()) {
    throw new Error(`${asset.type} generation requires a source path.`);
  }
  const folderId = options.folderId;
  if (typeof folderId === "string" && current.folders[folderId]) asset.folderId = folderId;
  const existing = current.assets[asset.id];
  const replacement = options.replaceProcessor;
  if (replacement !== void 0) {
    if (!replacement || typeof replacement !== "object" || !("expectedPath" in replacement) || !existing || existing.status || asset.status || existing.type !== asset.type || !["audio-effect", "audio-transition", "motion-graphic", "pixel-effect", "pixel-transition"].includes(existing.type) || !("path" in existing) || existing.path !== replacement.expectedPath) throw new Error("The processor changed or was deleted while its revision was running. Keep the current asset and retry the revision.");
    return {
      ...current,
      assets: {
        ...current.assets,
        [asset.id]: {
          ...asset,
          folderId: existing.folderId,
          name: existing.name,
          sortOrder: existing.sortOrder
        }
      }
    };
  }
  if (options.replacePending === true) {
    if (!existing || existing.status !== "pending" || existing.type !== asset.type || asset.status) throw new Error("The pending processor asset is no longer available.");
    return {
      ...current,
      assets: {
        ...current.assets,
        [asset.id]: {
          ...asset,
          folderId: existing.folderId,
          name: existing.name,
          sortOrder: existing.sortOrder
        }
      }
    };
  }
  if (existing) {
    if (options.idempotent === true && existing.type === asset.type && (asset.status === "pending" || "path" in existing && "path" in asset && existing.path === asset.path)) return current;
    throw new Error(`Asset ${asset.id} already exists.`);
  }
  let base = current;
  if (typeof options.folder === "string") {
    const destination = ensureMemoryMediaFolder(current, options.folder);
    base = destination.project;
    asset.folderId = destination.folderId;
  }
  return {
    ...base,
    assets: {
      ...base.assets,
      [asset.id]: asset
    }
  };
}
function insertedAssetFolderReceipt(before, after, assetId) {
  const asset = after.assets[assetId];
  if (!asset) return void 0;
  const folder = getMemoryMediaFolderPath(after, asset.folderId);
  const created = Object.keys(after.folders).some((id) => !before.folders[id]);
  return created ? {
    folder,
    folderCreated: true
  } : {
    folder
  };
}
const publications = /* @__PURE__ */ new WeakMap();
function publishFileSource(projectId, input, host) {
  const pending = (publications.get(host.owner) ?? Promise.resolve()).catch(() => void 0).then(async () => {
    await host.waitForSettled();
    const matches2 = (live) => input.expectedSourceIdentity !== void 0 ? live?.type === "file" && fileSourceIdentity(live) === input.expectedSourceIdentity : input.expectedRevision === null ? !live : live?.type === "file" && live.sourceRevision === input.expectedRevision;
    const base = host.readProject()?.assets[input.body.id];
    if (!matches2(base)) throw Object.assign(new Error("The file changed or was deleted before publication."), {
      code: "file-source-conflict"
    });
    if (base?.type === "file" && input.expectedSourceIdentity === void 0 && input.recovery !== true) await host.validateCurrent(base);
    await host.validate(input.body);
    let published;
    let folderReceipt = void 0;
    await host.updateProject((current) => {
      if (current.projectId !== projectId || host.readProject()?.projectId !== projectId) throw new Error("Project changed before file publication.");
      const live = current.assets[input.body.id];
      if (!matches2(live)) throw Object.assign(new Error("The file changed or was deleted. The replacement candidate has been kept; read the current revision before retrying."), {
        code: "file-source-conflict"
      });
      const candidate = assetFromIngest(input.body, projectId);
      if (!live) {
        if (input.folderId && !current.folders[input.folderId]) throw new Error("The destination bin no longer exists.");
        const next = insertProjectAsset(current, candidate, {
          folderId: input.folderId,
          folder: input.folder
        });
        published = next.assets[candidate.id];
        folderReceipt = input.folder === void 0 ? void 0 : insertedAssetFolderReceipt(current, next, candidate.id);
        return next;
      }
      if (live.type !== "file" || candidate.type !== "file") throw new Error("Only a file source can be replaced here.");
      published = {
        ...live,
        path: candidate.path,
        fullContentSha256: candidate.fullContentSha256,
        sizeBytes: candidate.sizeBytes,
        sourceRevision: candidate.sourceRevision,
        ...candidate.mimeType ? {
          mimeType: candidate.mimeType
        } : {}
      };
      return {
        ...current,
        assets: {
          ...current.assets,
          [live.id]: published
        }
      };
    });
    const accepted = host.readProject();
    if (!accepted || !published) throw new Error("Project closed before file publication.");
    await host.waitFor(accepted);
    if (folderReceipt) input.reportFolder?.(folderReceipt);
    return published;
  });
  publications.set(host.owner, pending);
  void pending.finally(() => {
    if (publications.get(host.owner) === pending) publications.delete(host.owner);
  }).catch(() => void 0);
  return pending;
}
async function retainLocalProjectFile(input) {
  const {
    owner
  } = input;
  if (!owner || owner.projectId !== input.projectId) throw new ProjectSupersededError();
  assertFileSourceOwner(owner);
  const body = await getDesktopBridge().assets.retainFile({
    sourceKind: input.sourceKind,
    assetId: input.assetId,
    filename: input.filename,
    sourcePath: input.sourcePath,
    expectedRevision: input.expectedRevision,
    expectedSourceIdentity: input.expectedSourceIdentity,
    allowSensitiveName: input.allowSensitiveName
  });
  const matchesContent = !input.expectedFullContentSha256 || body.fullContentSha256 === input.expectedFullContentSha256;
  if (!isCurrentFileSourceOwner(owner) || !matchesContent) {
    await discardPreparedLocalProjectFile(owner, body).catch(captureOperationalError);
    assertFileSourceOwner(owner);
    throw new Error("Relinked file no longer matches its scanned identity.");
  }
  const asset = await publishInActiveProject(owner, {
    body,
    expectedRevision: input.expectedRevision ?? null,
    expectedSourceIdentity: input.expectedSourceIdentity,
    folderId: input.folderId,
    recovery: Boolean(input.expectedRevision || input.expectedSourceIdentity)
  }).catch(async (error) => {
    if (error instanceof ProjectSupersededError) await discardPreparedLocalProjectFile(owner, body).catch(captureOperationalError);
    throw error;
  });
  await discardPreparedLocalProjectFile(owner, body).catch(captureOperationalError);
  return asset;
}
async function prepareLocalProjectFileReplacement(input) {
  const {
    owner
  } = input;
  assertFileSourceOwner(owner);
  const body = await getDesktopBridge().assets.retainFile({
    // 替换文件的来源由文件选择器提供，允许解析用户明确选中的路径别名。
    sourceKind: "user-selected",
    allowSensitiveName: true,
    assetId: input.asset.id,
    expectedRevision: input.asset.sourceRevision,
    expectedSourceIdentity: fileSourceIdentity(input.asset) ?? void 0,
    filename: input.asset.filename,
    sourcePath: input.sourcePath
  });
  if (!isCurrentFileSourceOwner(owner)) {
    await discardPreparedLocalProjectFile(owner, body).catch(captureOperationalError);
    throw new ProjectSupersededError();
  }
  return body;
}
async function publishPreparedLocalProjectFile(owner, body, base) {
  const asset = await publishInActiveProject(owner, {
    body,
    expectedRevision: base.sourceRevision ?? null,
    expectedSourceIdentity: fileSourceIdentity(base) ?? void 0,
    recovery: true
  });
  await discardPreparedLocalProjectFile(owner, body).catch(captureOperationalError);
  return asset;
}
async function discardPreparedLocalProjectFile(owner, body) {
  const current = getCurrentLocalProjectSession();
  if (body.publicationId && current?.projectId === owner.projectId && current.projectPath === owner.projectPath) await getDesktopBridge().assets.completePreparedFile(body.publicationId);
}
function isCurrentFileSourceOwner(owner) {
  return getCurrentLocalProjectSession() === owner && !owner.persistence.closed;
}
function assertFileSourceOwner(owner) {
  if (!isCurrentFileSourceOwner(owner)) throw new ProjectSupersededError();
}
function publishInActiveProject(owner, publication) {
  assertFileSourceOwner(owner);
  const store = getLocalProjectStore();
  return publishFileSource(owner.projectId, publication, {
    owner,
    readProject: () => {
      assertFileSourceOwner(owner);
      return store.getState();
    },
    updateProject: (update) => {
      assertFileSourceOwner(owner);
      const result = store.updateProject(update);
      if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
    },
    validate: (prepared) => getDesktopBridge().assets.validatePreparedFile(prepared),
    validateCurrent: (currentAsset) => getDesktopBridge().assets.validateCurrentFile(currentAsset),
    waitFor: (accepted) => owner.persistence.waitFor(accepted),
    waitForSettled: () => {
      assertFileSourceOwner(owner);
      return owner.persistence.waitForSettled();
    }
  });
}
const ASSET_TYPE_BY_EXTENSION = {
  aac: "audio",
  ac3: "audio",
  aif: "audio",
  aiff: "audio",
  avi: "video",
  avif: "image",
  bmp: "image",
  cube: "lut",
  "3dl": "lut",
  ec3: "audio",
  eac3: "audio",
  flac: "audio",
  gif: "gif",
  heic: "image",
  heif: "image",
  jpeg: "image",
  jpg: "image",
  m2t: "video",
  m2ts: "video",
  m4a: "audio",
  m4v: "video",
  mkv: "video",
  mov: "video",
  mts: "video",
  mxf: "video",
  mp3: "audio",
  mp4: "video",
  oga: "audio",
  ogg: "audio",
  ogv: "video",
  opus: "audio",
  png: "image",
  srt: "captions",
  svg: "svg",
  ts: "video",
  ttml: "captions",
  vtt: "captions",
  wav: "audio",
  webm: "video",
  webp: "image"
};
const MIME_TYPE_BY_EXTENSION = {
  aac: "audio/aac",
  ac3: "audio/ac3",
  aif: "audio/aiff",
  aiff: "audio/aiff",
  avi: "video/x-msvideo",
  avif: "image/avif",
  bmp: "image/bmp",
  ec3: "audio/eac3",
  eac3: "audio/eac3",
  flac: "audio/flac",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  m2t: "video/mp2t",
  m2ts: "video/mp2t",
  m4a: "audio/mp4",
  m4v: "video/mp4",
  mkv: "video/x-matroska",
  mov: "video/quicktime",
  mts: "video/mp2t",
  mxf: "application/mxf",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  oga: "audio/ogg",
  ogg: "audio/ogg",
  ogv: "video/ogg",
  opus: "audio/ogg",
  png: "image/png",
  srt: "application/x-subrip",
  svg: "image/svg+xml",
  ts: "video/mp2t",
  ttml: "application/ttml+xml",
  vtt: "text/vtt",
  wav: "audio/wav",
  webm: "video/webm",
  webp: "image/webp"
};
const ASSET_TYPE_BY_MIME = {
  "application/x-subrip": "captions",
  "application/mxf": "video",
  "audio/aac": "audio",
  "audio/ac3": "audio",
  "audio/aiff": "audio",
  "audio/eac3": "audio",
  "audio/flac": "audio",
  "audio/mpeg": "audio",
  "audio/mp4": "audio",
  "audio/ogg": "audio",
  "audio/wav": "audio",
  "audio/webm": "audio",
  "image/avif": "image",
  "image/bmp": "image",
  "image/gif": "gif",
  "image/heic": "image",
  "image/heif": "image",
  "image/jpeg": "image",
  "image/png": "image",
  "image/svg+xml": "svg",
  "image/webp": "image",
  "text/vtt": "captions",
  "video/mp2t": "video",
  "video/mp4": "video",
  "video/ogg": "video",
  "video/quicktime": "video",
  "video/webm": "video",
  "video/x-matroska": "video",
  "video/x-msvideo": "video"
};
const DEFAULT_MIME_TYPE_BY_ASSET_TYPE = {
  audio: "audio/*",
  captions: "application/x-subrip",
  gif: "image/gif",
  image: "image/*",
  lut: "application/x-lut",
  "pixel-effect": "application/octet-stream",
  svg: "image/svg+xml",
  video: "video/*"
};
function getMediaFileExtension(filename) {
  const pathname = filename.split(/[?#]/, 1)[0] ?? filename;
  const basename = pathname.split(/[\\/]/).pop() ?? pathname;
  const dot = basename.lastIndexOf(".");
  return dot >= 0 ? basename.slice(dot + 1).toLowerCase() : "";
}
function normalizeMediaContentType(contentType) {
  return contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
}
function getAssetTypeFromFilename(filename) {
  return ASSET_TYPE_BY_EXTENSION[getMediaFileExtension(filename)] ?? null;
}
function getSupportedMediaAssetTypeFromFilename(filename) {
  const type = getAssetTypeFromFilename(filename);
  return type === "captions" || type === "pixel-effect" || type === "lut" ? null : type;
}
function getAssetTypeFromMime(contentType) {
  return ASSET_TYPE_BY_MIME[normalizeMediaContentType(contentType)] ?? null;
}
function getAssetTypeFromFile(file) {
  return getAssetTypeFromFilename(file.name) ?? getAssetTypeFromMime(file.type);
}
function getAssetMimeType(filename, type) {
  const extension = getMediaFileExtension(filename);
  if (extension === "ogg") {
    return type === "video" ? "video/ogg" : "audio/ogg";
  }
  if (extension === "webm") {
    return type === "audio" ? "audio/webm" : "video/webm";
  }
  return MIME_TYPE_BY_EXTENSION[extension] ?? DEFAULT_MIME_TYPE_BY_ASSET_TYPE[type];
}
function getImageDimensionsFromBytes(data, filename) {
  const extension = getMediaFileExtension(filename);
  if (extension !== "heic" && extension !== "heif")
    return null;
  let largest = null;
  for (let offset = 0; offset + 20 <= data.length; offset += 1) {
    if (data[offset + 4] !== 105 || data[offset + 5] !== 115 || data[offset + 6] !== 112 || data[offset + 7] !== 101) {
      continue;
    }
    const view = new DataView(data.buffer, data.byteOffset + offset, data.byteLength - offset);
    const boxSize = view.getUint32(0, false);
    if (boxSize < 20 || boxSize > data.length - offset)
      continue;
    const width = view.getUint32(12, false);
    const height = view.getUint32(16, false);
    if (!width || !height)
      continue;
    if (!largest || width * height > largest.width * largest.height) {
      largest = { height, width };
    }
  }
  return largest;
}
const IMAGE_TYPES = {
  gif: {
    extension: ".gif",
    mimeType: "image/gif",
    type: "gif"
  },
  jpeg: {
    extension: ".jpg",
    mimeType: "image/jpeg",
    type: "jpeg"
  },
  png: {
    extension: ".png",
    mimeType: "image/png",
    type: "png"
  },
  webp: {
    extension: ".webp",
    mimeType: "image/webp",
    type: "webp"
  }
};
function matches(bytes, pattern, offset = 0) {
  return pattern.every((byte, index) => bytes[offset + index] === byte);
}
function getCanonicalImageType(type) {
  if (type === "jpg") return IMAGE_TYPES.jpeg;
  return type && type in IMAGE_TYPES ? IMAGE_TYPES[type] ?? null : null;
}
function detectImageTypeFromBytes(bytes) {
  if (matches(bytes, [137, 80, 78, 71])) return IMAGE_TYPES.png;
  if (matches(bytes, [255, 216])) return IMAGE_TYPES.jpeg;
  if (matches(bytes, [71, 73, 70, 56])) return IMAGE_TYPES.gif;
  if (matches(bytes, [82, 73, 70, 70]) && matches(bytes, [87, 69, 66, 80], 8)) {
    return IMAGE_TYPES.webp;
  }
  return null;
}
function getGifMetadataFromBytes(data) {
  let totalDelayMs = 0;
  let frameCount = 0;
  for (let i = 0; i < data.length - 6; i++) {
    if (data[i] === 33 && data[i + 1] === 249 && data[i + 2] === 4) {
      const delayCentiseconds = data[i + 4] | data[i + 5] << 8;
      const effectiveDelay = delayCentiseconds === 0 ? 10 : delayCentiseconds;
      totalDelayMs += effectiveDelay * 10;
      frameCount += 1;
      i += 7;
    }
  }
  const durationInSeconds = totalDelayMs / 1e3;
  const fps = frameCount > 0 && durationInSeconds > 0 ? frameCount / durationInSeconds : null;
  return {
    durationInSeconds,
    frameCount,
    fps
  };
}
const SVG_TAG_PATTERN = /<svg\b[^>]*>/i;
const getAttribute = (tag, attribute) => {
  const match = tag.match(new RegExp(`${attribute}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match?.[1] ?? null;
};
const parseDimensionsFromSvgTag = (tag) => {
  const width = getAttribute(tag, "width");
  const height = getAttribute(tag, "height");
  if (width && height) {
    const parsedWidth = parseFloat(width);
    const parsedHeight = parseFloat(height);
    if (Number.isFinite(parsedWidth) && Number.isFinite(parsedHeight)) {
      return {
        height: parsedHeight,
        width: parsedWidth
      };
    }
  }
  const viewBox = getAttribute(tag, "viewBox");
  if (!viewBox) {
    return null;
  }
  const viewBoxValues = viewBox.trim().split(/[\s,]+/);
  const viewBoxWidth = parseFloat(viewBoxValues[2] ?? "");
  const viewBoxHeight = parseFloat(viewBoxValues[3] ?? "");
  if (!Number.isFinite(viewBoxWidth) || !Number.isFinite(viewBoxHeight)) {
    return null;
  }
  return {
    height: viewBoxHeight,
    width: viewBoxWidth
  };
};
const getSvgDimensions = (svg) => {
  const svgTag = svg.match(SVG_TAG_PATTERN)?.[0];
  if (svgTag) {
    const dimensions = parseDimensionsFromSvgTag(svgTag);
    if (dimensions) {
      return dimensions;
    }
  }
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svg, "image/svg+xml");
  const svgElement = svgDoc.documentElement;
  const width = svgElement.getAttribute("width");
  const height = svgElement.getAttribute("height");
  if (width && height) {
    return {
      height: parseFloat(height),
      width: parseFloat(width)
    };
  }
  const viewBox = svgElement.getAttribute("viewBox");
  if (!viewBox) {
    throw new Error("Failed to get SVG dimensions");
  }
  const viewBoxValues = viewBox.split(" ");
  const viewBoxWidth = viewBoxValues[2];
  const viewBoxHeight = viewBoxValues[3];
  if (!viewBoxWidth || !viewBoxHeight) {
    throw new Error("Failed to get SVG dimensions");
  }
  return {
    height: parseFloat(viewBoxHeight),
    width: parseFloat(viewBoxWidth)
  };
};
function detectCube(data) {
  const text = new TextDecoder("utf-8", {
    fatal: false
  }).decode(data);
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (/^LUT_(?:1D|3D)_SIZE\s+\d+/.test(line)) return true;
    if (line.startsWith("TITLE") || line.startsWith("DOMAIN_")) continue;
    return false;
  }
  return false;
}
function getAudioType(filename, mimeType) {
  const extension = getMediaFileExtension(filename);
  if (extension === "aac" || extension === "aiff" || extension === "flac" || extension === "m4a" || extension === "mp3" || extension === "ogg" || extension === "opus" || extension === "wav") {
    return extension;
  }
  if (mimeType === "audio/aac") return "aac";
  if (mimeType === "audio/aiff") return "aiff";
  if (mimeType === "audio/flac") return "flac";
  if (mimeType === "audio/mp4") return "m4a";
  if (mimeType === "audio/mpeg") return "mp3";
  if (mimeType === "audio/ogg" || mimeType === "audio/webm") return "ogg";
  if (mimeType === "audio/wav") return "wav";
  return "audio";
}
function getImageType(filename, mimeType) {
  const extension = getMediaFileExtension(filename);
  if (extension === "avif" || extension === "bmp" || extension === "gif" || extension === "heic" || extension === "heif" || extension === "jpeg" || extension === "jpg" || extension === "png" || extension === "svg" || extension === "webp") {
    return extension === "jpg" ? "jpeg" : extension;
  }
  if (mimeType === "image/avif") return "avif";
  if (mimeType === "image/bmp") return "bmp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/heic") return "heic";
  if (mimeType === "image/heif") return "heif";
  if (mimeType === "image/jpeg") return "jpeg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/svg+xml") return "svg";
  return "webp";
}
function getVideoType(filename, mimeType) {
  const extension = getMediaFileExtension(filename);
  if (extension === "avi") return "avi";
  if (extension === "mkv") return "mkv";
  if (extension === "mov") return "mov";
  if (extension === "webm") return "webm";
  if (extension === "ts") return "transport-stream";
  if (mimeType === "video/x-msvideo") return "avi";
  if (mimeType === "video/x-matroska") return "mkv";
  if (mimeType === "video/webm") return "webm";
  if (mimeType === "video/mp2t") return "transport-stream";
  if (mimeType === "video/quicktime") return "mov";
  return "video";
}
function getImageDimensions(data, filename, type) {
  if (type === "heic" || type === "heif") {
    return getImageDimensionsFromBytes(data, filename);
  }
  if (type === "svg") {
    try {
      return getSvgDimensions(new TextDecoder().decode(data));
    } catch {
      return null;
    }
  }
  if (type === "gif" && data.length >= 10) {
    const view = new DataView(data.buffer, data.byteOffset);
    return {
      height: view.getUint16(8, true),
      width: view.getUint16(6, true)
    };
  }
  if (type === "png" && data.length >= 24) {
    const view = new DataView(data.buffer, data.byteOffset);
    return {
      height: view.getUint32(20, false),
      width: view.getUint32(16, false)
    };
  }
  if (type === "bmp" && data.length >= 26) {
    const view = new DataView(data.buffer, data.byteOffset);
    return {
      height: Math.abs(view.getInt32(22, true)),
      width: view.getUint32(18, true)
    };
  }
  return null;
}
async function detectFileType(file, filename) {
  const name = filename ?? (file instanceof File ? file.name : "");
  const header = new Uint8Array(await file.slice(0, 32768).arrayBuffer());
  if (detectCube(header)) return {
    category: "lut",
    type: "cube"
  };
  return classify(file, name, header);
}
function detectFileTypeWithoutHeader(file, filename) {
  return classify(file, filename ?? (file instanceof File ? file.name : ""));
}
function classify(file, name, header) {
  const extension = getMediaFileExtension(name);
  if (extension === "cube" || extension === "3dl") {
    return {
      category: "lut",
      type: extension
    };
  }
  const type = getAssetTypeFromFile({
    name,
    type: file.type
  });
  const mimeType = normalizeMediaContentType(file.type || (type ? getAssetMimeType(name, type) : ""));
  const dimensions = (imageType) => header ? getImageDimensions(header, name, imageType) : null;
  switch (type) {
    case "audio":
      return {
        category: "audio",
        type: getAudioType(name, mimeType)
      };
    case "gif":
      return {
        category: "image",
        dimensions: dimensions("gif"),
        type: "gif"
      };
    case "image": {
      const imageType = getImageType(name, mimeType);
      return {
        category: "image",
        dimensions: dimensions(imageType),
        type: imageType
      };
    }
    case "svg":
      return {
        category: "image",
        dimensions: dimensions("svg"),
        type: "svg"
      };
    case "video":
      return {
        category: "video",
        type: getVideoType(name, mimeType)
      };
    default:
      return {
        category: "unknown",
        type: "unknown"
      };
  }
}
function getImportedVideoDurationInSeconds(probe) {
  return probe.videoStreamDurationInSeconds > 0 ? probe.videoStreamDurationInSeconds : probe.durationInSeconds;
}
function videoAssetDurationInSeconds(probe) {
  return convertNumberToSeconds(getImportedVideoDurationInSeconds(probe));
}
function videoProbeFields(asset, probe, options = {}) {
  const mimeType = options.mimeType ?? probe.mimeType;
  const durationInSeconds = videoAssetDurationInSeconds(probe);
  const duration = convertSecondsToMicroseconds(durationInSeconds);
  const changes = {
    duration,
    fps: probe.fps,
    hasAudio: probe.hasAudio,
    height: probe.height,
    mediaInfo: probe.mediaInfo ?? asset.mediaInfo,
    mimeType,
    ...options.sizeBytes !== void 0 ? {
      sizeBytes: options.sizeBytes
    } : {},
    width: probe.width
  };
  return changes;
}
function audioProbeFields(asset, probe, options = {}) {
  const duration = convertSecondsToMicroseconds(probe.durationInSeconds);
  const changes = {
    duration,
    mediaInfo: probe.mediaInfo ?? asset.mediaInfo,
    ...options.mimeType !== void 0 ? {
      mimeType: options.mimeType
    } : {},
    ...options.sizeBytes !== void 0 ? {
      sizeBytes: options.sizeBytes
    } : {}
  };
  return changes;
}
function gifProbeFields(asset, fields) {
  const duration = convertSecondsToMicroseconds(fields.durationInSeconds);
  const changes = {
    duration,
    height: fields.height,
    ...fields.mimeType !== void 0 ? {
      mimeType: fields.mimeType
    } : {},
    ...fields.sizeBytes !== void 0 ? {
      sizeBytes: fields.sizeBytes
    } : {},
    width: fields.width
  };
  return changes;
}
function readImportMediaProbe(assetId, localPath) {
  const api = getDesktopBridge().assets;
  return localPath ? api.probeLocalFile(localPath) : api.probeLocalMedia(assetId);
}
async function readImportMediaMetadata(assetId, localPath, probeMetadata) {
  const [primary, probe] = await Promise.all([readImportMediaProbe(assetId, localPath).catch(() => ({
    ok: false,
    error: "Import probe unavailable"
  })), probeMetadata().catch(() => null)]);
  return probe ? withImportProbeTiming(probe, primary) : null;
}
function withImportProbeTiming(probe, primary) {
  if (!primary.ok || !Number.isFinite(primary.durationInSeconds) || primary.durationInSeconds <= 0) return probe;
  if ("videoStreamDurationInSeconds" in probe) {
    if (!primary.video) return probe;
    return {
      ...probe,
      audioStartOffsetInSeconds: primary.audio?.startTimeInSeconds ?? null,
      audioStreamDurationInSeconds: primary.audio?.durationInSeconds ?? null,
      durationInSeconds: convertNumberToSeconds(primary.durationInSeconds),
      videoStreamDurationInSeconds: primary.video.durationInSeconds
    };
  }
  if (!primary.audio) return probe;
  return {
    ...probe,
    audioStartOffsetInSeconds: primary.audio.startTimeInSeconds,
    audioStreamDurationInSeconds: primary.audio.durationInSeconds,
    durationInSeconds: convertNumberToSeconds(primary.durationInSeconds)
  };
}
async function persistFileAssetFieldsFromBlob(asset, file, localPath, sourcePublication) {
  const owner = getCurrentLocalProjectSession();
  const revision = getAssetSourceRevision(asset.id, asset.projectId);
  sourcePublication?.assertCurrent();
  assertCurrentSource(asset, owner, revision);
  const probed = await readFileAssetFieldsFromBlob(asset, file, localPath);
  sourcePublication?.assertCurrent();
  assertCurrentSource(asset, owner, revision);
  if (sourcePublication) {
    await sourcePublication.verifySource();
    sourcePublication.assertCurrent();
    assertCurrentSource(asset, owner, revision);
  }
  const current = getLocalProjectAsset(asset.id, asset.type);
  if (probed === asset && !sourcePublication) return current;
  const fields = {
    ...Object.fromEntries(Object.entries(probed).filter(([key, value]) => !isEqual(value, asset[key]))),
    ...sourcePublication?.fields
  };
  updateLocalProjectAsset({
    ...fields,
    id: asset.id
  });
  return {
    ...current,
    ...fields
  };
}
function assertCurrentSource(asset, owner, revision) {
  if (!owner || getCurrentLocalProjectSession() !== owner || owner.projectId !== asset.projectId) throw new ProjectSupersededError();
  const current = getLocalProjectAsset(asset.id, asset.type);
  if (!sameAssetSource(asset, current ?? void 0) || getAssetSourceRevision(asset.id, asset.projectId) !== revision) throw new AssetSourceSupersededError();
}
async function readFileAssetFieldsFromBlob(asset, file, localPath) {
  const sizeBytes = file.size;
  switch (asset.type) {
    case "audio": {
      const probe = await readImportMediaMetadata(asset.id, localPath, () => probeAudio(file, localPath));
      return probe ? {
        ...asset,
        ...audioProbeFields(asset, probe, {
          mimeType: file.type || asset.mimeType,
          sizeBytes
        })
      } : asset;
    }
    case "gif":
      return readGifFields(asset, file, sizeBytes);
    case "image":
      return readImageFields(asset, file, sizeBytes);
    case "svg":
      return readSvgFields(asset, file, sizeBytes);
    case "video": {
      const probe = await readImportMediaMetadata(asset.id, localPath, () => probeVideo(file, localPath));
      return probe ? {
        ...asset,
        ...videoProbeFields(asset, probe, {
          sizeBytes
        })
      } : asset;
    }
    default:
      return asset;
  }
}
async function readImageFields(asset, file, sizeBytes) {
  const detected = await detectFileType(file, asset.filename).catch(() => null);
  if (!isImageKind(detected) || detected.type === "gif" || detected.type === "svg") {
    return asset;
  }
  const dimensions = detected.dimensions ?? await readMediaFile(file, new Image(), {
    readyEvent: "load",
    timeoutMs: 15e3
  }, (image) => ({
    height: image.naturalHeight,
    width: image.naturalWidth
  })).catch(() => null);
  if (!dimensions) return asset;
  return {
    ...asset,
    ...dimensions,
    mimeType: imageMimeType(file, detected, asset.mimeType),
    sizeBytes
  };
}
async function readGifFields(asset, file, sizeBytes) {
  const detected = await detectFileType(file, asset.filename).catch(() => null);
  if (!isImageKind(detected) || detected.type !== "gif" || !detected.dimensions) {
    return asset;
  }
  const metadata = await file.arrayBuffer().then((bytes) => getGifMetadataFromBytes(new Uint8Array(bytes))).catch(() => null);
  return {
    ...asset,
    ...gifProbeFields(asset, {
      durationInSeconds: metadata && Number.isFinite(metadata.durationInSeconds) && metadata.durationInSeconds >= 0 ? convertNumberToSeconds(metadata.durationInSeconds) : asset.duration > 0 ? convertMicrosecondsToSeconds(asset.duration) : convertNumberToSeconds(3),
      fps: metadata?.fps ?? null,
      height: detected.dimensions.height,
      mimeType: file.type || "image/gif",
      sizeBytes,
      width: detected.dimensions.width
    })
  };
}
async function readSvgFields(asset, file, sizeBytes) {
  const detected = await detectFileType(file, asset.filename).catch(() => null);
  if (!isImageKind(detected) || detected.type !== "svg") return asset;
  const dimensions = detected.dimensions ?? await readSvgDimensions(file).catch(() => null);
  if (!dimensions) return asset;
  return {
    ...asset,
    ...dimensions,
    mimeType: file.type || "image/svg+xml",
    sizeBytes
  };
}
function isImageKind(detected) {
  return detected?.category === "image";
}
function imageMimeType(file, detected, fallback) {
  return getCanonicalImageType(detected.type)?.mimeType || file.type || fallback;
}
async function readSvgDimensions(file) {
  return getSvgDimensions(await file.text());
}
const progress = /* @__PURE__ */ new Map();
const listeners = /* @__PURE__ */ new Set();
let unsubscribeBridge = null;
function emit() {
  for (const listener of listeners) listener();
}
function subscribe(listener) {
  unsubscribeBridge ??= getDesktopBridge().assets.onFileCopyProgress(({
    assetId,
    fraction
  }) => {
    progress.set(assetId, fraction);
    emit();
  });
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function clearFileCopyProgress(assetId) {
  if (progress.delete(assetId)) emit();
}
function useFileCopyProgress(assetId) {
  return reactExports.useSyncExternalStore(subscribe, () => progress.get(assetId));
}
export {
  retainLocalProjectFile as A,
  clearFileCopyProgress as B,
  persistFileAssetFieldsFromBlob as C,
  readFileAssetFieldsFromBlob as D,
  isCurrentFileSourceOwner as E,
  publishPreparedLocalProjectFile as F,
  discardPreparedLocalProjectFile as G,
  prepareLocalProjectFileReplacement as H,
  useFileCopyProgress as I,
  getSupportedMediaAssetTypeFromFilename as J,
  getAssetMimeType as K,
  MEMORY_MEDIA_ROOT_NAME as M,
  insertedAssetFolderReceipt as a,
  renameMemoryMediaFolder as b,
  createMemoryMediaFolder as c,
  resolveMemoryMediaAsset as d,
  deleteEmptyMemoryMediaFolders as e,
  dissolveMemoryMediaFolders as f,
  getImportedVideoDurationInSeconds as g,
  getMemoryMediaFolderPath as h,
  insertProjectAsset as i,
  memoryMediaTexts as j,
  memoryMediaTextFolderId as k,
  listMemoryMediaFolders as l,
  moveMemoryMediaEntries as m,
  getAssetTypeFromFile as n,
  detectImageTypeFromBytes as o,
  publishFileSource as p,
  getAssetTypeFromFilename as q,
  resolveMemoryMediaFolder as r,
  startDesktopTranscription as s,
  getGifMetadataFromBytes as t,
  detectFileType as u,
  getSvgDimensions as v,
  videoAssetDurationInSeconds as w,
  readImportMediaProbe as x,
  detectFileTypeWithoutHeader as y,
  getCanonicalImageType as z
};
