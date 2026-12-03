import { encodeResourceId } from "../../../project/resource-filename.js";
import { storedTranslationAssetSchema } from "../../../contracts/translation-schema.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, posix, relative, resolve, sep, } from "node:path";
import { BUILTIN_AUDIO_EFFECT_IDS, BUILTIN_AUDIO_TRANSITIONS, BUILTIN_PIXEL_EFFECT_IDS, BUILTIN_PIXEL_TRANSITION_IDS, } from "../../../builtins/index.js";
import { mapCaptionTemplates } from "../../../captions/caption-templates.js";
import { storeCaptionTrackTimeline } from "../../../captions/caption-track-storage.js";
import { normalizeMemoryProjectCaptions } from "../../../captions/caption-track-model.js";
import { STORED_PROJECT_MODEL_SCHEMA_VERSION } from "../../../contracts/index.js";
import { projectFileError } from "../../../project/file-error.js";
import { beginProjectFileTransaction, StoredProjectFileTransactionError, withProjectFileAccess, } from "../project/file-transaction.js";
import { isPathWithin, isProjectRelativePath, isRecord, readFileStatKey, } from "../project/files.js";
import { storedAudioEffectAssetSchema, storedAudioTransitionAssetSchema, storedCaptionsAssetSchema, storedMediaAssetSchema, memoryFileAssetSchema, storedFileAssetSchema, storedLutAssetSchema, storedMotionGraphicAssetSchema, storedPixelEffectAssetSchema, storedPixelTransitionAssetSchema, storedProjectSchema, storedTranscriptionSchema, } from "../../../schemas.js";
import { storedCaptionModelSchema } from "../../../schemas.js";
import { storedCaptionsItemSchema, storedTimelineSchema, } from "../../../schemas.js";
import { storedChatMessageSchema } from "../../../schemas.js";
import { add, convertNumberToFrame, max } from "../../../time.js";
import { hasTimedStream } from "../../../timeline/item-type-guards.js";
import { memoryTimelineClipLinkGraphError, timelineClipLinkGraphError, } from "../../../timeline-clip-links.js";
import { memoryTimelineConnectionGraphError, timelineConnectionGraphError, } from "../../../timeline-connections.js";
import { memoryTimelineGroupGraphError, timelineGroupGraphError, } from "../../../timeline-groups.js";
import { cloneTimelineRelations, timelineClipLinks, timelineConnections, timelineGroups, timelineRelationIdentityError, } from "../../../timeline-relation-records.js";
import { prepareItemForStorage } from "../../../item-controls.js";
export function convertChatMessage(value) {
    const stored = {
        prompt: convertChatPrompt(value.prompt),
        requestId: value.requestId,
    };
    if (value.reply)
        stored.reply = convertChatReply(value.reply);
    return storedChatMessageSchema.parse(stored);
}
function convertChatPrompt(memory) {
    const stored = { text: memory.text };
    if (memory.attachments?.length)
        stored.attachments = memory.attachments;
    return stored;
}
function convertChatReply(memory) {
    const blocks = [];
    for (const block of memory.blocks) {
        blocks.push(convertChatReplyBlock(block));
    }
    const stored = { blocks, status: memory.status };
    if (memory.error)
        stored.error = memory.error;
    if (memory.usage)
        stored.usage = memory.usage;
    if (memory.duration !== undefined)
        stored.duration = memory.duration;
    if (memory.turnCount !== undefined)
        stored.turnCount = memory.turnCount;
    if (memory.model !== undefined)
        stored.model = memory.model;
    if (memory.sdkSessionId !== undefined)
        stored.sdkSessionId = memory.sdkSessionId;
    return stored;
}
function convertChatReplyBlock(memory) {
    if (memory.type !== "tool") {
        return { text: memory.text, type: memory.type };
    }
    const stored = {
        name: memory.name,
        status: memory.status,
        type: "tool",
    };
    if (memory.input !== undefined)
        stored.input = memory.input;
    if (memory.result !== undefined)
        stored.result = memory.result;
    if (memory.toolCallId !== undefined)
        stored.toolCallId = memory.toolCallId;
    return stored;
}
export class MemoryToStoredConverter {
    #projects = new Map();
    open(projectFilePath, model) {
        model = normalizeMemoryProjectCaptions(model);
        this.#projects.set(projectFilePath, createStoredProjectConversion(model, projectFilePath));
    }
    async convert(projectFilePath, model, onFilesWritten, access) {
        try {
            return await withProjectFileAccess(projectFilePath, async (recovered) => {
                if (recovered) {
                    this.#projects.delete(projectFilePath);
                }
                return this.#convertUnlocked(projectFilePath, model, onFilesWritten);
            }, access);
        }
        catch (error) {
            this.#projects.delete(projectFilePath);
            return {
                code: "project-recovery-failed",
                saveError: saveErrorDetails(error, "access-project"),
                message: error instanceof Error ? error.message : String(error),
                ok: false,
                path: projectFilePath,
            };
        }
    }
    async #convertUnlocked(projectFilePath, model, onFilesWritten) {
        const previous = this.#projects.get(projectFilePath);
        model = normalizeMemoryProjectCaptions(model);
        const inputs = storedProjectInputs(model);
        if (previous && sameInputs(previous.inputs, inputs)) {
            return { ok: true };
        }
        try {
            await assertStoredProjectVersion(projectFilePath);
            const storedCache = new StoredCache(previous?.storedCache);
            const previousRetainedPaths = previous?.retainedPaths;
            const result = await convertProject(projectFilePath, model, storedCache, previousRetainedPaths, (path, text, code, temporaryPath) => this.#writeStoredJsonFile(path, text, code, temporaryPath));
            try {
                onFilesWritten?.(result.writtenFiles);
            }
            catch (notificationError) {
                console.warn("Project saved; written-file notification failed", notificationError);
            }
            this.#projects.set(projectFilePath, {
                inputs,
                retainedPaths: result.retainedPaths,
                storedCache: storedCache.values,
            });
            return { ok: true };
        }
        catch (error) {
            this.#projects.delete(projectFilePath);
            if (error instanceof StoredProjectFileTransactionError) {
                return {
                    code: error.code === "recovery-publication-failed"
                        ? "project-write-failed"
                        : "project-recovery-failed",
                    saveError: saveErrorDetails(error, "prepare-recovery-record"),
                    message: error.message,
                    ok: false,
                    path: error.path ?? projectFilePath,
                };
            }
            if (error instanceof StoredProjectWriteError) {
                return {
                    code: error.code,
                    saveError: saveErrorDetails(error, "validate-project"),
                    rollbackError: error.rollbackError,
                    message: error.message,
                    ok: false,
                    path: error.path,
                };
            }
            return {
                code: "invalid-project",
                saveError: saveErrorDetails(error, "validate-project"),
                message: error instanceof Error ? error.message : String(error),
                ok: false,
                path: projectFilePath,
            };
        }
    }
    async #writeStoredJsonFile(path, text, code, plannedTemporaryPath) {
        let temporaryPath;
        try {
            temporaryPath = plannedTemporaryPath ?? `${path}.${randomUUID()}.tmp`;
            await mkdir(dirname(path), { recursive: true });
            await writeFile(temporaryPath, text, { encoding: "utf8", flag: "wx" });
            await rename(temporaryPath, path);
        }
        catch (error) {
            if (temporaryPath)
                await unlink(temporaryPath).catch(() => undefined);
            throw new StoredProjectWriteError(code, error instanceof Error ? error.message : String(error), path, saveErrorDetails(error, "write-resource"));
        }
    }
}
export const memoryToStoredConverter = new MemoryToStoredConverter();
class StoredProjectWriteError extends Error {
    code;
    path;
    saveError;
    rollbackError;
    constructor(code, message, path, saveError, rollbackError) {
        super(message);
        this.code = code;
        this.path = path;
        this.saveError = saveError;
        this.rollbackError = rollbackError;
    }
}
function saveErrorDetails(error, stage) {
    if ((error instanceof StoredProjectWriteError ||
        error instanceof StoredProjectFileTransactionError) &&
        error.saveError)
        return error.saveError;
    return { stage, error: projectFileError(error) };
}
class StoredCache {
    previous;
    #stored = new Map();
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
    get values() {
        return this.#stored;
    }
    #get(kind, key, inputs, convert) {
        let storedByKey = this.#stored.get(kind);
        if (!storedByKey) {
            storedByKey = new Map();
            this.#stored.set(kind, storedByKey);
        }
        const previous = storedByKey.get(key) ?? this.previous?.get(kind)?.get(key);
        if (previous && sameInputs(previous.inputs, inputs)) {
            storedByKey.set(key, previous);
            return previous.stored;
        }
        const stored = convert();
        storedByKey.set(key, { inputs, stored });
        return stored;
    }
}
function storedProjectInputs(model) {
    return [
        model.assets,
        model.description,
        model.folders,
        model.name,
        model.nextTranscriptionSpeakerId,
        model.projectId,
        model.readOnly,
        model.schemaVersion,
        model.timelines,
        model.transcriptionAssets,
        model.translationAssets,
        model.transcriptionSpeakers,
    ];
}
function sameInputs(previous, inputs) {
    return (previous.length === inputs.length &&
        inputs.every((input, index) => Object.is(previous[index], input)));
}
function convertMediaAsset(asset) {
    const base = {
        fileName: asset.filename,
        ...(asset.sizeBytes !== undefined ? { sizeBytes: asset.sizeBytes } : {}),
        id: asset.id,
        path: asset.path,
        ...(asset.status ? { status: asset.status } : {}),
        ...(asset.error ? { error: asset.error } : {}),
        type: asset.type,
    };
    switch (asset.type) {
        case "audio":
            return {
                ...base,
                contentSha256: asset.contentSha256,
                duration: asset.duration,
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: asset.type,
            };
        case "gif":
            return {
                ...base,
                contentSha256: asset.contentSha256,
                duration: asset.duration,
                height: Number(asset.height),
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: asset.type,
                width: Number(asset.width),
            };
        case "image":
            return {
                ...base,
                contentSha256: asset.contentSha256,
                height: Number(asset.height),
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: asset.type,
                width: Number(asset.width),
            };
        case "svg":
            return {
                ...base,
                contentSha256: asset.contentSha256,
                height: Number(asset.height),
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: asset.type,
                width: Number(asset.width),
            };
        case "video":
            return {
                ...base,
                contentSha256: asset.contentSha256,
                duration: asset.duration,
                hasAudio: Boolean(asset.hasAudio),
                height: Number(asset.height),
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: asset.type,
                width: Number(asset.width),
            };
    }
}
function convertMotionGraphicAsset(asset, projectDirectory) {
    return {
        ...(asset.analysis ? { analysis: asset.analysis } : {}),
        capabilities: asset.capabilities,
        description: asset.description,
        duration: asset.duration,
        fileName: asset.id,
        height: asset.height,
        id: asset.id,
        name: asset.name,
        path: storedAssetPath(asset.path, projectDirectory),
        properties: asset.properties ?? null,
        runtime: asset.runtime,
        status: asset.status,
        ...(asset.error ? { error: asset.error } : {}),
        type: "motion-graphic",
        width: asset.width,
    };
}
function storedAssetPath(path, projectDirectory) {
    const absoluteResourcePath = resolve(projectDirectory, path);
    const projectRelativePath = relative(projectDirectory, absoluteResourcePath);
    return isProjectRelativePath(projectRelativePath)
        ? projectRelativePath.split(sep).join("/")
        : absoluteResourcePath;
}
function convertPixelEffectAsset(asset, projectDirectory) {
    if (!asset.path)
        throw new Error(`Pixel Effect ${asset.id} has no path`);
    return {
        path: storedAssetPath(asset.path, projectDirectory),
        description: asset.description,
        id: asset.id,
        name: asset.name,
        runtime: asset.runtime,
        capabilities: asset.capabilities,
        properties: asset.properties ?? null,
        status: asset.status,
        ...(asset.error ? { error: asset.error } : {}),
        type: "pixel-effect",
    };
}
function convertTransitionAsset(asset, projectDirectory) {
    if (!asset.path) {
        throw new Error(`Pixel Transition ${asset.id} has no path`);
    }
    return {
        path: storedAssetPath(asset.path, projectDirectory),
        runtime: asset.runtime,
        description: asset.description,
        id: asset.id,
        name: asset.name,
        properties: asset.properties ?? null,
        status: asset.status,
        ...(asset.error ? { error: asset.error } : {}),
        type: "pixel-transition",
    };
}
function convertAudioTransitionAsset(asset, projectDirectory) {
    if (!asset.path) {
        if (BUILTIN_AUDIO_TRANSITIONS.some((builtin) => builtin.id === asset.id)) {
            return { id: asset.id, type: "audio-transition" };
        }
        throw new Error(`Audio Transition ${asset.id} has no path`);
    }
    return {
        id: asset.id,
        path: storedAssetPath(asset.path, projectDirectory),
        description: asset.description,
        name: asset.name,
        properties: asset.properties ?? [],
        type: "audio-transition",
    };
}
function convertTimeline(timeline) {
    const groupError = memoryTimelineGroupGraphError(timeline) ??
        memoryTimelineClipLinkGraphError(timeline) ??
        memoryTimelineConnectionGraphError(timeline);
    if (groupError) {
        throw new StoredProjectWriteError("invalid-project", `Timeline ${timeline.id} has invalid relationships: ${groupError}`);
    }
    const tracks = [...timeline.videoTracks, ...timeline.audioTracks];
    if (timeline.primaryTrackId !== undefined &&
        !tracks.some((track) => track.id === timeline.primaryTrackId)) {
        throw new StoredProjectWriteError("invalid-project", `Timeline ${timeline.id} references missing primary Track ${timeline.primaryTrackId}`);
    }
    const trackIdByItemId = new Map();
    for (const track of tracks) {
        for (const itemId of track.items) {
            if (!trackIdByItemId.has(itemId))
                trackIdByItemId.set(itemId, track.id);
        }
    }
    const trackedItems = (type) => Object.values(timeline.items)
        .filter((item) => item.type === type)
        .flatMap((item) => {
        const trackId = trackIdByItemId.get(item.id);
        if (!trackId)
            return [];
        if (hasTimedStream(item) &&
            item.speed?.mode === "constant" &&
            item.speed.enabled &&
            item.speed.rate === 1) {
            const { speed, ...originalSpeedItem } = item;
            return [{ ...prepareItemForStorage(originalSpeedItem), trackId }];
        }
        return [{ ...prepareItemForStorage(item), trackId }];
    });
    return {
        audioEffectItems: timeline.audioEffects,
        audioTransitionItems: timeline.audioTransitions,
        audioItems: trackedItems("audio"),
        captions: timeline.captions,
        captionSettings: timeline.captionSettings ?? undefined,
        compositionHeight: timeline.compositionHeight,
        compositionWidth: timeline.compositionWidth,
        durationFrames: Object.values(timeline.items).reduce((durationFrames, item) => max(durationFrames, add(item.startFrame, item.durationFrames)), convertNumberToFrame(1)),
        gifItems: trackedItems("gif"),
        ...(Object.hasOwn(timeline, "relations")
            ? { relations: cloneTimelineRelations(timeline.relations) }
            : {}),
        hidden: timeline.hidden,
        id: timeline.id,
        imageItems: trackedItems("image"),
        markers: timeline.markers,
        motionGraphicItems: trackedItems("motion-graphic"),
        name: timeline.name,
        originalAspectRatio: timeline.originalAspectRatio,
        pixelEffectItems: timeline.pixelEffects.map((effect) => {
            const { trackId: _, ...storedEffect } = effect;
            return storedEffect;
        }),
        pixelTransitionItems: timeline.pixelTransitions,
        primaryTrackId: timeline.primaryTrackId,
        solidItems: trackedItems("solid"),
        smoothAudioCuts: timeline.smoothAudioCuts,
        svgItems: trackedItems("svg"),
        textItems: trackedItems("text"),
        timelineItems: trackedItems("timeline"),
        tracks: tracks.map((track, order) => ({
            autoSelect: track.autoSelect === false ? false : undefined,
            syncLock: track.syncLock === false ? false : undefined,
            solo: track.solo === true ? true : undefined,
            audioDucking: track.audioDucking,
            hidden: track.hidden,
            id: track.id,
            type: track.type,
            locked: track.locked,
            muted: track.muted,
            name: track.name ?? null,
            order,
        })),
        videoItems: trackedItems("video"),
    };
}
async function convertProject(projectFilePath, model, storedCache, previousRetainedPaths, writeStoredJson) {
    validateTranscriptionSpeakers(model);
    const retainedPaths = retainedResourcePaths(model, projectFilePath);
    const writtenFiles = {};
    const preparedFiles = [];
    const serializeJson = (path, value, schema, code) => {
        try {
            return `${JSON.stringify(schema.encode(value), null, 2)}\n`;
        }
        catch (error) {
            throw new StoredProjectWriteError(code, error instanceof Error ? error.message : String(error), path, saveErrorDetails(error, "serialize-resource"));
        }
    };
    const prepareJson = async (path, value, schema, code) => {
        preparedFiles.push({
            code,
            path,
            text: serializeJson(path, value, schema, code),
        });
    };
    const projectDirectory = dirname(projectFilePath);
    const assets = Object.values(model.assets);
    const assetIdCounts = new Map();
    for (const asset of assets)
        assetIdCounts.set(asset.id, (assetIdCounts.get(asset.id) ?? 0) + 1);
    const fileAssets = Object.entries(model.assets)
        .filter(([, asset]) => asset.type === "file")
        .map(([id, asset]) => {
        const memory = memoryFileAssetSchema.parse(asset);
        if (memory.id !== id ||
            memory.projectId !== model.projectId ||
            assetIdCounts.get(memory.id) !== 1)
            throw new StoredProjectWriteError("invalid-project", `Invalid or duplicate file asset identity: ${id}`);
        const { folderId, hidden, name, origin, projectId, resourcePath, sortOrder, filename, metadata, ...stored } = memory;
        return {
            ...stored,
            fileName: filename,
            path: storedAssetPath(stored.path, projectDirectory),
        };
    });
    const memoryAssetById = new Map(assets.map((asset) => [asset.id, asset]));
    const audioAssets = assets
        .filter((asset) => asset.type === "audio")
        .map((asset) => convertMediaAsset(asset));
    const captionsAssets = assets.filter((asset) => asset.type === "captions");
    const gifAssets = assets
        .filter((asset) => asset.type === "gif")
        .map((asset) => convertMediaAsset(asset));
    const imageAssets = assets
        .filter((asset) => asset.type === "image")
        .map((asset) => convertMediaAsset(asset));
    const motionGraphicAssets = assets
        .filter((asset) => asset.type === "motion-graphic")
        .map((asset) => convertMotionGraphicAsset(asset, projectDirectory));
    const svgAssets = assets
        .filter((asset) => asset.type === "svg")
        .map((asset) => convertMediaAsset(asset));
    const videoAssets = assets
        .filter((asset) => asset.type === "video")
        .map((asset) => convertMediaAsset(asset));
    const audioEffectAssets = assets
        .filter((asset) => asset.type === "audio-effect")
        .map((asset) => {
        if (BUILTIN_AUDIO_EFFECT_IDS.has(asset.id)) {
            return { id: asset.id, type: asset.type };
        }
        if (!("path" in asset) || !asset.path) {
            throw new Error(`Audio Effect ${asset.id} has no path`);
        }
        return {
            path: storedAssetPath(asset.path, projectDirectory),
            runtime: asset.runtime,
            capabilities: asset.capabilities,
            description: asset.description,
            id: asset.id,
            name: asset.name,
            properties: asset.properties ?? [],
            type: asset.type,
        };
    });
    const audioTransitionAssets = assets
        .filter((asset) => asset.type === "audio-transition")
        .map((asset) => convertAudioTransitionAsset(asset, projectDirectory));
    const lutResourcePaths = new Set();
    const lutAssets = [];
    for (const asset of assets) {
        if (asset.type !== "lut")
            continue;
        const sourcePath = asset.path ? resolve(projectDirectory, asset.path) : "";
        const extension = extname(asset.path || asset.filename).toLowerCase();
        const portablePath = asset.contentSha256
            ? join(projectDirectory, `assets/lut/${asset.contentSha256}${extension}`)
            : undefined;
        const readSource = (path) => readFile(path).catch((error) => {
            if (isFileNotFoundError(error))
                return null;
            throw error;
        });
        let bytes = portablePath ? await readSource(portablePath) : null;
        if (bytes === null && sourcePath && sourcePath !== portablePath)
            bytes = await readSource(sourcePath);
        if (bytes === null) {
            lutAssets.push({
                id: asset.id,
                name: asset.name,
                fileName: asset.filename,
                ...(asset.sizeBytes !== undefined
                    ? { sizeBytes: asset.sizeBytes }
                    : {}),
                path: storedAssetPath(asset.path, projectDirectory),
                contentSha256: asset.contentSha256,
                status: "failed",
                error: {
                    code: "source-unavailable",
                    message: "LUT source is unavailable",
                    source: "resource",
                },
                type: "lut",
            });
            continue;
        }
        if (extension !== ".cube" && extension !== ".3dl") {
            throw new StoredProjectWriteError("resource-write-failed", "Unsupported LUT file extension", sourcePath);
        }
        const contentSha256 = createHash("sha256").update(bytes).digest("hex");
        if (asset.contentSha256 && contentSha256 !== asset.contentSha256)
            throw new StoredProjectWriteError("resource-write-failed", "LUT source content does not match its recorded identity", sourcePath);
        const resourcePath = `assets/lut/${contentSha256}${extension}`;
        if (!lutResourcePaths.has(resourcePath)) {
            preparedFiles.push({
                code: "resource-write-failed",
                path: join(projectDirectory, resourcePath),
                text: bytes,
            });
            lutResourcePaths.add(resourcePath);
        }
        lutAssets.push({
            id: asset.id,
            name: asset.name,
            fileName: asset.filename,
            sizeBytes: bytes.length,
            path: resourcePath,
            contentSha256,
            status: asset.status === "failed" ? undefined : asset.status,
            error: asset.status === "failed" ? undefined : asset.error,
            type: "lut",
        });
    }
    const pixelEffectAssets = assets
        .filter((asset) => asset.type === "pixel-effect")
        .map((asset) => BUILTIN_PIXEL_EFFECT_IDS.has(asset.id)
        ? { id: asset.id, type: "pixel-effect" }
        : convertPixelEffectAsset(asset, projectDirectory));
    const pixelTransitionAssets = assets
        .filter((asset) => asset.type === "pixel-transition")
        .map((asset) => BUILTIN_PIXEL_TRANSITION_IDS.has(asset.id)
        ? { id: asset.id, type: "pixel-transition" }
        : convertTransitionAsset(asset, projectDirectory));
    const timelines = Object.values(model.timelines).sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
    const timelineIds = new Set(timelines.map((timeline) => timeline.id));
    await writeCaptionModelFiles(prepareJson, projectDirectory, timelines, storedCache);
    const persistedCaptionsAssetIds = new Set(captionsAssets.map((asset) => asset.id));
    const assetIds = convertAssetIds({
        fileAssets,
        audioAssets,
        audioEffectAssets,
        audioTransitionAssets,
        gifAssets,
        imageAssets,
        lutAssets,
        motionGraphicAssets,
        pixelEffectAssets,
        svgAssets,
        pixelTransitionAssets,
        videoAssets,
    }, persistedCaptionsAssetIds);
    const assetIdInputs = assets.flatMap((asset) => [asset.id, asset.type]);
    const assetIdTypes = storedCache.project("asset-ids", assetIdInputs, () => assetIdInputs);
    const persistedTranscriptionAssets = model.transcriptionAssets.filter((transcription) => assetIds.audioSources.has(transcription.assetId));
    const assetReferences = {
        fileAssets: await writeAssetResources(prepareJson, projectDirectory, "file", fileAssets, storedFileAssetSchema, memoryAssetById, storedCache),
        audioAssets: await writeMediaAssetResources(prepareJson, projectDirectory, "audio", audioAssets, memoryAssetById, storedCache),
        audioEffectAssets: await writeAssetReferences(prepareJson, projectDirectory, "audio-effect", audioEffectAssets.filter((asset) => !BUILTIN_AUDIO_EFFECT_IDS.has(asset.id)), storedAudioEffectAssetSchema, (asset) => BUILTIN_AUDIO_EFFECT_IDS.has(asset.id), memoryAssetById, storedCache),
        audioTransitionAssets: await writeAssetReferences(prepareJson, projectDirectory, "audio-transition", audioTransitionAssets.filter((asset) => !BUILTIN_AUDIO_TRANSITIONS.some((builtin) => builtin.id === asset.id)), storedAudioTransitionAssetSchema, (asset) => BUILTIN_AUDIO_TRANSITIONS.some((builtin) => builtin.id === asset.id), memoryAssetById, storedCache),
        captionsAssets: await writeAssetResources(prepareJson, projectDirectory, "captions", captionsAssets.map((asset) => ({
            id: asset.id,
            type: "captions",
            fileName: asset.filename,
            ...(asset.path
                ? { path: storedAssetPath(asset.path, projectDirectory) }
                : {}),
            ...(asset.sizeBytes === undefined
                ? {}
                : { sizeBytes: asset.sizeBytes }),
        })), storedCaptionsAssetSchema, memoryAssetById, storedCache),
        gifAssets: await writeMediaAssetResources(prepareJson, projectDirectory, "gif", gifAssets, memoryAssetById, storedCache),
        imageAssets: await writeMediaAssetResources(prepareJson, projectDirectory, "image", imageAssets, memoryAssetById, storedCache),
        lutAssets: await writeAssetResources(prepareJson, projectDirectory, "lut", lutAssets, storedLutAssetSchema, memoryAssetById, storedCache),
        motionGraphicAssets: await writeAssetResources(prepareJson, projectDirectory, "motion-graphic", motionGraphicAssets, storedMotionGraphicAssetSchema, memoryAssetById, storedCache),
        pixelEffectAssets: await writeAssetReferences(prepareJson, projectDirectory, "pixel-effect", pixelEffectAssets.filter((asset) => !BUILTIN_PIXEL_EFFECT_IDS.has(asset.id)), storedPixelEffectAssetSchema, (asset) => BUILTIN_PIXEL_EFFECT_IDS.has(asset.id), memoryAssetById, storedCache),
        svgAssets: await writeMediaAssetResources(prepareJson, projectDirectory, "svg", svgAssets, memoryAssetById, storedCache),
        pixelTransitionAssets: await writeAssetReferences(prepareJson, projectDirectory, "pixel-transition", pixelTransitionAssets.filter((asset) => !BUILTIN_PIXEL_TRANSITION_IDS.has(asset.id)), storedPixelTransitionAssetSchema, (asset) => BUILTIN_PIXEL_TRANSITION_IDS.has(asset.id), memoryAssetById, storedCache),
        videoAssets: await writeMediaAssetResources(prepareJson, projectDirectory, "video", videoAssets, memoryAssetById, storedCache),
    };
    const timelineReferences = await Promise.all(timelines.map(async (timeline) => {
        const resourcePath = storedResourcePath(timeline, "timelines", timeline.id);
        await storedCache.timeline(timeline.id, [timeline, assetIdTypes], async () => {
            const storedTimeline = convertTimeline(timeline);
            const filteredTimeline = dropDanglingTimelineReferences(storedTimeline, assetIds, timelineIds);
            const groupError = storedTimelineGroupGraphError(filteredTimeline);
            if (groupError) {
                throw new StoredProjectWriteError("invalid-project", `Timeline ${timeline.id} has invalid relationships: ${groupError}`);
            }
            await prepareJson(join(projectDirectory, resourcePath), convertTimelineResource(filteredTimeline, projectDirectory), storedTimelineSchema, "resource-write-failed");
        });
        return { id: timeline.id, resourcePath };
    }));
    const transcriptionResources = persistedTranscriptionAssets.map((transcription) => {
        return {
            transcription,
            resourcePath: storedResourcePath(transcription, "assets/transcription", transcription.assetId),
        };
    });
    const writtenTranscriptionAssetIds = new Set();
    await Promise.all(transcriptionResources.map(({ transcription, resourcePath }) => storedCache.transcription(transcription.assetId, [transcription], async () => {
        writtenTranscriptionAssetIds.add(transcription.assetId);
        await prepareJson(join(projectDirectory, resourcePath), transcription, storedTranscriptionSchema, "resource-write-failed");
    })));
    const transcriptionReferences = transcriptionResources.map(({ transcription, resourcePath }) => ({
        assetId: transcription.assetId,
        resourcePath,
    }));
    const manifest = convertProjectManifest(model, assetReferences, timelineReferences, transcriptionReferences);
    const translationReferences = [];
    for (const asset of model.translationAssets ?? []) {
        const resourcePath = storedResourcePath(asset, "translation", asset.id);
        await storedCache.project(`translation:${asset.id}`, [asset], async () => {
            await prepareJson(join(projectDirectory, resourcePath), asset, storedTranslationAssetSchema, "resource-write-failed");
        });
        translationReferences.push({ id: asset.id, resourcePath });
    }
    if (model.translationAssets !== undefined)
        manifest.translationAssets = translationReferences.map(({ id: _id, ...reference }) => reference);
    // Validate the manifest before replacing any resource. The final manifest
    // adds only statKey strings read from successfully written transcription
    // files.
    serializeJson(projectFilePath, manifest, storedProjectSchema, "project-write-failed");
    const transaction = await beginProjectFileTransaction(projectFilePath, preparedFiles).catch((error) => {
        if (error instanceof StoredProjectFileTransactionError)
            throw error;
        throw new StoredProjectWriteError("project-write-failed", error instanceof Error ? error.message : String(error), projectFilePath, saveErrorDetails(error, "prepare-recovery-record"));
    });
    let stage = "publish-files";
    try {
        // Prepare every changed resource before replacing any existing file.
        // Invalid models must not leave captions newer than their Timeline or source.
        for (const { code, path, text } of preparedFiles) {
            if (await transaction.beforeWrite(path, text)) {
                await writeStoredJson(path, text, code, transaction.temporaryPath(path));
                writtenFiles[path] = text;
            }
        }
        const previousTranscriptionReferences = await readTranscriptionReferences(projectFilePath);
        const persistedTranscriptionReferences = await Promise.all(transcriptionReferences.map(async (reference) => {
            if (writtenTranscriptionAssetIds.has(reference.assetId)) {
                return {
                    ...reference,
                    statKey: await readFileStatKey(join(projectDirectory, reference.resourcePath)),
                };
            }
            const previous = previousTranscriptionReferences.get(reference.resourcePath);
            if (previous) {
                return { ...reference, statKey: previous.statKey };
            }
            return reference;
        }));
        const manifestText = serializeJson(projectFilePath, {
            ...manifest,
            transcriptionAssets: persistedTranscriptionReferences.map(({ assetId: _assetId, ...reference }) => reference),
        }, storedProjectSchema, "project-write-failed");
        if (await transaction.beforeWrite(projectFilePath, manifestText)) {
            await writeStoredJson(projectFilePath, manifestText, "project-write-failed", transaction.temporaryPath(projectFilePath));
            writtenFiles[projectFilePath] = manifestText;
        }
        stage = "commit";
        await transaction.commit();
    }
    catch (error) {
        try {
            await transaction.rollback();
        }
        catch (recoveryError) {
            throw new StoredProjectWriteError("project-recovery-failed", `Project save was interrupted and recovery is pending: ${String(recoveryError)}`, projectFilePath, saveErrorDetails(error, stage), saveErrorDetails(recoveryError, "rollback"));
        }
        if (error instanceof StoredProjectWriteError ||
            error instanceof StoredProjectFileTransactionError)
            throw error;
        throw new StoredProjectWriteError("project-write-failed", error instanceof Error ? error.message : String(error), projectFilePath, saveErrorDetails(error, stage));
    }
    await removeStaleStoredProjectFiles(projectDirectory, previousRetainedPaths, retainedPaths, writtenFiles).catch(() => undefined);
    return { retainedPaths, writtenFiles };
}
async function writeCaptionModelFiles(prepareJson, projectDirectory, timelines, storedCache) {
    await Promise.all(timelines.flatMap((timeline) => {
        const item = timeline.captions;
        return item
            ? [
                (async () => {
                    if (!item.captionModel) {
                        throw new StoredProjectWriteError("invalid-project", `Captions item ${item.id} has no caption model`);
                    }
                    const resourcePath = storedResourcePath(item, "captions", item.id);
                    await storedCache.caption(resourcePath, [item.captionModel, resourcePath], () => prepareJson(join(projectDirectory, resourcePath), mapCaptionTemplates(item, (template) => ({
                        ...template,
                        path: storedAssetPath(template.path, projectDirectory),
                    })).captionModel, storedCaptionModelSchema, "resource-write-failed"));
                })(),
            ]
            : [];
    }));
}
async function readTranscriptionReferences(projectFilePath) {
    const references = new Map();
    let source;
    try {
        source = JSON.parse(await readFile(projectFilePath, "utf8"));
    }
    catch {
        return references;
    }
    if (!isRecord(source) || !Array.isArray(source.transcriptionAssets)) {
        return references;
    }
    for (const value of source.transcriptionAssets) {
        if (!isRecord(value))
            continue;
        const resourcePath = value.resourcePath;
        if (typeof resourcePath !== "string" ||
            !isProjectRelativePath(resourcePath)) {
            continue;
        }
        references.set(resourcePath, {
            statKey: typeof value.statKey === "string" ? value.statKey : undefined,
        });
    }
    return references;
}
function convertTimelineResource(timeline, projectDirectory) {
    let captions = null;
    if (timeline.captions) {
        const storedCaptions = {};
        for (const [property, value] of Object.entries(timeline.captions)) {
            if (property !== "captionModel" && property !== "resourcePath")
                storedCaptions[property] = value;
        }
        const caption = timeline.captions;
        storedCaptions.composite = {
            enabled: caption.composite?.enabled ??
                true,
            opacity: caption.composite?.opacity ?? 1,
            blendingMode: caption.composite
                ?.blendingMode ?? "normal",
            borderRadius: caption.composite
                ?.borderRadius ?? 0,
        };
        if (timeline.captions.template) {
            storedCaptions.template = {
                ...timeline.captions.template,
                path: storedAssetPath(timeline.captions.template.path, projectDirectory),
            };
        }
        storedCaptions.captionModelPath = storedResourcePath(timeline.captions, "captions", timeline.captions.id);
        captions = storedCaptionsItemSchema.parse(storedCaptions);
    }
    const result = {
        audioEffectItems: timeline.audioEffectItems,
        audioTransitionItems: timeline.audioTransitionItems,
        audioItems: timeline.audioItems,
        captions,
        captionSettings: timeline.captionSettings ?? undefined,
        compositionHeight: timeline.compositionHeight,
        compositionWidth: timeline.compositionWidth,
        durationFrames: timeline.durationFrames,
        gifItems: timeline.gifItems,
        ...(Object.hasOwn(timeline, "relations")
            ? { relations: cloneTimelineRelations(timeline.relations) }
            : {}),
        hidden: timeline.hidden,
        id: timeline.id,
        imageItems: timeline.imageItems,
        markers: timeline.markers,
        motionGraphicItems: timeline.motionGraphicItems,
        name: timeline.name,
        originalAspectRatio: timeline.originalAspectRatio,
        pixelEffectItems: timeline.pixelEffectItems,
        pixelTransitionItems: timeline.pixelTransitionItems,
        primaryTrackId: timeline.primaryTrackId,
        solidItems: timeline.solidItems,
        smoothAudioCuts: timeline.smoothAudioCuts,
        svgItems: timeline.svgItems,
        textItems: timeline.textItems,
        timelineItems: timeline.timelineItems,
        tracks: timeline.tracks,
        videoItems: timeline.videoItems,
    };
    return storeCaptionTrackTimeline(result);
}
function convertProjectManifest(model, assetReferences, timelineReferences, transcriptionReferences) {
    const organize = (reference) => {
        const asset = model.assets[reference.id];
        return asset
            ? {
                ...reference,
                folderId: asset.folderId,
                hidden: asset.hidden,
                ...(asset.origin === undefined ? {} : { origin: asset.origin }),
                name: asset.name,
                sortOrder: asset.sortOrder,
            }
            : reference;
    };
    const withResourceOrganization = (references) => references.map((reference) => {
        const asset = model.assets[reference.id];
        const { id: _id, ...external } = reference;
        return asset
            ? {
                ...external,
                folderId: asset.folderId,
                hidden: asset.hidden,
                ...(asset.origin === undefined ? {} : { origin: asset.origin }),
                name: asset.name,
                sortOrder: asset.sortOrder,
            }
            : external;
    });
    const withAssetOrganization = (references) => references.map((reference) => {
        const organized = organize(reference);
        if (organized.resourcePath === undefined)
            return organized;
        const { id: _id, ...external } = organized;
        return { ...external, resourcePath: organized.resourcePath };
    });
    return {
        audioAssets: withResourceOrganization(assetReferences.audioAssets),
        fileAssets: withResourceOrganization(assetReferences.fileAssets),
        audioEffectAssets: withAssetOrganization(assetReferences.audioEffectAssets),
        audioTransitionAssets: withAssetOrganization(assetReferences.audioTransitionAssets),
        captionsAssets: withResourceOrganization(assetReferences.captionsAssets),
        description: model.description,
        folders: Object.values(model.folders ?? {}),
        ...(model.frameRate === 30 ? {} : { frameRate: model.frameRate }),
        gifAssets: withResourceOrganization(assetReferences.gifAssets),
        imageAssets: withResourceOrganization(assetReferences.imageAssets),
        lutAssets: withResourceOrganization(assetReferences.lutAssets),
        motionGraphicAssets: withResourceOrganization(assetReferences.motionGraphicAssets),
        name: model.name,
        nextTranscriptionSpeakerId: model.nextTranscriptionSpeakerId,
        pixelEffectAssets: withAssetOrganization(assetReferences.pixelEffectAssets),
        pixelTransitionAssets: withAssetOrganization(assetReferences.pixelTransitionAssets),
        projectId: model.projectId,
        readOnly: model.readOnly,
        schemaVersion: model.schemaVersion,
        svgAssets: withResourceOrganization(assetReferences.svgAssets),
        timelines: timelineReferences.map(({ id: _id, ...reference }) => reference),
        transcriptionAssets: transcriptionReferences.map(({ assetId: _assetId, ...reference }) => reference),
        transcriptionSpeakers: model.transcriptionSpeakers,
        videoAssets: withResourceOrganization(assetReferences.videoAssets),
    };
}
function dropDanglingTimelineReferences(timeline, assetIds, timelineIds) {
    const trackIds = new Set(timeline.tracks.map((track) => track.id));
    const audioItems = filterTimelineTrackAssetItems(timeline.audioItems, trackIds, assetIds.audioSources);
    const captions = timeline.captions;
    const gifItems = filterTimelineTrackAssetItems(timeline.gifItems, trackIds, assetIds.gif);
    const imageItems = filterTimelineTrackAssetItems(timeline.imageItems, trackIds, assetIds.image);
    const motionGraphicItems = filterTimelineTrackAssetItems(timeline.motionGraphicItems, trackIds, assetIds.motionGraphic);
    const svgItems = filterTimelineTrackAssetItems(timeline.svgItems, trackIds, assetIds.svg);
    const timelineItems = filterTimelineTrackAssetItems(timeline.timelineItems, trackIds, timelineIds);
    const videoItems = filterTimelineTrackAssetItems(timeline.videoItems, trackIds, assetIds.video);
    const solidItems = filterTimelineTrackItems(timeline.solidItems, trackIds);
    const textItems = filterTimelineTrackItems(timeline.textItems, trackIds);
    const audioEffectTargetIds = new Set([...audioItems, ...videoItems].map((item) => item.id));
    const validAudioEffectItems = timeline.audioEffectItems.filter((item) => {
        if (!assetIds.audioEffect.has(item.assetId))
            return false;
        if (item.target.kind === "item") {
            return audioEffectTargetIds.has(item.target.itemId);
        }
        if (item.target.kind === "track") {
            return trackIds.has(item.target.trackId);
        }
        return true;
    });
    const pixelEffectTargetIds = new Set([
        ...gifItems,
        ...imageItems,
        ...motionGraphicItems,
        ...solidItems,
        ...svgItems,
        ...textItems,
        ...timelineItems,
        ...videoItems,
    ].map((item) => item.id));
    const pixelEffectItems = timeline.pixelEffectItems.filter((item) => assetIds.pixelEffect.has(item.assetId) &&
        (item.target.kind === "track"
            ? trackIds.has(item.target.trackId)
            : pixelEffectTargetIds.has(item.target.itemId)));
    const audioTransitionItems = filterStoredTimelineTransitionItems(timeline.audioTransitionItems, trackIds, assetIds.audioTransition, {
        audioItems,
        gifItems,
        imageItems,
        motionGraphicItems,
        solidItems,
        svgItems,
        textItems,
        timelineItems,
        videoItems,
    });
    const pixelTransitionItems = filterStoredTimelineTransitionItems(timeline.pixelTransitionItems, trackIds, assetIds.pixelTransition, {
        audioItems,
        gifItems,
        imageItems,
        motionGraphicItems,
        solidItems,
        svgItems,
        textItems,
        timelineItems,
        videoItems,
    });
    const itemIds = new Set([
        ...validAudioEffectItems,
        ...audioTransitionItems,
        ...audioItems,
        ...(captions ? [captions] : []),
        ...gifItems,
        ...imageItems,
        ...motionGraphicItems,
        ...pixelEffectItems,
        ...solidItems,
        ...svgItems,
        ...textItems,
        ...timelineItems,
        ...pixelTransitionItems,
        ...videoItems,
    ].map((item) => item.id));
    return {
        audioEffectItems: validAudioEffectItems,
        audioTransitionItems,
        audioItems,
        captions,
        captionSettings: timeline.captionSettings ?? undefined,
        compositionHeight: timeline.compositionHeight,
        compositionWidth: timeline.compositionWidth,
        durationFrames: timeline.durationFrames,
        gifItems,
        ...(Object.hasOwn(timeline, "relations")
            ? { relations: cloneTimelineRelations(timeline.relations) }
            : {}),
        hidden: timeline.hidden,
        id: timeline.id,
        imageItems,
        markers: timeline.markers.filter((marker) => hasStoredMarkerTarget(marker, trackIds, itemIds, assetIds.all)),
        motionGraphicItems,
        name: timeline.name,
        originalAspectRatio: timeline.originalAspectRatio,
        pixelEffectItems,
        pixelTransitionItems,
        primaryTrackId: timeline.primaryTrackId,
        solidItems,
        smoothAudioCuts: timeline.smoothAudioCuts,
        svgItems,
        textItems,
        timelineItems,
        tracks: timeline.tracks,
        videoItems,
    };
}
function storedTimelineGroupGraphError(timeline) {
    const identityError = timelineRelationIdentityError(timeline);
    if (identityError)
        return identityError;
    if (!timelineGroups(timeline)?.length &&
        !timelineClipLinks(timeline)?.length &&
        !timelineConnections(timeline)?.length)
        return null;
    const tracks = new Map(timeline.tracks.flatMap((track) => track.type === "audio" || track.type === "video"
        ? [[track.id, { kind: track.type }]]
        : []));
    const items = new Map([
        ...timeline.audioItems,
        ...timeline.gifItems,
        ...timeline.imageItems,
        ...timeline.motionGraphicItems,
        ...timeline.solidItems,
        ...timeline.svgItems,
        ...timeline.textItems,
        ...timeline.timelineItems,
        ...timeline.videoItems,
    ].map((item) => [
        item.id,
        {
            durationFrames: item.durationFrames,
            startFrame: item.startFrame,
            trackId: item.trackId,
            type: item.type,
        },
    ]));
    return (timelineGroupGraphError(timelineGroups(timeline) ?? [], items, tracks) ??
        timelineClipLinkGraphError(timelineClipLinks(timeline) ?? [], items, tracks) ??
        timelineConnectionGraphError(timelineConnections(timeline) ?? [], items));
}
function validateTranscriptionSpeakers(model) {
    const ids = new Set();
    for (const speaker of model.transcriptionSpeakers) {
        if (!Number.isSafeInteger(speaker.id) ||
            speaker.id <= 0 ||
            !speaker.name.trim() ||
            ids.has(speaker.id)) {
            throw new StoredProjectWriteError("invalid-project", `Invalid transcription speaker ${speaker.id}`);
        }
        ids.add(speaker.id);
    }
    const minimumNextId = Math.max(1, ...ids) + (ids.size > 0 ? 1 : 0);
    if (!Number.isSafeInteger(model.nextTranscriptionSpeakerId) ||
        model.nextTranscriptionSpeakerId < minimumNextId) {
        throw new StoredProjectWriteError("invalid-project", "Invalid next transcription speaker id");
    }
    for (const transcription of model.transcriptionAssets) {
        for (const utterance of transcription.utterances) {
            if (utterance.speakerId !== null && !ids.has(utterance.speakerId)) {
                throw new StoredProjectWriteError("invalid-project", `Transcription ${transcription.assetId} references missing speaker ${utterance.speakerId}`);
            }
        }
    }
}
function convertAssetIds(assets, captionAssetIds) {
    const audio = new Set(assets.audioAssets.map((asset) => asset.id));
    const audioEffect = new Set(assets.audioEffectAssets.map((asset) => asset.id));
    const audioTransition = new Set(assets.audioTransitionAssets.map((asset) => asset.id));
    const gif = new Set(assets.gifAssets.map((asset) => asset.id));
    const image = new Set(assets.imageAssets.map((asset) => asset.id));
    const motionGraphic = new Set(assets.motionGraphicAssets.map((asset) => asset.id));
    const pixelEffect = new Set([
        ...BUILTIN_PIXEL_EFFECT_IDS,
        ...assets.pixelEffectAssets.map((asset) => asset.id),
    ]);
    const pixelTransition = new Set(assets.pixelTransitionAssets.map((asset) => asset.id));
    const svg = new Set(assets.svgAssets.map((asset) => asset.id));
    const video = new Set(assets.videoAssets.map((asset) => asset.id));
    return {
        all: new Set([
            ...audio,
            ...audioEffect,
            ...audioTransition,
            ...captionAssetIds,
            ...assets.fileAssets.map((asset) => asset.id),
            ...gif,
            ...image,
            ...assets.lutAssets.map((asset) => asset.id),
            ...motionGraphic,
            ...pixelEffect,
            ...pixelTransition,
            ...svg,
            ...video,
        ]),
        audio,
        audioSources: new Set([...audio, ...video]),
        audioEffect,
        audioTransition,
        gif,
        image,
        motionGraphic,
        pixelEffect,
        pixelTransition,
        svg,
        video,
    };
}
function filterTimelineTrackAssetItems(items, trackIds, assetIds) {
    return items.filter((item) => trackIds.has(item.trackId) && assetIds.has(item.assetId));
}
function filterTimelineTrackItems(items, trackIds) {
    return items.filter((item) => trackIds.has(item.trackId));
}
function filterStoredTimelineTransitionItems(items, trackIds, assetIds, timelineItems) {
    const audioIds = new Set([...timelineItems.audioItems, ...timelineItems.videoItems].map((item) => item.id));
    const pixelIds = new Set([
        ...timelineItems.gifItems,
        ...timelineItems.imageItems,
        ...timelineItems.motionGraphicItems,
        ...timelineItems.solidItems,
        ...timelineItems.svgItems,
        ...timelineItems.textItems,
        ...timelineItems.timelineItems,
        ...timelineItems.videoItems,
    ].map((item) => item.id));
    return items.filter((item) => {
        const targets = item.type === "audio-transition" ? audioIds : pixelIds;
        return (assetIds.has(item.assetId) &&
            (item.trackId === null || trackIds.has(item.trackId)) &&
            targets.has(item.incomingItemId) &&
            targets.has(item.outgoingItemId));
    });
}
function hasStoredMarkerTarget(marker, trackIds, itemIds, assetIds) {
    switch (marker.target.kind) {
        case "asset":
            return assetIds.has(marker.target.assetId);
        case "item":
            return itemIds.has(marker.target.itemId);
        case "timeline":
            return true;
        case "track":
            return trackIds.has(marker.target.trackId);
    }
}
async function writeAssetResources(prepareJson, projectDirectory, kind, assets, schema, memoryAssetById, storedCache) {
    return Promise.all(assets.map(async (asset) => {
        if (typeof asset.id !== "string" || asset.id.length === 0) {
            throw new Error(`Stored Project ${kind} asset has no id`);
        }
        const memory = memoryAssetById.get(asset.id);
        if (!memory) {
            throw new Error(`Stored Project ${kind} asset ${asset.id} is missing`);
        }
        const resourcePath = storedResourcePath(memory, `assets/${kind}`, asset.id);
        await storedCache.asset(asset.id, memory.type === "lut" ? [memory, JSON.stringify(asset)] : [memory], () => prepareJson(join(projectDirectory, resourcePath), asset, schema, "resource-write-failed"));
        return { id: asset.id, resourcePath };
    }));
}
async function writeAssetReferences(prepareJson, projectDirectory, kind, assets, schema, isInlineReference, memoryAssetById, storedCache) {
    const references = await Promise.all(assets.map(async (asset) => {
        if (isInlineReference(asset))
            return { id: asset.id };
        const [reference] = await writeAssetResources(prepareJson, projectDirectory, kind, [asset], schema, memoryAssetById, storedCache);
        return reference;
    }));
    return references;
}
async function writeMediaAssetResources(prepareJson, projectDirectory, kind, assets, memoryAssetById, storedCache) {
    return Promise.all(assets.map(async (asset) => {
        const memory = memoryAssetById.get(asset.id);
        if (!memory) {
            throw new Error(`Stored Project ${kind} asset ${asset.id} is missing`);
        }
        const resourcePath = storedResourcePath(memory, `assets/${kind}`, asset.id);
        await storedCache.asset(asset.id, [memory], () => prepareJson(join(projectDirectory, resourcePath), convertMediaAssetPath(asset, projectDirectory), storedMediaAssetSchema, "resource-write-failed"));
        return { id: asset.id, resourcePath };
    }));
}
function convertMediaAssetPath(asset, projectDirectory) {
    if (asset.path === "")
        return asset;
    const absolutePath = resolve(projectDirectory, asset.path);
    const projectRelativePath = relative(projectDirectory, absolutePath);
    const path = isProjectRelativePath(projectRelativePath)
        ? projectRelativePath.split(sep).join("/")
        : absolutePath;
    return { ...asset, path };
}
async function assertStoredProjectVersion(projectFilePath) {
    let text;
    try {
        text = await readFile(projectFilePath, "utf8");
    }
    catch (error) {
        if (isFileNotFoundError(error))
            return;
        throw error;
    }
    const manifest = JSON.parse(text);
    if (!isRecord(manifest) ||
        manifest.schemaVersion !== STORED_PROJECT_MODEL_SCHEMA_VERSION) {
        throw new StoredProjectWriteError("invalid-project", `Stored project is not schema version ${STORED_PROJECT_MODEL_SCHEMA_VERSION}`, projectFilePath);
    }
}
function storedResourcePath(resource, directory, id) {
    const path = resource.resourcePath ?? `${directory}/${encodeResourceId(id)}.json`;
    if (!isProjectRelativePath(path)) {
        throw new StoredProjectWriteError("invalid-project", `Invalid resource path: ${path}`);
    }
    return posix.normalize(path.replaceAll("\\", "/"));
}
async function removeStaleStoredProjectFiles(projectDirectory, previousRetainedPaths, retainedPaths, writtenFiles) {
    if (!previousRetainedPaths)
        return;
    await Promise.all([...previousRetainedPaths].map(async (resourcePath) => {
        if (retainedPaths.has(resourcePath))
            return;
        const path = resolve(projectDirectory, resourcePath);
        // Never delete outside the project, whatever a stored path says.
        if (!isPathWithin(projectDirectory, path))
            return;
        try {
            await unlink(path);
            writtenFiles[path] = null;
        }
        catch (error) {
            if (!isFileNotFoundError(error))
                throw error;
        }
    }));
}
function createStoredProjectConversion(model, projectFilePath) {
    const storedCache = new StoredCache();
    const assets = Object.values(model.assets);
    const assetIdInputs = assets.flatMap((asset) => [asset.id, asset.type]);
    const assetIdTypes = storedCache.project("asset-ids", assetIdInputs, () => assetIdInputs);
    for (const asset of assets) {
        if (asset.type !== "captions") {
            storedCache.asset(asset.id, [asset], () => undefined);
        }
    }
    const timelines = Object.values(model.timelines).sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
    for (const timeline of timelines) {
        const captions = timeline.captions;
        if (captions)
            storedCache.caption(storedResourcePath(captions, "captions", captions.id), [
                captions.captionModel,
                storedResourcePath(captions, "captions", captions.id),
            ], () => undefined);
        storedCache.timeline(timeline.id, [timeline, assetIdTypes], () => undefined);
    }
    const transcriptionSourceIds = new Set(assets.flatMap((asset) => asset.type === "audio" || asset.type === "video" ? [asset.id] : []));
    for (const transcription of model.transcriptionAssets) {
        if (transcriptionSourceIds.has(transcription.assetId)) {
            storedCache.transcription(transcription.assetId, [transcription], () => undefined);
        }
    }
    const inputs = storedProjectInputs(model);
    return {
        inputs,
        retainedPaths: retainedResourcePaths(model, projectFilePath),
        storedCache: storedCache.values,
    };
}
function retainedResourcePaths(model, projectFilePath) {
    const paths = new Set();
    const remember = (path) => {
        if (path === basename(projectFilePath) || paths.has(path)) {
            throw new StoredProjectWriteError("invalid-project", `Resources share a path: ${path}`);
        }
        paths.add(path);
    };
    for (const asset of Object.values(model.assets)) {
        if (asset.type === "audio-effect" &&
            BUILTIN_AUDIO_EFFECT_IDS.has(asset.id)) {
            continue;
        }
        if (asset.type === "pixel-effect" &&
            BUILTIN_PIXEL_EFFECT_IDS.has(asset.id)) {
            continue;
        }
        if (asset.type === "audio-transition" &&
            BUILTIN_AUDIO_TRANSITIONS.some((builtin) => builtin.id === asset.id)) {
            continue;
        }
        if (asset.type === "pixel-transition" &&
            BUILTIN_PIXEL_TRANSITION_IDS.has(asset.id)) {
            continue;
        }
        remember(storedResourcePath(asset, `assets/${asset.type}`, asset.id));
    }
    for (const timeline of Object.values(model.timelines)) {
        remember(storedResourcePath(timeline, "timelines", timeline.id));
        if (timeline.captions)
            remember(storedResourcePath(timeline.captions, "captions", timeline.captions.id));
    }
    const transcriptionSourceIds = new Set(Object.values(model.assets).flatMap((asset) => asset.type === "audio" || asset.type === "video" ? [asset.id] : []));
    for (const transcription of model.transcriptionAssets) {
        if (!transcriptionSourceIds.has(transcription.assetId))
            continue;
        remember(storedResourcePath(transcription, "assets/transcription", transcription.assetId));
    }
    for (const asset of model.translationAssets ?? [])
        remember(storedResourcePath(asset, "translation", asset.id));
    return paths;
}
function isFileNotFoundError(error) {
    return (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT");
}
