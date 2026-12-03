import { randomUUID, createHash } from "node:crypto";
import { F as FileSourceStore, t as collectLinkedCodeBackup, b as readOwnedCodeSource, i as isFullId, J as findManagedProject, m as managedProjectPath } from "./file-ref-args-DuLev8h5.js";
import { r as readRegularSource, b as assertSavedRetainedFile, u as remapAssetProperties, t as withRemappedAudioCapabilities, q as remapMaskCapabilityItems, o as remapPixelCapabilityItems, x as remapPropertyOverrides, z as assetPropertyDefinitions, y as remapAssetReferenceAnimation, e as copyVerifiedSource, Y as WritingCompanion, Z as createProjectFileAccess, d as resolveSavedRetainedSource, a as syncPackageDirectory } from "./project-file-session-YVvaO2NT.js";
import { lstat, readdir, mkdir, writeFile, readFile, stat, rename, rmdir, rm } from "node:fs/promises";
import path__default from "node:path";
import { G as GENERATION_SUBMISSION_DIRECTORY, g as generationSubmissionAssetId, p as parseGenerationSubmission, r as remapGenerationSubmission, c as generationSubmissionPath, d as GENERATION_SUBMISSION_FILE_LIMIT } from "./generation-record-Rq-K0bc8.js";
import { f as fileContentRevision, w as writeAtomicFile } from "./is-record-De4unD35.js";
import { createRequire } from "node:module";
import { MemoryToStoredConverter } from "@chatcut/flux/converters/memory-to-stored-converter";
import { cloneModelState } from "@chatcut/flux/state";
import { validateMemoryProjectIntegrity } from "@chatcut/flux/project/model-integrity";
import { StoredToMemoryConverter } from "@chatcut/flux/converters/stored-to-memory-converter";
import { readStoredProjectFiles, isProjectRelativePath } from "@chatcut/flux/project/files";
import { migrateStoredProject } from "@chatcut/flux/project/migrations/stored-project-migrator";
import { parseMotionGraphicAnalysisEntry, createMotionGraphicAnalysisEntry } from "@chatcut/flux/motion-graphic-analysis";
const MAX_SUBMISSION_FILES = 5e4;
const MAX_SUBMISSION_BYTES = 64 * 1024 * 1024;
async function captureGenerationSubmissionFiles(projectDirectory, signal) {
  const directory = path__default.join(
    projectDirectory,
    GENERATION_SUBMISSION_DIRECTORY
  );
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new Error("Generation records must be a real project directory");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  let totalBytes = 0;
  for (const entry of entries.sort(
    (left, right) => left.name.localeCompare(right.name)
  )) {
    signal?.throwIfAborted();
    const relative = `${GENERATION_SUBMISSION_DIRECTORY}/${entry.name}`;
    const assetId = generationSubmissionAssetId(relative);
    if (!assetId) continue;
    if (!entry.isFile() || entry.isSymbolicLink())
      throw new Error(`Generation record must be a regular file: ${relative}`);
    if (files.length >= MAX_SUBMISSION_FILES)
      throw new Error("Generation records exceed the file budget");
    const bytes = await readRegularSource(
      path__default.join(projectDirectory, relative),
      GENERATION_SUBMISSION_FILE_LIMIT
    );
    totalBytes += bytes.length;
    if (totalBytes > MAX_SUBMISSION_BYTES)
      throw new Error("Generation records exceed the byte budget");
    const submission = parseGenerationSubmission(
      JSON.parse(bytes.toString("utf8"))
    );
    if (!submission) throw new Error(`Invalid generation record: ${relative}`);
    files.push({
      path: relative,
      bytes,
      sha256: fileContentRevision(bytes),
      assetId,
      submission
    });
  }
  return files;
}
async function copyGenerationSubmissionFiles(files, destination, assetIdMap, signal) {
  if (!files.length) return;
  await mkdir(path__default.join(destination, GENERATION_SUBMISSION_DIRECTORY), {
    recursive: true,
    mode: 448
  });
  for (const file of files) {
    signal?.throwIfAborted();
    const assetId = assetIdMap?.[file.assetId] ?? file.assetId;
    const value = assetIdMap ? remapGenerationSubmission(file.submission, assetIdMap) : file.submission;
    await writeAtomicFile(
      path__default.join(destination, generationSubmissionPath(assetId)),
      assetIdMap ? JSON.stringify(value) : file.bytes,
      { expectedRevision: null, ...signal ? { signal } : {} }
    );
  }
}
async function verifyGenerationSubmissionFiles(directory, files, signal) {
  for (const file of files) {
    signal?.throwIfAborted();
    const bytes = await readRegularSource(
      path__default.join(directory, file.path),
      GENERATION_SUBMISSION_FILE_LIMIT
    );
    if (fileContentRevision(bytes) !== file.sha256)
      throw new Error(
        `Generation record changed during collection: ${file.path}`
      );
  }
}
async function copyRetainedFile(projectPath, asset, sourcePath, signal) {
  assertSavedRetainedFile(asset);
  const store = new FileSourceStore(projectPath);
  const candidate = await store.stage({
    assetId: asset.id,
    sourceRevision: randomUUID(),
    sourcePath,
    filename: asset.filename,
    originalFilename: asset.originalFilename ?? asset.filename,
    mimeType: asset.mimeType,
    // Copy authorization already covers this saved source. Text access still checks its names.
    allowSensitiveName: true,
    signal
  });
  if (candidate.fullContentSha256 !== asset.fullContentSha256 || candidate.sizeBytes !== asset.sizeBytes)
    throw Object.assign(
      new Error("Retained source changed during project copy."),
      {
        code: "source-changed"
      }
    );
  const record = await store.promote(candidate, signal);
  asset.path = record.path;
  asset.sourceRevision = record.sourceRevision;
  asset.fullContentSha256 = record.fullContentSha256;
  await store.discard(candidate);
}
const PAYLOAD_FIELDS = /* @__PURE__ */ new Set([
  "code",
  "metadata",
  "editableProperties",
  "properties",
  "propertyOverrides",
  "processing",
  "capabilities",
  "animation",
  "analysis",
  "appearance",
  "mask"
]);
const isFixedBuiltinAssetId = (id) => id.startsWith("builtin:");
function duplicateMemoryProject(source, options) {
  if (source.projectId === options.projectId) {
    throw new Error("A project copy requires a new project ID");
  }
  const createId = options.createId ?? (() => crypto.randomUUID());
  const ids = /* @__PURE__ */ new Map([[source.projectId, options.projectId]]);
  const allocate = (id) => {
    if (!ids.has(id)) ids.set(id, createId());
  };
  const fixedBuiltinAssetIds = /* @__PURE__ */ new Set();
  for (const asset of Object.values(source.assets)) {
    if (isFixedBuiltinAssetId(asset.id)) {
      fixedBuiltinAssetIds.add(asset.id);
      ids.set(asset.id, asset.id);
      continue;
    }
    const supplied = options.assetIdMap?.[asset.id];
    if (supplied) ids.set(asset.id, supplied);
  }
  const collect = (value) => {
    if (Array.isArray(value)) {
      value.forEach(collect);
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (key === "id" && typeof child === "string") allocate(child);
        if (!PAYLOAD_FIELDS.has(key)) collect(child);
      }
    }
  };
  collect(source);
  const remapId = (id) => {
    const lengthPrefix = /^(\d+):/.exec(id);
    if (lengthPrefix) {
      const start = lengthPrefix[0].length;
      const end = start + Number(lengthPrefix[1]);
      const parent = id.slice(start, end);
      if (end > start && end < id.length && ids.has(parent)) {
        const mappedParent = remapId(parent);
        return `${mappedParent.length}:${mappedParent}${remapId(id.slice(end))}`;
      }
    }
    const displaySuffix = /^(.*)(:(?:cjk|display)-\d+)$/.exec(id);
    if (displaySuffix) {
      return `${remapId(displaySuffix[1])}${displaySuffix[2]}`;
    }
    return ids.get(id) ?? id;
  };
  for (const id of ids.keys()) ids.set(id, remapId(id));
  if (new Set(ids.values()).size !== ids.size || [...ids].some(
    ([sourceId, targetId]) => !targetId || ids.has(targetId) && !(sourceId === targetId && fixedBuiltinAssetIds.has(sourceId))
  )) {
    throw new Error("Project copy IDs must be new and unique");
  }
  const rewrite = (value, field = "", payload = false) => {
    if (field === "analysis") return cloneModelState(value);
    if (value instanceof Date) return new Date(value);
    if (typeof value === "string") {
      const reference = field === "id" || /Ids?$/.test(field) || field === "items";
      return reference && (!payload || field === "assetId") ? ids.get(value) ?? value : value;
    }
    if (Array.isArray(value))
      return value.map((child) => rewrite(child, field, payload));
    if (!value || typeof value !== "object") return value;
    const collection = !payload && ["assets", "folders", "items", "timelines"].includes(field);
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        collection ? ids.get(key) ?? key : key,
        rewrite(child, key, payload || PAYLOAD_FIELDS.has(key))
      ])
    );
  };
  const project = rewrite(source);
  for (const asset of Object.values(project.assets)) {
    if (asset.type === "motion-graphic" && asset.analysis) {
      asset.analysis.declarations = asset.analysis.declarations.map(
        (declaration) => ({
          ...declaration,
          ...declaration.inputTrackId ? {
            inputTrackId: ids.get(declaration.inputTrackId) ?? declaration.inputTrackId
          } : {}
        })
      );
      asset.analysis.prepared = asset.analysis.prepared?.map((placement) => ({
        ...placement,
        consumerId: remapConsumerId(placement.consumerId, ids),
        ...placement.inputTracks ? {
          inputTracks: placement.inputTracks.map((track) => ({
            ...track,
            id: ids.get(track.id) ?? track.id,
            items: track.items.map((itemId) => ids.get(itemId) ?? itemId)
          }))
        } : {},
        bindings: placement.bindings.map((binding) => ({
          ...binding,
          sourceItemId: ids.get(binding.sourceItemId) ?? binding.sourceItemId,
          sourceAssetId: ids.get(binding.sourceAssetId) ?? binding.sourceAssetId
        }))
      }));
      asset.analysis.bindings = asset.analysis.bindings?.map((binding) => ({
        ...binding,
        consumerId: remapConsumerId(binding.consumerId, ids),
        sourceItemId: ids.get(binding.sourceItemId) ?? binding.sourceItemId,
        sourceAssetId: ids.get(binding.sourceAssetId) ?? binding.sourceAssetId
      }));
    }
    if ("properties" in asset && Array.isArray(asset.properties)) {
      asset.properties = remapAssetProperties(
        asset.properties,
        ids
      );
    }
  }
  for (const timeline of Object.values(project.timelines)) {
    timeline.audioEffects = timeline.audioEffects.map(
      (effect) => withRemappedAudioCapabilities(effect, {
        trackId: (id) => id === null ? null : ids.get(id) ?? id
      })
    );
    for (const item of Object.values(timeline.items)) {
      if (item.type !== "audio" && item.mask)
        item.mask = remapMaskCapabilityItems(item.mask, {
          trackId: (id) => id === null ? null : ids.get(id) ?? id,
          itemId: (id) => ids.get(id) ?? id,
          assetId: (id) => ids.get(id) ?? id
        });
      if (item.type !== "motion-graphic" || !item.capabilities) continue;
      item.capabilities = remapPixelCapabilityItems(item.capabilities, {
        trackId: (id) => id === null ? null : ids.get(id) ?? id,
        itemId: (id) => ids.get(id) ?? id,
        assetId: (id) => ids.get(id) ?? id
      });
    }
    for (const effect of timeline.pixelEffects) {
      if (effect.mask !== void 0)
        effect.mask = remapMaskCapabilityItems(effect.mask, {
          trackId: (id) => id === null ? null : ids.get(id) ?? id,
          itemId: (id) => ids.get(id) ?? id,
          assetId: (id) => ids.get(id) ?? id
        });
      if (!effect.capabilities) continue;
      effect.capabilities = remapPixelCapabilityItems(effect.capabilities, {
        trackId: (id) => id === null ? null : ids.get(id) ?? id,
        itemId: (id) => ids.get(id) ?? id,
        assetId: (id) => ids.get(id) ?? id
      });
    }
    for (const item of [
      ...Object.values(timeline.items),
      ...timeline.pixelEffects,
      ...timeline.audioEffects,
      ...timeline.pixelTransitions,
      ...timeline.audioTransitions
    ]) {
      if (!("assetId" in item) || !("propertyOverrides" in item)) continue;
      item.propertyOverrides = remapPropertyOverrides(
        item.propertyOverrides,
        assetPropertyDefinitions(item.assetId, project.assets),
        ids
      );
      if ("animation" in item)
        item.animation = remapAssetReferenceAnimation(
          item.animation,
          assetPropertyDefinitions(item.assetId, project.assets),
          ids
        );
    }
  }
  project.name = options.name;
  project.readOnly = false;
  return {
    idMap: ids,
    assetIdMap: Object.fromEntries(
      Object.values(source.assets).map((asset) => [
        asset.id,
        ids.get(asset.id)
      ])
    ),
    project
  };
}
function remapConsumerId(id, ids) {
  return ids.get(id) ?? (id.endsWith(":mask") ? `${ids.get(id.slice(0, -5)) ?? id.slice(0, -5)}:mask` : id);
}
function projectBackupFileBytes(file) {
  if (file.kind === "base64")
    return Buffer.from(String(file.contents), "base64");
  return Buffer.from(
    file.kind === "text" ? String(file.contents) : JSON.stringify(file.contents),
    "utf8"
  );
}
async function copyProjectCodeSourceFiles(source, sourceRoot, destinationRoot, migratedFiles, copiedFiles) {
  const entrypoint = path__default.relative(sourceRoot, source).split(path__default.sep).join("/");
  const files = await collectLinkedCodeBackup(
    sourceRoot,
    entrypoint,
    "",
    {
      fileBytes: 16 * 1024 * 1024,
      fileCount: 2e4,
      totalBytes: 128 * 1024 * 1024
    },
    void 0,
    migratedFiles
  );
  for (const file of files) {
    const destination = path__default.join(destinationRoot, file.path);
    const bytes = projectBackupFileBytes(file);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const previous = copiedFiles.get(destination);
    if (previous !== void 0) {
      if (previous !== hash)
        throw new Error(`Code asset source changed during copy: ${file.path}`);
      continue;
    }
    await mkdir(path__default.dirname(destination), { recursive: true });
    await writeFile(destination, bytes, { flag: "wx" }).catch(
      async (error) => {
        if (error.code !== "EEXIST") throw error;
        const info = await lstat(destination);
        if (!info.isFile() || info.isSymbolicLink() || !(await readFile(destination)).equals(bytes))
          throw new Error(
            `Code asset destination conflicts during copy: ${file.path}`
          );
      }
    );
    copiedFiles.set(destination, hash);
  }
  return path__default.join(destinationRoot, entrypoint);
}
async function readProjectCopySource(projectFile, readMediaFileInfo, onMigrationError, capturedFiles) {
  const snapshot = capturedFiles ? { files: capturedFiles } : await readStoredProjectFiles(projectFile);
  const directory = path__default.dirname(projectFile);
  const sourceFiles = /* @__PURE__ */ new Map();
  for (const [file, record] of Object.entries(snapshot.files)) {
    const relative = path__default.relative(directory, file);
    sourceFiles.set(
      isProjectRelativePath(relative) ? relative.split(path__default.sep).join("/") : file,
      record.bytes ?? new TextEncoder().encode(record.text)
    );
  }
  const migration = await migrateStoredProject(
    projectFile,
    sourceFiles,
    onMigrationError
  );
  const records = { ...snapshot.files };
  const files = /* @__PURE__ */ new Map();
  for (const change of migration.filesToPublish) {
    files.set(change.path, change.contents);
    if (change.contents === null) {
      delete records[change.path];
      continue;
    }
    const bytes = Buffer.from(change.contents);
    const text = bytes.toString("utf8");
    records[change.path] = {
      text,
      version: createHash("sha256").update(bytes).digest("hex"),
      ...Buffer.from(text, "utf8").equals(bytes) ? {} : { bytes: change.contents }
    };
  }
  const loaded = await new StoredToMemoryConverter(onMigrationError).convert(
    projectFile,
    readMediaFileInfo,
    records
  );
  if (!loaded.ok)
    throw new Error(loaded.message, {
      cause: "error" in loaded ? loaded.error : loaded
    });
  return { files, model: loaded.model };
}
async function copyProjectSourceFile(source, destination, migratedFiles) {
  const bytes = migratedFiles?.get(source);
  if (bytes === null) return false;
  if (bytes === void 0) {
    const info = await stat(source).catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!info?.isFile()) return false;
  }
  await mkdir(path__default.dirname(destination), { recursive: true });
  if (bytes !== void 0) await writeFile(destination, bytes);
  else await copyVerifiedSource(source, destination);
  return true;
}
async function readAnalysisResourceFile(projectDirectory, file) {
  if (path__default.isAbsolute(file.path) || file.path.includes("\\") || file.path.includes(":") || file.path.includes("\0") || file.path.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error(
      `Analysis resource requires a project-relative path: ${file.path}`
    );
  }
  if (!/^[a-f0-9]{64}$/.test(file.sha256))
    throw new Error(`Analysis resource has an invalid checksum: ${file.path}`);
  const { text } = await readOwnedCodeSource(
    projectDirectory,
    file.path,
    4 * 1024 * 1024
  );
  if (file.bytes !== void 0 && Buffer.byteLength(text) !== file.bytes || createHash("sha256").update(text).digest("hex") !== file.sha256) {
    throw new Error(`Analysis resource integrity check failed: ${file.path}`);
  }
  return text;
}
async function copyAnalysisResourceFiles(sourceDirectory, destinationDirectory, files) {
  const copied = /* @__PURE__ */ new Map();
  for (const file of files) {
    const previous = copied.get(file.path);
    if (previous) {
      if (previous !== file.sha256)
        throw new Error(
          `Conflicting analysis resource checksums: ${file.path}`
        );
      continue;
    }
    const text = await readAnalysisResourceFile(sourceDirectory, file);
    const destination = path__default.join(destinationDirectory, file.path);
    await mkdir(path__default.dirname(destination), { recursive: true });
    await writeFile(destination, text);
    copied.set(file.path, file.sha256);
  }
}
function createProjectDuplicator(deps) {
  return async (request, signal) => {
    if (!isFullId(request.sourceProjectId) || request.name !== void 0 && typeof request.name !== "string") {
      throw new Error("Invalid project copy request");
    }
    signal?.throwIfAborted();
    const sourcePath = deps.findRememberedProjectPath(request.sourceProjectId) ?? await findManagedProject(deps.projectsRoot(), request.sourceProjectId);
    let source = null;
    let migratedFiles;
    if (sourcePath) {
      if (deps.waitForMediaDownloads) {
        await deps.waitForMediaDownloads(request.sourceProjectId, signal);
        signal?.throwIfAborted();
        const currentSourcePath = deps.findRememberedProjectPath(request.sourceProjectId) ?? await findManagedProject(
          deps.projectsRoot(),
          request.sourceProjectId
        );
        if (currentSourcePath !== sourcePath)
          throw new Error("Local project location changed before copy");
      }
      if (deps.isProjectOpen(request.sourceProjectId)) {
        source = structuredClone(
          await deps.readOpenProject(request.sourceProjectId, signal)
        );
      } else {
        const loaded = await readProjectCopySource(
          path__default.join(sourcePath, "project.json"),
          deps.readMediaFileInfo,
          (resourcePath, error) => deps.onResourceFailure?.(
            request.sourceProjectId,
            resourcePath,
            error
          )
        );
        source = loaded.model;
        migratedFiles = loaded.files;
      }
      if (source.projectId !== request.sourceProjectId)
        throw new Error("Local project identity changed before copy");
    }
    signal?.throwIfAborted();
    if (!source || !sourcePath) {
      const catalog = await deps.cloneCatalog(
        request.sourceProjectId,
        signal,
        request.name?.trim()
      );
      await deps.cloneCloudMedia({
        sourceProjectId: request.sourceProjectId,
        targetProjectId: catalog.newProjectId,
        assetIdMap: catalog.assetIdMap
      });
      return catalog;
    }
    const newProjectId = deps.createProjectId?.() ?? randomUUID();
    if (sourcePath) {
      const writing = await WritingCompanion.open(
        sourcePath,
        request.sourceProjectId,
        createProjectFileAccess(createRequire(import.meta.url))
      );
      if (writing.hasWriting)
        throw new Error(
          "Copying Projects with writing documents is not supported yet. Export or copy the Texts in Screenwriter; the source Project is unchanged."
        );
    }
    const name = request.name?.trim() || `[Copy] ${source.name}`;
    const generationFiles = await captureGenerationSubmissionFiles(
      sourcePath,
      signal
    );
    const finalRoot = path__default.dirname(
      managedProjectPath(deps.projectsRoot(), newProjectId)
    );
    const stagingRoot = path__default.join(
      deps.projectsRoot(),
      `.project-copy-${randomUUID()}`
    );
    try {
      const { project, assetIdMap, idMap } = duplicateMemoryProject(source, {
        projectId: newProjectId,
        name
      });
      const integrityError = validateMemoryProjectIntegrity(
        project,
        void 0,
        {
          allowAllTimelinesHidden: true
        }
      );
      if (integrityError) {
        throw new Error(`Project copy cannot be persisted: ${integrityError}`);
      }
      await mkdir(stagingRoot, { recursive: true });
      const sourceRoot = sourcePath === managedProjectPath(deps.projectsRoot(), request.sourceProjectId) ? path__default.dirname(sourcePath) : sourcePath;
      const sourceBundle = sourcePath;
      const stagingBundle = path__default.join(stagingRoot, "project.chatcutproject");
      await mkdir(stagingBundle, { recursive: true, mode: 448 });
      const originalIdByCopiedId = new Map(
        Object.entries(assetIdMap).map(([original, copied]) => [
          copied,
          original
        ])
      );
      const copiedCodeFiles = /* @__PURE__ */ new Map();
      for (const asset of Object.values(project.assets)) {
        if (asset.type === "file") {
          assertSavedRetainedFile(asset);
          const originalAsset = source.assets[originalIdByCopiedId.get(asset.id) ?? ""];
          if (!originalAsset || originalAsset.type !== "file")
            throw new Error(
              "Retained source identity was lost during project copy"
            );
          const original = await resolveSavedRetainedSource(
            sourceBundle,
            originalAsset
          );
          await copyRetainedFile(stagingBundle, asset, original, signal);
          continue;
        }
        if (asset.type === "motion-graphic" && asset.analysis) {
          await copyAnalysisResourceFiles(sourceBundle, stagingBundle, [
            asset.analysis.originalCode,
            ...asset.analysis.override ? [asset.analysis.override] : [],
            ...asset.analysis.resources
          ]);
        }
        signal?.throwIfAborted();
        if (!("path" in asset) || !asset.path || !path__default.isAbsolute(asset.path))
          continue;
        const relative = path__default.relative(sourceRoot, asset.path);
        if (relative.startsWith(`..${path__default.sep}`) || relative === ".." || path__default.isAbsolute(relative))
          continue;
        const bundleRelative = path__default.relative(sourceBundle, asset.path);
        const isBundleAsset = bundleRelative !== "" && bundleRelative !== ".." && !bundleRelative.startsWith(`..${path__default.sep}`) && !path__default.isAbsolute(bundleRelative);
        if ([
          "audio-effect",
          "audio-transition",
          "motion-graphic",
          "pixel-effect",
          "pixel-transition"
        ].includes(asset.type) && !(asset.type === "motion-graphic" && (asset.analysis || asset.status?.startsWith("failed")))) {
          const copiedPath = await copyProjectCodeSourceFiles(
            asset.path,
            sourceRoot,
            sourceRoot === sourceBundle ? stagingBundle : stagingRoot,
            migratedFiles,
            copiedCodeFiles
          );
          asset.path = isBundleAsset ? copiedPath : path__default.join(finalRoot, path__default.relative(stagingRoot, copiedPath));
          continue;
        }
        const assetRelativePath = isBundleAsset ? path__default.join(
          "project.chatcutproject",
          "assets",
          asset.type,
          asset.id,
          path__default.basename(asset.path)
        ) : path__default.join("media", asset.id, path__default.basename(asset.path));
        const destination = path__default.join(stagingRoot, assetRelativePath);
        if (!await copyProjectSourceFile(asset.path, destination, migratedFiles)) {
          if (asset.type === "motion-graphic" && asset.status?.startsWith("failed")) {
            asset.path = path__default.join(
              stagingBundle,
              "assets",
              "motion-graphic",
              asset.id,
              "index.jsx"
            );
            continue;
          }
          throw new Error(`Project asset source is not a file: ${asset.path}`);
        }
        asset.path = path__default.join(
          isBundleAsset ? stagingRoot : finalRoot,
          assetRelativePath
        );
      }
      const copiedSourcePath = (assetId) => {
        const asset = project.assets[assetId];
        if (!asset || !("path" in asset) || !asset.path)
          throw new Error(
            `Analysis source asset is missing during copy: ${assetId}`
          );
        const relative = path__default.relative(stagingRoot, asset.path);
        return relative && relative !== ".." && !relative.startsWith(`..${path__default.sep}`) && !path__default.isAbsolute(relative) ? path__default.join(finalRoot, relative) : asset.path;
      };
      for (const asset of Object.values(project.assets)) {
        if (asset.type !== "motion-graphic" || !asset.analysis) continue;
        if (asset.analysis.override && asset.analysis.status !== "error") {
          const entry = await readAnalysisResourceFile(
            sourceBundle,
            asset.analysis.override
          );
          const parsed = parseMotionGraphicAnalysisEntry(entry);
          if (!parsed)
            throw new Error(
              `Analysis override cannot be rebound during copy: ${asset.id}`
            );
          const originalCode = await readAnalysisResourceFile(
            sourceBundle,
            asset.analysis.originalCode
          );
          if (parsed.originalCode !== originalCode)
            throw new Error(
              `Analysis override does not match its original source: ${asset.id}`
            );
          parsed.bundle.placements = parsed.bundle.placements.map(
            (placement) => ({
              ...placement,
              consumerId: idMap.get(placement.consumerId) ?? placement.consumerId,
              ...placement.inputTracks ? {
                inputTracks: placement.inputTracks.map((track) => ({
                  ...track,
                  id: idMap.get(track.id) ?? track.id,
                  items: track.items.map(
                    (itemId) => idMap.get(itemId) ?? itemId
                  )
                }))
              } : {},
              bindings: placement.bindings.map((binding) => ({
                ...binding,
                ...binding.sourcePath ? {
                  sourcePath: path__default.relative(
                    path__default.dirname(
                      path__default.join(
                        finalRoot,
                        "project.chatcutproject",
                        asset.analysis.override.path
                      )
                    ),
                    copiedSourcePath(
                      idMap.get(binding.sourceAssetId) ?? binding.sourceAssetId
                    )
                  ).split(path__default.sep).join("/")
                } : {},
                sourceItemId: idMap.get(binding.sourceItemId) ?? binding.sourceItemId,
                sourceAssetId: idMap.get(binding.sourceAssetId) ?? binding.sourceAssetId
              }))
            })
          );
          const code = createMotionGraphicAnalysisEntry(
            originalCode,
            parsed.bundle
          );
          asset.analysis.override.sha256 = createHash("sha256").update(code).digest("hex");
          asset.analysis.prepared = parsed.bundle.placements;
          asset.path = path__default.join(stagingBundle, asset.analysis.override.path);
          if ("code" in asset)
            asset.code = code;
          await writeFile(asset.path, code);
        }
      }
      const projectPath = path__default.join(stagingRoot, "project.chatcutproject");
      await mkdir(projectPath, { recursive: true });
      const written = await new MemoryToStoredConverter().convert(
        path__default.join(projectPath, "project.json"),
        project
      );
      if (!written.ok)
        throw new Error(written.message ?? "Project copy could not be saved");
      await copyGenerationSubmissionFiles(
        generationFiles,
        projectPath,
        assetIdMap,
        signal
      );
      await verifyGenerationSubmissionFiles(
        sourcePath,
        generationFiles,
        signal
      );
      signal?.throwIfAborted();
      await syncPackageDirectory(stagingRoot, signal);
      if (process.platform === "win32") {
        const reservation = `${finalRoot}.copy-reservation`;
        await mkdir(reservation, { mode: 448 });
        try {
          const existing = await lstat(finalRoot).catch(
            (error) => {
              if (error.code === "ENOENT") return null;
              throw error;
            }
          );
          if (existing)
            throw new Error("Project copy destination already exists");
          await rename(stagingRoot, finalRoot);
        } finally {
          await rmdir(reservation).catch(() => {
          });
        }
      } else {
        await mkdir(finalRoot, { mode: 448 });
        try {
          await rename(stagingRoot, finalRoot);
        } catch (error) {
          await rmdir(finalRoot).catch(() => {
          });
          throw error;
        }
      }
      try {
        await deps.rememberProjectPath(
          project.projectId,
          path__default.join(finalRoot, "project.chatcutproject"),
          { name: project.name }
        );
      } catch (error) {
        console.warn(
          "Project copy saved; its local catalog registration will recover on open",
          error
        );
      }
      return {
        assetIdMap,
        name: project.name,
        newProjectId: project.projectId,
        success: true,
        itemCount: Object.values(project.timelines).reduce(
          (sum, t) => sum + Object.keys(t.items).length,
          0
        ),
        trackCount: Object.values(project.timelines).reduce(
          (sum, t) => sum + t.videoTracks.length + t.audioTracks.length,
          0
        )
      };
    } catch (error) {
      await rm(stagingRoot, { recursive: true, force: true }).catch(() => {
      });
      throw error;
    }
  };
}
const duplicateProject = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  createProjectDuplicator
}, Symbol.toStringTag, { value: "Module" }));
export {
  copyGenerationSubmissionFiles as a,
  copyRetainedFile as b,
  captureGenerationSubmissionFiles as c,
  duplicateMemoryProject as d,
  createProjectDuplicator as e,
  duplicateProject as f,
  projectBackupFileBytes as p,
  readProjectCopySource as r,
  verifyGenerationSubmissionFiles as v
};
