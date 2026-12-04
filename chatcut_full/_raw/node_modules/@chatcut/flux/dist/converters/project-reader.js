import { convertStoredMediaAsset, convertAudioEffectAsset, convertAudioTransitionAsset, convertPixelEffectAsset, convertPixelTransitionAsset, } from "./stored-assets.js";
import { convertStoredTimelineToMemory as convertTimeline, StoredTimelineGroupGraphError, } from "./timeline-conversion.js";
import { validateMaskControl } from "../mask-control.js";
import { validateMemoryProjectIntegrity } from "../project/model-integrity.js";
import { normalizeResourceReferencePath } from "../project/resource-reference.js";
import { storedTimelineSchema } from "../contracts/timeline-schema.js";
import { validateCurrentMediaResource, validateCurrentProjectManifest, } from "../project/migrations/validate-current-project.js";
import { motionGraphicAnalysisSchema } from "../contracts/motion-graphic-analysis.js";
import { storedTranslationAssetSchema } from "../contracts/translation-schema.js";
import { motionGraphicCapabilityDeclarationsSchema } from "../contracts/processing-capability-schema.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { pixelCapabilityDeclarationsSchema } from "../schemas.js";
import { BUILTIN_AUDIO_EFFECTS, BUILTIN_AUDIO_TRANSITIONS, BUILTIN_PIXEL_EFFECT_IDS, BUILTIN_PIXEL_EFFECTS, BUILTIN_PIXEL_TRANSITION_IDS, BUILTIN_PIXEL_TRANSITIONS, } from "../builtins/index.js";
import { mapCaptionTemplates } from "../captions/caption-templates.js";
import { parseCaptionsFile } from "../captions/captions-file.js";
import { isStatus, isTranscriptionStatus, STORED_PROJECT_MODEL_SCHEMA_VERSION, TIMELINE_FRAME_RATE, } from "../contracts/index.js";
import { isProjectRelativePath } from "../project/relative-path.js";
import { captionTrackTimelineProjection } from "../captions/caption-track-storage.js";
import { normalizeMemoryProjectCaptions } from "../captions/caption-track-model.js";
import { ProjectFileConflictError } from "../project/file-conflict-error.js";
import { projectFileError } from "../project/file-error.js";
import { StoredProjectMigrationError } from "../project/migrations/overlay.js";
import { assetOriginSchema, mediaStreamInfoSchema, mediaTimecodeSchema, fluxErrorSchema, storedAudioEffectAssetSchema, storedCaptionsAssetSchema, storedAudioTransitionAssetSchema, storedLutAssetSchema, resourceReferenceSchema, storedFileAssetSchema, } from "../schemas.js";
import { storedCaptionModelSchema } from "../schemas.js";
import { decodeStoredTimelineItem, storedCaptionsItemSchema, timelineRelationsSchema, } from "../schemas.js";
import { storedChatMessageSchema } from "../schemas.js";
import { convertNumberToFrame, convertNumberToMicroseconds, max, } from "../time.js";
import { memoryTimelineClipLinkGraphError } from "../timeline-clip-links.js";
import { memoryTimelineGroupGraphError } from "../timeline-groups.js";
export function convertChatMessage(value) {
    const stored = storedChatMessageSchema.parse(value);
    const memory = {
        prompt: convertChatPrompt(stored.prompt),
        requestId: stored.requestId,
    };
    if (stored.reply) {
        memory.reply = convertChatReply(stored.requestId, stored.reply);
    }
    return memory;
}
function convertChatPrompt(stored) {
    const memory = { text: stored.text };
    if (stored.attachments)
        memory.attachments = stored.attachments;
    return memory;
}
function convertChatReply(requestId, stored) {
    const blocks = stored.blocks.map((block, index) => convertChatReplyBlock(requestId, block, index));
    const memory = {
        blocks,
        status: stored.status,
    };
    if (stored.error)
        memory.error = stored.error;
    if (stored.usage)
        memory.usage = stored.usage;
    if (stored.duration !== undefined)
        memory.duration = stored.duration;
    if (stored.turnCount !== undefined)
        memory.turnCount = stored.turnCount;
    if (stored.model !== undefined)
        memory.model = stored.model;
    if (stored.sdkSessionId !== undefined)
        memory.sdkSessionId = stored.sdkSessionId;
    return memory;
}
function convertChatReplyBlock(requestId, stored, index) {
    const id = `${requestId}:${stored.type}:${index}`;
    if (stored.type !== "tool") {
        return { id, text: stored.text, type: stored.type };
    }
    return {
        id,
        ...(stored.input !== undefined ? { input: stored.input } : {}),
        ...(stored.result !== undefined ? { result: stored.result } : {}),
        ...(stored.toolCallId !== undefined
            ? { toolCallId: stored.toolCallId }
            : {}),
        name: stored.name,
        status: stored.status,
        type: "tool",
    };
}
const resourceOrigins = new WeakMap();
const MEDIA_FILE_INFO = Symbol("media file info");
export function createProjectReader(fileAccess, onMigrationError) {
    const { basename, dirname, relative, resolve, sep } = fileAccess.paths;
    const encode = fileAccess.encode ?? ((text) => new TextEncoder().encode(text));
    const readFileStatKey = fileAccess.version;
    const migrateStoredProject = fileAccess.migrate;
    const replaceProjectFilesAtomically = fileAccess.publish;
    const isPathWithin = (root, path) => isProjectRelativePath(relative(root, path));
    const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
    class StoredProjectReader {
        onMigrationError;
        constructor(onMigrationError) {
            this.onMigrationError = onMigrationError;
        }
        #files = new Map();
        #projects = new Map();
        async convert(path, readMediaFileInfo, files, options) {
            if (files)
                return this.#convertUnlocked(path, readMediaFileInfo, files, options);
            try {
                return await fileAccess.access(path, async (recovered) => {
                    if (recovered) {
                        this.#files.clear();
                        this.#projects.delete(path);
                    }
                    return this.#convertUnlocked(path, readMediaFileInfo, files, options);
                }, options?.deferMigration ? options : undefined);
            }
            catch (error) {
                return {
                    code: "project-read-failed",
                    error: projectFileError(error),
                    message: error instanceof Error ? error.message : String(error),
                    ok: false,
                    path,
                };
            }
        }
        async readForCopy(path, readMediaFileInfo) {
            return fileAccess.access(path, async (recovered) => {
                if (recovered) {
                    this.#files.clear();
                    this.#projects.delete(path);
                }
                const result = await this.#convertUnlocked(path, readMediaFileInfo, undefined, { deferMigration: true });
                if (!result.ok)
                    throw Object.assign(new Error(result.message, { cause: result.error }), result);
                await result.migration?.assertUnchanged();
                return {
                    files: new Map(result.migration?.files.map((file) => [file.path, file.contents])),
                    model: result.model,
                };
            });
        }
        async #convertUnlocked(path, readMediaFileInfo, files, options) {
            const previous = this.#projects.get(path);
            const versions = new Map();
            const readVersion = (resourcePath) => {
                let version = versions.get(resourcePath);
                if (!version) {
                    version = readFileStatKey(resourcePath);
                    versions.set(resourcePath, version);
                }
                return version;
            };
            if (previous?.readMediaFileInfo === readMediaFileInfo &&
                !previous.pendingMigration &&
                !Object.values(previous.model.assets).some((asset) => asset.type === "lut" &&
                    asset.status === "failed" &&
                    asset.error?.code === "source-unavailable") &&
                (files
                    ? this.#bundledDependenciesAreFresh(previous.dependencies, files)
                    : await this.#dependenciesAreFresh(previous.dependencies, readVersion))) {
                if (!options?.deferMigration) {
                    const integrityError = validateMemoryProjectIntegrity(previous.model);
                    if (integrityError)
                        return {
                            ok: false,
                            code: "invalid-project",
                            path,
                            message: integrityError,
                        };
                }
                return {
                    model: previous.model,
                    ok: true,
                    repairs: previous.repairs,
                };
            }
            const dependencies = new Map();
            const memoryCache = new MemoryCache(previous?.memoryCache);
            const readProjectVersion = async (resourcePath) => {
                const version = await readVersion(resourcePath);
                dependencies.set(resourcePath, version);
                return version;
            };
            const jsonFiles = new Map();
            const textFiles = new Map();
            const readJson = (resourcePath) => {
                let stored = jsonFiles.get(resourcePath);
                if (!stored) {
                    if (files?.[resourcePath]) {
                        dependencies.set(resourcePath, files[resourcePath].version);
                    }
                    // Bundled records come from the supplied file reader, which owns their
                    // locations; from disk, only resource files inside the project are read.
                    stored = files
                        ? this.#readBundledJsonRecord(resourcePath, files)
                        : isPathWithin(dirname(path), resourcePath)
                            ? this.#readJsonRecord(resourcePath, readProjectVersion)
                            : Promise.reject(new Error(`Resource file is outside the project: ${resourcePath}`));
                    jsonFiles.set(resourcePath, stored);
                }
                return stored;
            };
            const readText = (resourcePath) => {
                let text = textFiles.get(resourcePath);
                if (!text) {
                    if (files?.[resourcePath]) {
                        dependencies.set(resourcePath, files[resourcePath].version);
                    }
                    text = files
                        ? this.#readBundledTextFile(resourcePath, files)
                        : this.#readTextFile(resourcePath, readProjectVersion);
                    textFiles.set(resourcePath, text);
                }
                return text;
            };
            const readResourceVersion = (resourcePath) => {
                if (!files)
                    return readProjectVersion(resourcePath);
                const file = files[resourcePath];
                if (!file) {
                    return Promise.resolve("");
                }
                dependencies.set(resourcePath, file.version);
                return Promise.resolve(file.version);
            };
            const result = await convertProject(path, readMediaFileInfo, readJson, readText, readResourceVersion, previous, memoryCache, files, this.onMigrationError, options?.deferMigration);
            if (!result.ok)
                return result;
            if (!files &&
                !options?.deferMigration &&
                !result.model.readOnly &&
                result.migration?.files.length) {
                await result.migration.assertUnchanged();
                await replaceProjectFilesAtomically(path, result.migration.files);
                this.#files.clear();
            }
            const migration = options?.deferMigration ? result.migration : undefined;
            const model = normalizeMemoryProjectCaptions(result.model);
            const conversion = {
                pendingMigration: !!result.migration?.files.length,
                dependencies,
                memoryCache: memoryCache.values,
                model,
                readMediaFileInfo,
                repairs: result.repairs ?? {},
            };
            this.#projects.set(path, conversion);
            return { model, ok: true, repairs: conversion.repairs, migration };
        }
        #bundledDependenciesAreFresh(paths, files) {
            for (const [path, version] of paths) {
                const file = files[path];
                if (!file || version !== file.version)
                    return false;
            }
            return true;
        }
        async #dependenciesAreFresh(paths, readVersion) {
            const freshness = await Promise.all(Array.from(paths, async ([path, version]) => {
                try {
                    return version === (await readVersion(path));
                }
                catch {
                    return false;
                }
            }));
            return freshness.every(Boolean);
        }
        async #readJsonRecord(path, readVersion) {
            let statKey;
            try {
                statKey = await readVersion(path);
            }
            catch {
                statKey = "";
            }
            const cached = this.#files.get(path);
            if (cached?.statKey === statKey && isRecord(cached.contents)) {
                return cached.contents;
            }
            const value = await readJsonRecord(path);
            this.#files.set(path, { contents: value, statKey });
            return value;
        }
        async #readBundledJsonRecord(path, files) {
            const file = files[path];
            if (!file)
                throw new Error(`Project resource is missing: ${path}`);
            const cached = this.#files.get(path);
            if (cached?.statKey === file.version && isRecord(cached.contents)) {
                return cached.contents;
            }
            const value = JSON.parse(file.text.replace(/^\uFEFF/, ""));
            if (!isRecord(value))
                throw new Error(`Expected a JSON object: ${path}`);
            this.#files.set(path, { contents: value, statKey: file.version });
            return value;
        }
        async #readBundledTextFile(path, files) {
            const file = files[path];
            if (!file)
                throw new Error(`Project resource is missing: ${path}`);
            const cached = this.#files.get(path);
            if (cached?.statKey === file.version &&
                typeof cached.contents === "string") {
                return cached.contents;
            }
            this.#files.set(path, {
                contents: file.text,
                statKey: file.version,
            });
            return file.text;
        }
        async #readTextFile(path, readVersion) {
            let statKey;
            try {
                statKey = await readVersion(path);
            }
            catch {
                statKey = "";
            }
            const cached = this.#files.get(path);
            if (cached?.statKey === statKey && typeof cached.contents === "string") {
                return cached.contents;
            }
            const value = await readTextFile(path);
            this.#files.set(path, { contents: value, statKey });
            return value;
        }
    }
    class MemoryCache {
        previous;
        #memory = new Map();
        constructor(previous) {
            this.previous = previous;
        }
        asset(key, inputs, convert) {
            return this.#get("asset", key, inputs, convert);
        }
        caption(key, inputs, convert) {
            return this.#get("caption", key, inputs, convert);
        }
        project(key, inputs, convert) {
            return this.#get("project", key, inputs, convert);
        }
        timeline(key, inputs, convert) {
            return this.#get("timeline", key, inputs, convert);
        }
        transcription(key, inputs, convert) {
            return this.#get("transcription", key, inputs, convert);
        }
        #get(kind, key, inputs, convert) {
            let memoryByKey = this.#memory.get(kind);
            if (!memoryByKey) {
                memoryByKey = new Map();
                this.#memory.set(kind, memoryByKey);
            }
            const previous = memoryByKey.get(key) ?? this.previous?.get(kind)?.get(key);
            if (previous && sameInputs(previous.inputs, inputs)) {
                memoryByKey.set(key, previous);
                return previous.memory;
            }
            const memory = convert();
            memoryByKey.set(key, { inputs, memory });
            return memory;
        }
        get values() {
            return this.#memory;
        }
    }
    function sameInputs(previous, inputs) {
        return (previous.length === inputs.length &&
            inputs.every((input, index) => sameInput(previous[index], input)));
    }
    function sameInput(previous, input) {
        if (Object.is(previous, input))
            return true;
        if (!isRecord(previous) || !isRecord(input))
            return false;
        return hasSameStoredRecord(previous, input);
    }
    async function convertProject(path, readMediaFileInfo, readJson, readText, readResourceVersion, previous, memoryCache, bundledFiles, onMigrationError, deferMigration = false) {
        try {
            const manifest = await readJson(path);
            const migration = manifest.schemaVersion === STORED_PROJECT_MODEL_SCHEMA_VERSION
                ? undefined
                : await migrateStoredProject(path, bundledFiles && !deferMigration
                    ? new Map(Object.entries(bundledFiles)
                        .filter(([file]) => isProjectRelativePath(relative(dirname(path), file)))
                        .map(([file, record]) => [
                        relative(dirname(path), file).split(sep).join("/"),
                        record.bytes ?? encode(record.text),
                    ]))
                    : undefined, onMigrationError, {
                    parseCaptionModel: (text, sourcePath) => ({
                        ...parseCaptionsFile(text, sourcePath),
                    }),
                    readMediaHasAudio: async (sourcePath) => {
                        const info = await readMediaFileInfo(sourcePath);
                        return info?.ok &&
                            (info.kind === "audio" || info.kind === "video")
                            ? info.hasAudio
                            : undefined;
                    },
                });
            if (migration && deferMigration && bundledFiles) {
                for (const [file, record] of Object.entries(bundledFiles)) {
                    const bytes = await fileAccess.readBytes(file);
                    const expected = record.bytes ?? encode(record.text);
                    if (bytes.length !== expected.length ||
                        bytes.some((byte, index) => byte !== expected[index]))
                        throw new ProjectFileConflictError(file);
                }
                await migration.workspace.assertUnchanged();
            }
            const source = migration?.manifest ?? manifest;
            validateCurrentProjectManifest(source);
            const readMigratedJson = (resourcePath) => {
                const relativePath = relative(dirname(path), resourcePath);
                return migration?.migrated && isProjectRelativePath(relativePath)
                    ? migration.readJson(resourcePath)
                    : readJson(resourcePath);
            };
            const resourceIdsByReference = new Map();
            const loadRecords = (value) => Promise.all(readRecords(value).map(async (reference) => {
                const record = await loadReferencedResource(reference, path, readMigratedJson);
                resourceIdsByReference.set(reference, requireString(record.id));
                return record;
            }));
            const readSourceBytes = async (resourcePath) => {
                if (!resourcePath)
                    throw new Error("LUT source path is unavailable");
                const absolute = resolve(dirname(path), resourcePath);
                await readResourceVersion(absolute);
                if (bundledFiles) {
                    const file = bundledFiles[absolute];
                    if (!file)
                        throw new Error(`LUT source ${absolute} is unavailable`);
                    return file.bytes ?? encode(file.text);
                }
                return fileAccess.readBytes(absolute);
            };
            const schemaVersion = STORED_PROJECT_MODEL_SCHEMA_VERSION;
            const projectId = optionalString(source.projectId) ?? basename(path);
            const readOnly = source.readOnly === true;
            const name = optionalString(source.name) ?? projectId;
            const description = optionalString(source.description);
            const frameRate = readPositiveNumber(source.frameRate, TIMELINE_FRAME_RATE);
            const transcriptionSpeakers = readTranscriptionSpeakers(source.transcriptionSpeakers);
            const transcriptionSpeakerIds = new Set(transcriptionSpeakers.map((speaker) => speaker.id));
            const nextTranscriptionSpeakerId = Math.max(readPositiveInteger(source.nextTranscriptionSpeakerId, 1), ...transcriptionSpeakers.map((speaker) => speaker.id + 1));
            const loadedAssets = await loadAssets(source, readMediaFileInfo, loadRecords, memoryCache);
            const captionModelsByAssetId = new Map(loadedAssets.captions.flatMap((asset) => asset.captionModel ? [[asset.id, asset.captionModel]] : []));
            const changedTranscriptionAssetIds = new Set();
            const memoryTranscriptions = await readTranscriptions(source.transcriptionAssets, path, readMigratedJson, readResourceVersion, memoryCache, changedTranscriptionAssetIds, transcriptionSpeakerIds);
            const timelineRecords = await loadRecords(source.timelines);
            if (source.translationAssets !== undefined &&
                !Array.isArray(source.translationAssets))
                throw new Error("Invalid translation asset references");
            const memoryTranslations = await Promise.all(readRecords(source.translationAssets).map(async (reference) => {
                const resourcePath = normalizeResourceReferencePath(requireString(reference.resourcePath));
                if (!isProjectRelativePath(resourcePath))
                    throw new Error(`Invalid translation resource path: ${resourcePath}`);
                const record = await readMigratedJson(resolve(dirname(path), resourcePath));
                const asset = storedTranslationAssetSchema.parse(record);
                return memoryCache.project(`translation:${asset.id}`, [record, resourcePath], () => ({ ...asset, resourcePath }));
            }));
            if (new Set(memoryTranslations.map((asset) => asset.id)).size !==
                memoryTranslations.length)
                throw new Error("Duplicate translation asset identity");
            const loadedTimelines = await Promise.all(timelineRecords.map(async (storedRecord, index) => {
                try {
                    storedTimelineSchema.parse(storedRecord);
                    const record = captionTrackTimelineProjection(storedRecord);
                    const id = requireString(record.id);
                    const itemCaptions = await readTimelineCaptions(record, path, readMigratedJson, memoryCache, captionModelsByAssetId);
                    const inputs = [projectId, index, ...itemCaptions.values()];
                    return memoryCache.timeline(id, [record, ...inputs], () => {
                        const storedTimeline = readTimeline(record, path, (_resourcePath, itemId) => {
                            return itemCaptions.get(itemId) ?? { tracks: [] };
                        });
                        const memory = convertTimeline(storedTimeline, index, projectId);
                        if (isRecord(record.captionSettings) &&
                            record.captionSettings.captionModelPath &&
                            !memory.captions)
                            throw new StoredProjectMigrationError("invalid-project", "Cannot load saved caption presentation");
                        if ((Object.hasOwn(record, "captionTracks") ||
                            Object.hasOwn(record, "captionSettings")) &&
                            !memory.captions) {
                            memory.captionTracks = [];
                            memory.captionSettings =
                                record.captionSettings;
                        }
                        const origin = resourceOrigins.get(storedRecord);
                        memory.resourcePath = origin?.reference.resourcePath
                            ? normalizeResourceReferencePath(requireString(origin.reference.resourcePath))
                            : undefined;
                        return memory;
                    });
                }
                catch (error) {
                    if (error instanceof StoredTimelineGroupGraphError)
                        throw error;
                    const resource = resourceOrigins.get(storedRecord)?.path ?? path;
                    throw new StoredProjectMigrationError("invalid-project", `Cannot load Timeline ${String(storedRecord.id)} at ${resource}: ${String(error)}`, resource, undefined, undefined, { cause: error });
                }
            }));
            const timelineIds = new Set();
            const memoryTimelines = loadedTimelines.filter((timeline) => {
                if (timelineIds.has(timeline.id))
                    throw new Error(`Duplicate timeline identity: ${timeline.id}`);
                timelineIds.add(timeline.id);
                return true;
            });
            if (memoryTimelines.length === 0)
                throw new Error("Project has no timelines");
            const audioEffectAssets = readAudioEffectAssets(await loadRecords(source.audioEffectAssets));
            const pixelEffectAssets = await readPixelEffectAssets(source.pixelEffectAssets, loadRecords);
            const audioTransitionAssets = readAudioTransitionAssets(await loadRecords(source.audioTransitionAssets));
            const pixelTransitionAssets = await readPixelTransitionAssets(source.pixelTransitionAssets, loadRecords);
            const storedAssets = [
                ...loadedAssets.audio,
                ...loadedAssets.captions.map(withoutCaptionModel),
                ...loadedAssets.gif,
                ...loadedAssets.image,
                ...loadedAssets.motionGraphic,
                ...loadedAssets.svg,
                ...loadedAssets.video,
            ];
            const memoryAssets = storedAssets.map((stored) => memoryCache.asset(stored.id, [stored, projectId], () => convertStoredMediaAsset(stored, projectId, stored[MEDIA_FILE_INFO])));
            if (source.fileAssets !== undefined && !Array.isArray(source.fileAssets))
                throw new Error("Invalid file asset references");
            const fileIds = new Set();
            for (const reference of readRecords(source.fileAssets)) {
                const parsed = resourceReferenceSchema.parse(reference);
                if (!isProjectRelativePath(parsed.resourcePath))
                    throw new Error(`Invalid file resource path: ${parsed.resourcePath}`);
                const stored = storedFileAssetSchema.parse(await readMigratedJson(resolve(dirname(path), normalizeResourceReferencePath(parsed.resourcePath))));
                if (fileIds.has(stored.id))
                    throw new Error(`Invalid or duplicate file asset identity: ${stored.id}`);
                fileIds.add(stored.id);
                resourceIdsByReference.set(reference, stored.id);
                const { fileName, ...file } = stored;
                memoryAssets.push(memoryCache.asset(stored.id, [stored, projectId], () => ({
                    ...file,
                    filename: fileName,
                    path: resolve(dirname(path), stored.path),
                    projectId,
                    folderId: null,
                    hidden: false,
                    name: stored.fileName,
                    sortOrder: 0,
                })));
            }
            if (Array.isArray(source.fileAssets) &&
                fileIds.size !== source.fileAssets.length)
                throw new Error("Invalid file asset reference");
            for (const record of await loadRecords(source.lutAssets)) {
                const parsed = storedLutAssetSchema.safeParse(record);
                if (!parsed.success) {
                    if (onMigrationError)
                        onMigrationError(optionalString(record.path) ?? "lut", parsed.error);
                    else
                        console.warn("Invalid project LUT resource", record.id, parsed.error);
                    continue;
                }
                const stored = parsed.data;
                const { fileName, ...asset } = stored;
                const base = {
                    ...asset,
                    path: stored.path ? resolve(dirname(path), stored.path) : "",
                    name: stored.name ?? fileName,
                    filename: fileName,
                    folderId: null,
                    hidden: false,
                    sortOrder: 0,
                    mimeType: "application/x-lut",
                    projectId,
                    sizeBytes: stored.sizeBytes,
                };
                try {
                    const bytes = await readSourceBytes(stored.path);
                    const contentSha256 = bytesToHex(sha256(bytes));
                    if (stored.contentSha256 && stored.contentSha256 !== contentSha256)
                        throw new Error(`LUT source ${stored.path} does not match its recorded identity`);
                    memoryAssets.push(memoryCache.asset(stored.id, [record, contentSha256, bytes.length, projectId], () => ({
                        ...base,
                        contentSha256,
                        sizeBytes: bytes.length,
                        status: stored.status === "failed" &&
                            stored.error?.code === "source-unavailable"
                            ? undefined
                            : stored.status,
                        error: stored.status === "failed" &&
                            stored.error?.code === "source-unavailable"
                            ? undefined
                            : stored.error,
                    })));
                }
                catch (error) {
                    if (onMigrationError)
                        onMigrationError(stored.path || stored.id, error);
                    else
                        console.warn("Project LUT resource is unavailable", stored.path || stored.id, error);
                    memoryAssets.push({
                        ...base,
                        status: "failed",
                        error: {
                            code: "source-unavailable",
                            message: "LUT source is unavailable",
                            source: "resource",
                        },
                    });
                }
            }
            for (const stored of audioEffectAssets) {
                memoryAssets.push(memoryCache.asset(stored.id, [stored, projectId], () => convertAudioEffectAsset(stored, projectId)));
            }
            for (const stored of audioTransitionAssets) {
                memoryAssets.push(memoryCache.asset(stored.id, [stored, projectId], () => convertAudioTransitionAsset(stored, projectId)));
            }
            for (const stored of pixelEffectAssets) {
                memoryAssets.push(memoryCache.asset(stored.id, [stored, projectId], () => convertPixelEffectAsset(stored, projectId)));
            }
            for (const stored of pixelTransitionAssets) {
                memoryAssets.push(memoryCache.asset(stored.id, [stored, projectId], () => convertPixelTransitionAsset(stored, projectId)));
            }
            const referencedBuiltinIds = new Set(memoryTimelines.flatMap((timeline) => [
                ...timeline.audioEffects.map((effect) => effect.assetId),
                ...timeline.audioTransitions.map((transition) => transition.assetId),
                ...timeline.pixelEffects.map((effect) => effect.assetId),
                ...timeline.pixelTransitions.map((transition) => transition.assetId),
                ...timeline.markers.flatMap((marker) => marker.target.kind === "asset" ? [marker.target.assetId] : []),
            ]));
            const projectAssets = memoryAssets.filter((asset) => !isBuiltinEffectOrTransition(asset) ||
                referencedBuiltinIds.has(asset.id));
            const fileIdCounts = new Map();
            for (const asset of projectAssets) {
                if (fileIds.has(asset.id))
                    fileIdCounts.set(asset.id, (fileIdCounts.get(asset.id) ?? 0) + 1);
            }
            for (const id of fileIds) {
                if (fileIdCounts.get(id) !== 1)
                    throw new Error(`Duplicate file asset identity: ${id}`);
            }
            const loadedAssetIds = new Set(projectAssets.map((asset) => asset.id));
            if (loadedAssetIds.size !== projectAssets.length)
                throw new Error("Duplicate project asset identity");
            for (const builtin of BUILTIN_AUDIO_EFFECTS) {
                if (!referencedBuiltinIds.has(builtin.id) ||
                    loadedAssetIds.has(builtin.id))
                    continue;
                const stored = {
                    id: builtin.id,
                    type: "audio-effect",
                };
                projectAssets.push(convertAudioEffectAsset(stored, projectId));
            }
            for (const builtin of BUILTIN_AUDIO_TRANSITIONS) {
                if (!referencedBuiltinIds.has(builtin.id) ||
                    loadedAssetIds.has(builtin.id))
                    continue;
                projectAssets.push(convertAudioTransitionAsset(builtin, projectId));
            }
            for (const builtin of BUILTIN_PIXEL_EFFECTS) {
                if (!referencedBuiltinIds.has(builtin.id) ||
                    loadedAssetIds.has(builtin.id))
                    continue;
                const stored = {
                    id: builtin.id,
                    type: "pixel-effect",
                };
                projectAssets.push(convertPixelEffectAsset(stored, projectId));
            }
            for (const builtin of BUILTIN_PIXEL_TRANSITIONS) {
                if (!referencedBuiltinIds.has(builtin.id) ||
                    loadedAssetIds.has(builtin.id))
                    continue;
                const stored = {
                    id: builtin.id,
                    type: "pixel-transition",
                };
                projectAssets.push(convertPixelTransitionAsset(stored, projectId));
            }
            const organization = readAssetOrganization(source, projectAssets, resourceIdsByReference);
            const locatedMemoryAssets = projectAssets.map((asset) => {
                const fields = organization.assets.get(asset.id);
                return fields ? { ...asset, ...fields } : asset;
            });
            const validTimelineIds = new Set(memoryTimelines.map((timeline) => timeline.id));
            for (const [index, timeline] of memoryTimelines.entries()) {
                const groupError = memoryTimelineGroupGraphError(memoryTimelines[index]) ??
                    memoryTimelineClipLinkGraphError(memoryTimelines[index]);
                if (groupError) {
                    throw new StoredTimelineGroupGraphError(timeline.id, groupError);
                }
            }
            const previousState = previous?.model.state;
            const retainedState = previousState && validTimelineIds.has(previousState.timelineId)
                ? previousState
                : undefined;
            const timelineId = memoryTimelines[0].id;
            const memoryAssetsById = memoryCache.project("assets", locatedMemoryAssets, () => Object.fromEntries(locatedMemoryAssets.map((asset) => [asset.id, asset])));
            const memoryTimelinesById = memoryCache.project("timelines", memoryTimelines, () => Object.fromEntries(memoryTimelines.map((timeline) => [timeline.id, timeline])));
            const transcriptionAssets = memoryCache.project("transcriptions", memoryTranscriptions, () => memoryTranscriptions);
            const projectInputs = [
                memoryAssetsById,
                description,
                name,
                projectId,
                organization.folders,
                readOnly,
                schemaVersion,
                frameRate,
                memoryTimelinesById,
                nextTranscriptionSpeakerId,
                transcriptionAssets,
                ...memoryTranslations,
                transcriptionSpeakers,
            ];
            const model = memoryCache.project("project", projectInputs, () => ({
                assets: memoryAssetsById,
                description,
                folders: organization.folders,
                name,
                projectId,
                readOnly,
                schemaVersion,
                frameRate,
                state: retainedState ?? {
                    activeCaptionCardId: null,
                    activeCaptionTrackId: null,
                    timelineId,
                    interactionMode: previousState?.interactionMode ?? "trim",
                    isSnappingEnabled: previousState?.isSnappingEnabled ?? true,
                    selectedEffectIds: [],
                    selectedGap: null,
                    selectedItemIds: [],
                    selectedTransitionId: null,
                    timelineHeight: previousState?.timelineHeight ?? 300,
                    zone: null,
                },
                timelines: memoryTimelinesById,
                nextTranscriptionSpeakerId,
                transcriptionAssets,
                ...(source.translationAssets === undefined
                    ? {}
                    : { translationAssets: memoryTranslations }),
                transcriptionSpeakers,
            }));
            if (!deferMigration) {
                const integrityError = validateMemoryProjectIntegrity(model);
                if (integrityError)
                    throw new Error(integrityError);
            }
            return {
                repairs: {},
                migration: migration?.migrated
                    ? {
                        files: migration.filesToPublish,
                        assertUnchanged: () => migration.workspace.assertUnchanged(),
                    }
                    : undefined,
                model,
                ok: true,
            };
        }
        catch (error) {
            if (error instanceof StoredTimelineGroupGraphError) {
                return {
                    code: "invalid-resource",
                    error: projectFileError(error),
                    message: `Timeline ${error.timelineId} has invalid groups: ${error.message}`,
                    ok: false,
                    path,
                };
            }
            if (error instanceof StoredProjectMigrationError) {
                return {
                    code: error.code === "unsupported-project-version"
                        ? error.code
                        : "invalid-project",
                    error: projectFileError(error),
                    message: error.message,
                    ok: false,
                    path,
                };
            }
            return {
                ok: false,
                code: "invalid-project",
                error: projectFileError(error),
                message: error instanceof Error ? error.message : String(error),
                path,
            };
        }
    }
    function hasSameStoredRecord(previous, next) {
        if (previous === next)
            return true;
        const keys = Object.keys(next);
        return (keys.length === Object.keys(previous).length &&
            keys.every((key) => Object.hasOwn(previous, key) && Object.is(previous[key], next[key])));
    }
    function readAssetOrganization(project, assets, resourceIdsByReference) {
        const folderRecords = readRecords(project.folders);
        const folders = {};
        for (const record of folderRecords) {
            const folder = readFolder(record);
            if (folders[folder.id])
                throw new Error(`Duplicate folder identity: ${folder.id}`);
            folders[folder.id] = folder;
        }
        const folderIds = new Set(Object.keys(folders));
        for (const folder of Object.values(folders)) {
            if (folder.folderId !== null && !folderIds.has(folder.folderId)) {
                throw new Error(`Folder ${folder.id} references missing parent ${folder.folderId}`);
            }
        }
        const storedAssets = new Map();
        for (const key of STORED_PROJECT_ASSET_REFERENCE_KEYS) {
            for (const reference of readRecords(project[key])) {
                const id = resourceIdsByReference.get(reference) ?? optionalString(reference.id);
                if (id === null)
                    continue;
                if (storedAssets.has(id))
                    throw new Error(`Duplicate asset reference: ${id}`);
                const stored = {};
                if (resourceIdsByReference.has(reference) &&
                    typeof reference.resourcePath === "string") {
                    stored.resourcePath = normalizeResourceReferencePath(reference.resourcePath);
                }
                if (typeof reference.folderId === "string" &&
                    !folderIds.has(reference.folderId))
                    throw new Error(`Asset ${id} references missing folder ${reference.folderId}`);
                const origin = assetOriginSchema.safeParse(reference.origin);
                if (stored.origin === undefined && origin.success) {
                    stored.origin = origin.data;
                }
                if (stored.hidden === undefined &&
                    typeof reference.hidden === "boolean") {
                    stored.hidden = reference.hidden;
                }
                if (stored.folderId === undefined &&
                    (reference.folderId === null ||
                        (typeof reference.folderId === "string" &&
                            folderIds.has(reference.folderId)))) {
                    stored.folderId = reference.folderId;
                }
                if (stored.name === undefined && typeof reference.name === "string") {
                    stored.name = reference.name;
                }
                if (stored.sortOrder === undefined &&
                    typeof reference.sortOrder === "number" &&
                    Number.isFinite(reference.sortOrder) &&
                    reference.sortOrder >= 0) {
                    stored.sortOrder = reference.sortOrder;
                }
                storedAssets.set(id, stored);
            }
        }
        const locatedAssets = new Map();
        assets.forEach((asset, index) => {
            const stored = storedAssets.get(asset.id);
            locatedAssets.set(asset.id, {
                hidden: stored?.hidden ?? false,
                origin: stored?.origin,
                resourcePath: stored?.resourcePath,
                folderId: stored?.folderId !== undefined ? stored.folderId : asset.folderId,
                name: stored?.name ?? asset.name,
                sortOrder: stored?.sortOrder ?? index,
            });
        });
        return { assets: locatedAssets, folders };
    }
    const STORED_PROJECT_ASSET_REFERENCE_KEYS = [
        "audioAssets",
        "audioEffectAssets",
        "audioTransitionAssets",
        "captionsAssets",
        "fileAssets",
        "gifAssets",
        "imageAssets",
        "lutAssets",
        "motionGraphicAssets",
        "pixelEffectAssets",
        "pixelTransitionAssets",
        "svgAssets",
        "videoAssets",
    ];
    function readFolder(record) {
        return {
            id: requireString(record.id),
            ...readFolderFields(record),
        };
    }
    function readFolderFields(record) {
        const folderId = typeof record.folderId === "string" ? record.folderId : null;
        return {
            folderId,
            name: optionalString(record.name) ?? "Untitled",
            sortOrder: readNonNegativeNumber(record.sortOrder, 0),
        };
    }
    function isBuiltinEffectOrTransition(asset) {
        switch (asset.type) {
            case "audio-effect":
                return BUILTIN_AUDIO_EFFECTS.some((builtin) => builtin.id === asset.id);
            case "audio-transition":
                return BUILTIN_AUDIO_TRANSITIONS.some((builtin) => builtin.id === asset.id);
            case "pixel-effect":
                return BUILTIN_PIXEL_EFFECT_IDS.has(asset.id);
            case "pixel-transition":
                return BUILTIN_PIXEL_TRANSITION_IDS.has(asset.id);
            default:
                return false;
        }
    }
    function readTimeline(record, path, readCaptionResource) {
        const timelineId = requireString(record.id);
        const audioTrackIds = readItemTrackIds(record.audioItems);
        const videoTrackIds = new Set();
        for (const property of [
            "gifItems",
            "imageItems",
            "motionGraphicItems",
            "solidItems",
            "svgItems",
            "textItems",
            "timelineItems",
            "videoItems",
        ]) {
            for (const trackId of readItemTrackIds(record[property])) {
                videoTrackIds.add(trackId);
            }
        }
        const loadedTracks = readRecords(record.tracks).map((track) => {
            const trackId = requireString(track.id);
            let inferredType = "unknown";
            if (audioTrackIds.has(trackId))
                inferredType = "audio";
            if (videoTrackIds.has(trackId))
                inferredType = "video";
            return readTrack(track, inferredType);
        });
        const uniqueTrackIds = new Set();
        const tracks = loadedTracks.filter((track) => {
            if (uniqueTrackIds.has(track.id))
                throw new Error(`Duplicate track identity: ${track.id}`);
            uniqueTrackIds.add(track.id);
            return true;
        });
        const trackIds = new Set(tracks.map((track) => track.id));
        const itemIds = new Set();
        const itemTrackIds = new Map();
        const readItems = (property) => readRecords(record[property]).map((item) => {
            const normalizedItem = decodeStoredTimelineItem(property, item);
            const model = readTimedItem(normalizedItem);
            let trackId = optionalString(normalizedItem.trackId);
            if (!trackId &&
                property === "pixelEffectItems" &&
                isRecord(normalizedItem.target)) {
                const target = normalizedItem.target;
                if (target.kind === "track" && typeof target.trackId === "string") {
                    trackId = target.trackId;
                }
                else if (target.kind === "item" &&
                    typeof target.itemId === "string") {
                    const targetTrackId = itemTrackIds.get(target.itemId);
                    if (targetTrackId)
                        trackId = targetTrackId;
                }
            }
            if (!trackId || !trackIds.has(trackId) || itemIds.has(model.id)) {
                throw new Error(`Timeline ${timelineId} Item ${model.id} has a missing track or duplicate identity`);
            }
            itemIds.add(model.id);
            if (trackId)
                itemTrackIds.set(model.id, trackId);
            return model;
        });
        let captions = null;
        if (isRecord(record.captions)) {
            try {
                const parsed = storedCaptionsItemSchema.parse(record.captions);
                const modelPath = resolveResourcePath(path, normalizeResourceReferencePath(parsed.captionModelPath));
                const { captionModelPath: _captionModelPath, ...memoryItem } = parsed;
                captions = mapCaptionTemplates({
                    ...memoryItem,
                    composite: parsed.composite,
                    ...(parsed.captionModelPath
                        ? { resourcePath: parsed.captionModelPath }
                        : {}),
                    captionModel: isRecord(record.captions.captionModel)
                        ? storedCaptionModelSchema.parse(record.captions.captionModel)
                        : readCaptionResource(modelPath, parsed.id),
                }, (template) => ({
                    ...template,
                    path: resolveResourcePath(path, template.path),
                }));
            }
            catch (error) {
                throw new Error(`Cannot load Timeline ${timelineId} captions: ${String(error)}`, { cause: error });
            }
        }
        const audioItems = readItems("audioItems");
        const gifItems = readItems("gifItems");
        const imageItems = readItems("imageItems");
        const videoItems = readItems("videoItems");
        const motionGraphicItems = readItems("motionGraphicItems");
        const solidItems = readItems("solidItems");
        const svgItems = readItems("svgItems");
        const textItems = readItems("textItems");
        const timelineItems = readItems("timelineItems");
        const audioEffectTargetIds = new Set([...audioItems, ...videoItems].map((item) => item.id));
        const audioEffectItems = readRecords(record.audioEffectItems)
            .map((value) => {
            const item = decodeStoredTimelineItem("audioEffectItems", value);
            if (itemIds.has(item.id))
                throw new Error(`Duplicate Item identity: ${item.id}`);
            if ((item.target.kind === "item" &&
                !audioEffectTargetIds.has(item.target.itemId)) ||
                (item.target.kind === "track" && !trackIds.has(item.target.trackId))) {
                throw new Error(`Audio Effect ${item.id} references a missing target`);
            }
            itemIds.add(item.id);
            return item;
        })
            .map((item) => ({
            ...item,
            enabled: item.enabled ?? true,
            propertyOverrides: item.propertyOverrides ?? {},
            sortOrder: item.sortOrder ?? 0,
        }));
        const pixelEffectSources = new Map([
            ...gifItems,
            ...imageItems,
            ...motionGraphicItems,
            ...solidItems,
            ...svgItems,
            ...textItems,
            ...timelineItems,
            ...videoItems,
        ].map((item) => [item.id, item.type]));
        const pixelEffectItems = readItems("pixelEffectItems").map((item) => {
            const invalid = (item.target.kind === "track" && !trackIds.has(item.target.trackId)) ||
                (item.target.kind === "item" &&
                    !pixelEffectSources.has(item.target.itemId)) ||
                (item.mask !== undefined &&
                    validateMaskControl(item.mask, item.durationFrames, item.target.kind === "item"
                        ? (pixelEffectSources.get(item.target.itemId) ?? "")
                        : "track", item.target.kind) !== null);
            if (invalid)
                throw new Error(`Invalid Pixel Effect target or mask: ${item.id}`);
            return item;
        });
        return {
            audioEffectItems,
            audioTransitionItems: readAudioTransitionItems(record.audioTransitionItems),
            audioItems,
            captions,
            captionSettings: record.captionSettings,
            compositionHeight: requirePositiveNumber(record.compositionHeight),
            compositionWidth: requirePositiveNumber(record.compositionWidth),
            durationFrames: max(convertNumberToFrame(1), convertNumberToFrame(readNonNegativeInteger(record.durationFrames, 1))),
            gifItems,
            ...(Object.hasOwn(record, "relations")
                ? { relations: readTimelineRelations(record.relations, timelineId) }
                : {}),
            hidden: record.hidden === true,
            id: timelineId,
            imageItems,
            markers: readMarkers(record.markers),
            motionGraphicItems,
            name: optionalString(record.name) ?? timelineId,
            originalAspectRatio: readPositiveNumberOrNull(record.originalAspectRatio),
            pixelEffectItems,
            pixelTransitionItems: readPixelTransitionItems(record.pixelTransitionItems),
            ...(Object.hasOwn(record, "primaryTrackId")
                ? { primaryTrackId: requireString(record.primaryTrackId) }
                : {}),
            solidItems,
            smoothAudioCuts: record.smoothAudioCuts !== false,
            svgItems,
            textItems,
            timelineItems,
            tracks,
            videoItems,
        };
    }
    function readTimelineRelations(value, timelineId) {
        try {
            return timelineRelationsSchema.parse(value);
        }
        catch (error) {
            throw new StoredTimelineGroupGraphError(timelineId, error instanceof Error ? error.message : String(error));
        }
    }
    function readItemTrackIds(value) {
        if (!Array.isArray(value))
            return new Set();
        const trackIds = new Set();
        for (const item of value) {
            if (!isRecord(item) || typeof item.trackId !== "string")
                continue;
            trackIds.add(item.trackId);
        }
        return trackIds;
    }
    async function readTimelineCaptions(storedTimeline, projectPath, readJson, memoryCache, captionModelsByAssetId) {
        const itemCaptions = new Map();
        const storedItem = storedTimeline.captions;
        if (isRecord(storedItem)) {
            const itemId = optionalString(storedItem.id);
            const assetId = optionalString(storedItem.assetId);
            const captionModelPath = optionalString(storedItem.captionModelPath);
            const assetCaptionModel = assetId
                ? captionModelsByAssetId.get(assetId)
                : undefined;
            if (itemId &&
                captionModelPath &&
                !/\.(srt|vtt|ttml)$/i.test(captionModelPath)) {
                try {
                    const file = resolveResourcePath(projectPath, normalizeResourceReferencePath(captionModelPath));
                    const stored = await readJson(file);
                    const memory = memoryCache.caption(file, [stored], () => storedCaptionModelSchema.parse(stored));
                    itemCaptions.set(itemId, memory);
                    return itemCaptions;
                }
                catch (error) {
                    if (isRecord(storedTimeline.captionSettings))
                        throw new StoredProjectMigrationError("invalid-project", `Cannot load saved caption resource: ${String(error)}`);
                    throw error;
                }
            }
            if (itemId && assetCaptionModel)
                itemCaptions.set(itemId, assetCaptionModel);
        }
        return itemCaptions;
    }
    const markerColors = new Set([
        "blue",
        "cyan",
        "fuchsia",
        "green",
        "pink",
        "purple",
        "red",
        "yellow",
    ]);
    function readMarkers(value) {
        const ids = new Set();
        return readRecords(value).map((record) => {
            const color = record.color;
            if (typeof color !== "string" ||
                !markerColors.has(color))
                throw new Error(`Invalid Marker color: ${String(color)}`);
            const id = requireString(record.id);
            if (ids.has(id))
                throw new Error(`Duplicate stored identity: ${id}`);
            ids.add(id);
            return {
                color: color,
                durationFrames: convertNumberToFrame(readNonNegativeInteger(record.durationFrames, 0)),
                id,
                name: optionalString(record.name),
                note: optionalString(record.note),
                startFrame: convertNumberToFrame(readNonNegativeInteger(record.startFrame, 0)),
                target: readMarkerTarget(record.target),
            };
        });
    }
    function readMarkerTarget(value) {
        if (!isRecord(value))
            return { kind: "timeline" };
        switch (value.kind) {
            case "asset":
                return {
                    assetId: requireString(value.assetId),
                    kind: "asset",
                };
            case "item":
                return {
                    itemId: requireString(value.itemId),
                    kind: "item",
                };
            case "timeline":
                return { kind: "timeline" };
            case "track":
                return {
                    kind: "track",
                    trackId: requireString(value.trackId),
                };
            default:
                return { kind: "timeline" };
        }
    }
    function readTrack(record, inferredType) {
        const type = record.type ?? inferredType;
        if (type !== "audio" && type !== "video" && type !== "unknown") {
            throw new Error(`Invalid Track type: ${String(type)}`);
        }
        return {
            ...(record.autoSelect === false ? { autoSelect: false } : {}),
            ...(record.syncLock === false ? { syncLock: false } : {}),
            ...(record.solo === true ? { solo: true } : {}),
            ...(isRecord(record.audioDucking)
                ? {
                    audioDucking: record.audioDucking,
                }
                : {}),
            hidden: record.hidden === true,
            id: requireString(record.id),
            locked: record.locked === true,
            muted: record.muted === true,
            name: optionalString(record.name),
            order: readNonNegativeInteger(record.order, 0),
            type,
        };
    }
    function readTimedItem(record) {
        return {
            ...record,
            durationFrames: max(convertNumberToFrame(1), convertNumberToFrame(readNonNegativeInteger(record.durationFrames, 1))),
            id: requireString(record.id),
            startFrame: convertNumberToFrame(readNonNegativeInteger(record.startFrame, 0)),
        };
    }
    function readAudioTransitionItems(value) {
        return readTransitionItems(value, "audioTransitionItems");
    }
    function readPixelTransitionItems(value) {
        return readTransitionItems(value, "pixelTransitionItems");
    }
    function readTransitionItems(value, property) {
        const ids = new Set();
        return readRecords(value).map((record) => {
            const storedItem = decodeStoredTimelineItem(property, record);
            const id = requireString(storedItem.id);
            if (ids.has(id))
                throw new Error(`Duplicate stored identity: ${id}`);
            ids.add(id);
            return {
                ...storedItem,
                assetId: requireString(storedItem.assetId),
                durationFrames: max(convertNumberToFrame(1), convertNumberToFrame(readNonNegativeInteger(storedItem.durationFrames, 1))),
                id,
                incomingItemId: requireString(storedItem.incomingItemId),
                outgoingItemId: requireString(storedItem.outgoingItemId),
            };
        });
    }
    async function loadAssets(source, readMediaFileInfo, loadRecords, memoryCache) {
        const [audioRecords, captionsRecords, gifRecords, imageRecords, motionRecords, svgRecords, videoRecords,] = await Promise.all([
            loadRecords(source.audioAssets),
            loadCaptionResourceRecords(source.captionsAssets, loadRecords, memoryCache),
            loadRecords(source.gifAssets),
            loadRecords(source.imageAssets),
            loadRecords(source.motionGraphicAssets),
            loadRecords(source.svgAssets),
            loadRecords(source.videoAssets),
        ]);
        const audio = await Promise.all(audioRecords.map(async (record) => convertAudioResource(await resolveMediaIdentity(record, readMediaFileInfo))));
        const video = await Promise.all(videoRecords.map(async (record) => convertVideoResource(await resolveMediaIdentity(record, readMediaFileInfo))));
        const image = imageRecords.map(convertImageResource);
        const gif = gifRecords.map(convertGifResource);
        const svg = svgRecords.map(convertSvgResource);
        return {
            audio,
            captions: captionsRecords.map(({ captionModel, ...record }) => ({
                ...convertCaptionsResource(record),
                captionModel,
            })),
            gif,
            image,
            motionGraphic: motionRecords.map(convertMotionGraphicResource),
            svg,
            video,
        };
    }
    async function loadCaptionResourceRecords(value, loadRecords, memoryCache) {
        const records = await loadRecords(value);
        return Promise.all(records.map(async (record) => {
            const id = requireString(record.id);
            if (record.captionModel !== undefined) {
                if (!isRecord(record.captionModel))
                    throw new Error(`Invalid caption model for Asset ${id}`);
                return {
                    ...record,
                    captionModel: memoryCache.caption(id, [record.captionModel], () => parseCaptionsFile(JSON.stringify(record.captionModel), "captions.json")),
                };
            }
            return { ...record, id };
        }));
    }
    async function readTranscriptions(value, projectPath, readJson, readResourceVersion, memoryCache, changedAssetIds, speakerIds) {
        return Promise.all(readRecords(value).map(async (reference) => {
            {
                const resourcePath = normalizeResourceReferencePath(requireString(reference.resourcePath));
                const resourceFile = resolveResourcePath(projectPath, resourcePath);
                const source = await readJson(resourceFile);
                const assetId = requireString(source.assetId);
                const actualStatKey = await readResourceVersion(resourceFile);
                const storedStatKey = optionalString(reference.statKey);
                if (storedStatKey && storedStatKey !== actualStatKey) {
                    changedAssetIds.add(assetId);
                }
                const transcription = memoryCache.transcription(assetId, [source, resourcePath, ...speakerIds], () => ({
                    ...readTranscription(source, speakerIds),
                    resourcePath,
                }));
                return transcription;
            }
        }));
    }
    function readTranscription(source, speakerIds) {
        const assetId = requireString(source.assetId);
        const languageCode = optionalString(source.languageCode);
        const utterances = readRecords(source.utterances).map((utterance) => {
            return {
                end: requireTimelineTime(utterance.end),
                id: requireString(utterance.id),
                speakerId: readTranscriptionSpeakerId(utterance.speakerId, speakerIds),
                start: requireTimelineTime(utterance.start),
                text: readTranscriptionText(utterance.text),
                tokens: readRecords(utterance.tokens).map((token) => ({
                    end: requireTimelineTime(token.end),
                    id: requireString(token.id),
                    start: requireTimelineTime(token.start),
                    text: readTranscriptionText(token.text),
                })),
            };
        });
        let status;
        if (isTranscriptionStatus(source.status))
            status = source.status;
        return {
            assetId,
            languageCode,
            status,
            utterances,
        };
    }
    function readTranscriptionText(value) {
        if (typeof value !== "string")
            throw new Error("Transcription text must be a string");
        return value;
    }
    function readTranscriptionSpeakers(value) {
        const ids = new Set();
        return readRecords(value).map((speaker) => {
            const id = requirePositiveInteger(speaker.id);
            if (ids.has(id))
                throw new Error("Invalid stored value");
            ids.add(id);
            return { id, name: requireString(speaker.name) };
        });
    }
    function readTranscriptionSpeakerId(value, speakerIds) {
        if (value === null)
            return null;
        const id = requirePositiveInteger(value);
        if (!speakerIds.has(id))
            throw new Error("Invalid stored value");
        return id;
    }
    function readAudioEffectAssets(value) {
        const records = readRecords(value);
        return records.map((record) => {
            const id = requireString(record.id);
            const builtin = BUILTIN_AUDIO_EFFECTS.find((candidate) => candidate.id === id);
            if (builtin) {
                return {
                    id,
                    properties: builtin.properties,
                    capabilities: builtin.capabilities ? [...builtin.capabilities] : [],
                    type: "audio-effect",
                };
            }
            return storedAudioEffectAssetSchema.parse(record);
        });
    }
    function readAudioTransitionAssets(value) {
        return readRecords(value).map((record) => {
            const id = requireString(record.id);
            if (BUILTIN_AUDIO_TRANSITIONS.some((candidate) => candidate.id === id)) {
                return { id, type: "audio-transition" };
            }
            return storedAudioTransitionAssetSchema.parse(record);
        });
    }
    async function readPixelEffectAssets(value, loadRecords) {
        const records = await loadRecords(value);
        return records.map((record) => {
            const id = requireString(record.id);
            if (BUILTIN_PIXEL_EFFECT_IDS.has(id)) {
                return { id, type: "pixel-effect" };
            }
            if ("processingCapabilities" in record)
                throw new Error("Invalid stored value");
            const runtimeKind = typeof record.runtime === "object" &&
                record.runtime !== null &&
                "kind" in record.runtime
                ? record.runtime.kind
                : undefined;
            let status;
            if (isStatus(record.status))
                status = record.status;
            return {
                description: optionalString(record.description) ?? "",
                id,
                name: optionalString(record.name) ?? id,
                path: requireString(record.path),
                ...(runtimeKind === "web" ||
                    runtimeKind === "lut" ||
                    runtimeKind === "html" ||
                    runtimeKind === "remotion"
                    ? { runtime: { kind: runtimeKind } }
                    : {}),
                ...(record.capabilities === undefined
                    ? {}
                    : {
                        capabilities: pixelCapabilityDeclarationsSchema.parse(record.capabilities),
                    }),
                properties: Array.isArray(record.properties) ? record.properties : null,
                status,
                ...readStoredError(record),
                type: "pixel-effect",
            };
        });
    }
    async function readPixelTransitionAssets(value, loadRecords) {
        const records = await loadRecords(value);
        return records.map((record) => {
            const id = requireString(record.id);
            if (BUILTIN_PIXEL_TRANSITION_IDS.has(id)) {
                return { id, type: "pixel-transition" };
            }
            const runtimeKind = typeof record.runtime === "object" &&
                record.runtime !== null &&
                "kind" in record.runtime
                ? record.runtime.kind
                : undefined;
            let status;
            if (isStatus(record.status))
                status = record.status;
            return {
                description: optionalString(record.description) ?? "",
                id,
                name: optionalString(record.name) ?? id,
                path: requireString(record.path),
                ...(runtimeKind === "web" ||
                    runtimeKind === "html" ||
                    runtimeKind === "remotion"
                    ? { runtime: { kind: runtimeKind } }
                    : {}),
                properties: Array.isArray(record.properties) ? record.properties : null,
                status,
                ...readStoredError(record),
                type: "pixel-transition",
            };
        });
    }
    async function loadReferencedResource(record, projectPath, readJson) {
        const resourcePath = optionalString(record.resourcePath);
        const resourceFile = resourcePath
            ? resolveResourcePath(projectPath, normalizeResourceReferencePath(resourcePath))
            : projectPath;
        const loadedResource = resourcePath ? await readJson(resourceFile) : record;
        const mediaPath = optionalString(loadedResource.path);
        if (mediaPath) {
            const projectDirectory = dirname(projectPath);
            const resourceRoot = isProjectRelativePath(relative(projectDirectory, resourceFile))
                ? projectDirectory
                : dirname(resourceFile);
            loadedResource.path = resolve(resourceRoot, mediaPath);
        }
        requireString(loadedResource.id);
        if (["audio", "video", "image", "gif", "svg"].includes(String(loadedResource.type)))
            validateCurrentMediaResource(loadedResource);
        resourceOrigins.set(loadedResource, {
            path: resourceFile,
            reference: record,
        });
        return loadedResource;
    }
    function resolveResourcePath(projectPath, resourcePath) {
        return resolve(dirname(projectPath), resourcePath);
    }
    function withoutCaptionModel(value) {
        const copy = { ...value };
        delete copy.captionModel;
        return copy;
    }
    function normalizeContentIdentity(value) {
        const identity = optionalString(value)?.trim().toLowerCase();
        return identity && /^[a-f\d]{64}$/.test(identity) ? identity : undefined;
    }
    async function resolveMediaIdentity(asset, readMediaFileInfo) {
        const existingIdentity = normalizeContentIdentity(asset.contentSha256);
        const loadedResource = { ...asset };
        if (existingIdentity)
            loadedResource.contentSha256 = existingIdentity;
        const sourcePath = optionalString(asset.path);
        if (!sourcePath)
            return loadedResource;
        const mediaFileInfo = await readMediaFileInfo(sourcePath).catch(() => null);
        const resolvedAsset = mediaFileInfo?.ok
            ? { ...loadedResource, [MEDIA_FILE_INFO]: mediaFileInfo }
            : loadedResource;
        if (mediaFileInfo?.ok) {
            resolvedAsset.hasAudio = mediaFileInfo.hasAudio === true;
        }
        if (!existingIdentity) {
            if (mediaFileInfo?.ok) {
                const identity = normalizeContentIdentity(mediaFileInfo.contentSha256);
                if (identity)
                    resolvedAsset.contentSha256 = identity;
            }
        }
        return resolvedAsset;
    }
    function baseAssetModel(record, type) {
        const sizeBytes = record.sizeBytes;
        const sourcePath = optionalString(record.path) ?? "";
        let status;
        if (isStatus(record.status))
            status = record.status;
        return {
            fileName: optionalString(record.filename) ??
                optionalString(record.fileName) ??
                (sourcePath ? basename(sourcePath) : requireString(record.id)),
            id: requireString(record.id),
            ...(typeof sizeBytes === "number" &&
                Number.isSafeInteger(sizeBytes) &&
                sizeBytes >= 0
                ? { sizeBytes }
                : {}),
            path: sourcePath,
            status,
            ...readStoredError(record),
            type,
        };
    }
    function readStoredError(record) {
        const parsed = fluxErrorSchema.safeParse(record.error);
        return parsed.success ? { error: parsed.data } : {};
    }
    function convertAudioResource(record) {
        const base = baseAssetModel(record, "audio");
        const contentSha256 = optionalString(record.contentSha256);
        const mediaFileInfo = readSuccessfulMediaFileInfo(record);
        return {
            ...base,
            ...(mediaFileInfo ? { [MEDIA_FILE_INFO]: mediaFileInfo } : {}),
            ...(contentSha256 ? { contentSha256 } : {}),
            duration: requireTimelineTime(record.duration),
            ...readStoredStreamInfo(record),
            type: "audio",
        };
    }
    function convertCaptionsResource(record) {
        return storedCaptionsAssetSchema.parse({
            ...record,
            type: record.type ?? "captions",
        });
    }
    function convertGifResource(record) {
        const hash = normalizeContentIdentity(record.contentSha256);
        return {
            ...baseAssetModel(record, "gif"),
            ...(hash ? { contentSha256: hash } : {}),
            duration: requireTimelineTime(record.duration),
            height: readPositiveNumber(record.height, 1),
            type: "gif",
            width: readPositiveNumber(record.width, 1),
        };
    }
    function convertImageResource(record) {
        const hash = normalizeContentIdentity(record.contentSha256);
        return {
            ...baseAssetModel(record, "image"),
            ...(hash ? { contentSha256: hash } : {}),
            height: readPositiveNumber(record.height, 1),
            type: "image",
            width: readPositiveNumber(record.width, 1),
        };
    }
    function convertMotionGraphicResource(record) {
        const runtime = record.runtime;
        if (runtime !== "html" && runtime !== "remotion") {
            throw new Error("Invalid stored value");
        }
        let status;
        if (isStatus(record.status))
            status = record.status;
        return {
            ...(record.analysis === undefined
                ? {}
                : { analysis: motionGraphicAnalysisSchema.parse(record.analysis) }),
            description: optionalString(record.description) ?? "",
            duration: requireTimelineTime(record.duration),
            fileName: optionalString(record.filename) ??
                optionalString(record.fileName) ??
                requireString(record.id),
            height: readPositiveNumber(record.height, 1),
            id: requireString(record.id),
            type: "motion-graphic",
            capabilities: record.capabilities === undefined
                ? undefined
                : motionGraphicCapabilityDeclarationsSchema.parse(record.capabilities),
            name: optionalString(record.name) ?? requireString(record.id),
            path: requireString(record.path),
            properties: Array.isArray(record.properties) ? record.properties : null,
            runtime,
            status,
            ...readStoredError(record),
            width: readPositiveNumber(record.width, 1),
        };
    }
    function convertSvgResource(record) {
        const hash = normalizeContentIdentity(record.contentSha256);
        return {
            ...baseAssetModel(record, "svg"),
            ...(hash ? { contentSha256: hash } : {}),
            height: readPositiveNumber(record.height, 1),
            type: "svg",
            width: readPositiveNumber(record.width, 1),
        };
    }
    function convertVideoResource(record) {
        const contentSha256 = optionalString(record.contentSha256) ?? "";
        const mediaFileInfo = readSuccessfulMediaFileInfo(record);
        const model = {
            ...baseAssetModel(record, "video"),
            ...(mediaFileInfo ? { [MEDIA_FILE_INFO]: mediaFileInfo } : {}),
            duration: requireTimelineTime(record.duration),
            ...readStoredStreamInfo(record),
            hasAudio: record.hasAudio === true,
            height: readPositiveNumber(record.height, 1),
            type: "video",
            width: readPositiveNumber(record.width, 1),
        };
        if (contentSha256)
            model.contentSha256 = contentSha256;
        return model;
    }
    function readStoredStreamInfo(record) {
        if (!isRecord(record.mediaInfo))
            return {};
        const { timecode: storedTimecode, ...fields } = record.mediaInfo;
        const timecode = mediaTimecodeSchema.safeParse(storedTimecode);
        const parsed = mediaStreamInfoSchema.safeParse({
            ...fields,
            ...(timecode.success ? { timecode: timecode.data } : {}),
        });
        return parsed.success ? { mediaInfo: parsed.data } : {};
    }
    function readSuccessfulMediaFileInfo(record) {
        return record[MEDIA_FILE_INFO];
    }
    async function readJsonRecord(path) {
        fileAccess.assertPath(path);
        const value = JSON.parse((await fileAccess.readText(path)).replace(/^\uFEFF/, ""));
        if (!isRecord(value))
            throw new Error(`Expected a JSON object: ${path}`);
        return value;
    }
    async function readTextFile(path) {
        return fileAccess.readText(path);
    }
    function readRecords(value) {
        if (value === undefined)
            return [];
        if (!Array.isArray(value) || !value.every(isRecord))
            throw new Error("Expected a collection of JSON objects");
        return value;
    }
    function requireString(value) {
        if (typeof value !== "string" || value.length === 0) {
            throw new Error("Invalid stored value");
        }
        return value;
    }
    function optionalString(value) {
        return typeof value === "string" && value.length > 0 ? value : null;
    }
    function requirePositiveNumber(value) {
        if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
            throw new Error("Invalid stored value");
        }
        return value;
    }
    function requirePositiveInteger(value) {
        if (typeof value !== "number" ||
            !Number.isSafeInteger(value) ||
            value <= 0) {
            throw new Error("Invalid stored value");
        }
        return value;
    }
    function readPositiveInteger(value, fallback) {
        return typeof value === "number" && Number.isSafeInteger(value) && value > 0
            ? value
            : fallback;
    }
    function requireTimelineTime(value) {
        if (typeof value !== "number" ||
            !Number.isSafeInteger(value) ||
            value < 0) {
            throw new Error("Invalid stored value");
        }
        return convertNumberToMicroseconds(value);
    }
    function readNonNegativeInteger(value, fallback) {
        return typeof value === "number" &&
            Number.isSafeInteger(value) &&
            value >= 0
            ? value
            : fallback;
    }
    function readNonNegativeNumber(value, fallback) {
        return typeof value === "number" && Number.isFinite(value) && value >= 0
            ? value
            : fallback;
    }
    function readPositiveNumber(value, fallback) {
        return typeof value === "number" && Number.isFinite(value) && value > 0
            ? value
            : fallback;
    }
    function readPositiveNumberOrNull(value) {
        return typeof value === "number" && Number.isFinite(value) && value > 0
            ? value
            : null;
    }
    return new StoredProjectReader(onMigrationError);
}
