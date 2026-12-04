import { normalizeResourceReferencePath } from "../resource-reference.js";
import { readStoredProjectMetadata, restoreUnreferencedMetadata, preservesUnreferencedProjectData, } from "../stored-project-metadata.js";
import { captionTrackTimelineProjection } from "../../captions/caption-track-storage.js";
import { storedAudioEffectAssetSchema, storedAudioTransitionAssetSchema, inlineResourceSchema, resourceReferenceSchema, storedCaptionsAssetSchema, storedMediaAssetSchema, storedFileAssetSchema, storedLutAssetSchema, storedMotionGraphicAssetSchema, storedPixelEffectAssetSchema, storedPixelTransitionAssetSchema, storedTranscriptionSchema, transcriptionReferenceSchema, } from "../../contracts/assets-schema.js";
import { storedProjectSchema } from "../../contracts/models-schema.js";
import { storedTranslationAssetSchema } from "../../contracts/translation-schema.js";
import { storedCaptionModelSchema } from "../../contracts/captions-schema.js";
import { storedChatMessageSchema } from "../../contracts/models-schema.js";
import { storedCaptionsItemSchema, storedTimelineSchema, } from "../../contracts/timeline-schema.js";
import { StoredProjectMigrationError, } from "./overlay.js";
export function validateCurrentMediaResource(value) {
    storedMediaAssetSchema.parse(value);
}
const resources = [
    ["fileAssets", storedFileAssetSchema.parse],
    ["audioAssets", validateCurrentMediaResource],
    ["videoAssets", validateCurrentMediaResource],
    ["imageAssets", validateCurrentMediaResource],
    ["lutAssets", storedLutAssetSchema.parse],
    ["gifAssets", validateCurrentMediaResource],
    ["svgAssets", validateCurrentMediaResource],
    ["motionGraphicAssets", storedMotionGraphicAssetSchema.parse],
    ["audioEffectAssets", storedAudioEffectAssetSchema.parse],
    ["audioTransitionAssets", storedAudioTransitionAssetSchema.parse],
    ["pixelEffectAssets", storedPixelEffectAssetSchema.parse],
    ["pixelTransitionAssets", storedPixelTransitionAssetSchema.parse],
    ["captionsAssets", storedCaptionsAssetSchema.parse],
    ["transcriptionAssets", storedTranscriptionSchema.parse],
    ["translationAssets", storedTranslationAssetSchema.parse],
    ["timelines", storedTimelineSchema.parse],
];
const manifestHeaderSchema = storedProjectSchema
    .omit(Object.fromEntries(resources.map(([key]) => [key, true])))
    .passthrough();
const captionOrganizationReferenceSchema = inlineResourceSchema.strict();
export function validateCurrentProjectManifest(value) {
    const manifest = manifestHeaderSchema.parse(value);
    for (const [property, validateResource] of resources) {
        const values = manifest[property];
        if (!Array.isArray(values)) {
            storedProjectSchema.shape[property].parse(values);
            continue;
        }
        for (const value of values) {
            const reference = typeof value === "object" && value !== null
                ? value
                : undefined;
            const builtin = [
                "audioEffectAssets",
                "audioTransitionAssets",
                "pixelEffectAssets",
                "pixelTransitionAssets",
            ].includes(property) &&
                typeof reference?.id === "string" &&
                reference.id.startsWith("builtin:");
            if (reference?.resourcePath !== undefined) {
                if (property === "transcriptionAssets")
                    transcriptionReferenceSchema.strict().parse(reference);
                else
                    resourceReferenceSchema.strict().parse(reference);
            }
            else if (reference &&
                (builtin ||
                    (property === "captionsAssets" &&
                        captionOrganizationReferenceSchema.safeParse(value).success)))
                storedProjectSchema.shape[property].parse([reference]);
            else
                validateResource(value);
        }
    }
}
// Current-format admission is deliberately outside the historical migration chain.
export async function validateCurrentProject(workspace) {
    async function validate(path, validateResource) {
        try {
            const value = await workspace.readJson(path);
            validateResource(value);
            return value;
        }
        catch (error) {
            throw new StoredProjectMigrationError("invalid-project", `Invalid project resource ${path}: ${String(error)}`, path, undefined, undefined, { cause: error });
        }
    }
    await validate(workspace.projectFile, validateCurrentProjectManifest);
    const manifest = await workspace.readJson(workspace.projectFile);
    const validated = new Set();
    async function validateTimeline(path, resource) {
        const projected = captionTrackTimelineProjection(resource);
        if (!projected.captions)
            return;
        const captions = storedCaptionsItemSchema.parse(projected.captions);
        if (projected.captions &&
            typeof projected.captions === "object" &&
            "captionModel" in projected.captions)
            storedCaptionModelSchema.parse(projected.captions.captionModel);
        else
            await validate(normalizeResourceReferencePath(captions.captionModelPath), storedCaptionModelSchema.parse);
    }
    for (const [property, validateResource] of resources) {
        const references = manifest[property];
        if (!Array.isArray(references))
            continue;
        for (const reference of references) {
            if (typeof reference !== "object" || reference === null)
                continue;
            if (typeof reference.resourcePath !== "string") {
                if (property === "timelines")
                    await validateTimeline(workspace.projectFile, reference);
                continue;
            }
            const path = normalizeResourceReferencePath(reference.resourcePath);
            if (validated.has(path))
                throw new StoredProjectMigrationError("invalid-project", `Resource path is referenced more than once: ${path}`, path);
            const resource = await validate(path, validateResource);
            validated.add(path);
            if (property === "timelines")
                await validateTimeline(path, resource);
        }
    }
    const assetValidators = new Map([
        ["audio", validateCurrentMediaResource],
        ["video", validateCurrentMediaResource],
        ["image", validateCurrentMediaResource],
        ["gif", validateCurrentMediaResource],
        ["svg", validateCurrentMediaResource],
        ["lut", storedLutAssetSchema.parse],
        ["file", storedFileAssetSchema.parse],
        ["captions", storedCaptionsAssetSchema.parse],
        ["motion-graphic", storedMotionGraphicAssetSchema.parse],
        ["audio-effect", storedAudioEffectAssetSchema.parse],
        ["audio-transition", storedAudioTransitionAssetSchema.parse],
        ["pixel-effect", storedPixelEffectAssetSchema.parse],
        ["pixel-transition", storedPixelTransitionAssetSchema.parse],
    ]);
    for (const [path, resource] of await readStoredProjectMetadata(workspace, new Set(resources.map(([property]) => property)))) {
        if (path === workspace.projectFile || validated.has(path))
            continue;
        const timeline = path.startsWith("timelines/") || Array.isArray(resource.videoItems);
        const validateResource = timeline
            ? storedTimelineSchema.parse
            : assetValidators.get(String(resource.type));
        if (!validateResource)
            continue;
        try {
            await validate(path, validateResource);
            if (timeline)
                await validateTimeline(path, resource);
        }
        catch (error) {
            if (!(await restoreUnreferencedMetadata(workspace, path)))
                throw error;
        }
    }
    // Do not newly gate project admission on untouched legacy chat data.
    if (preservesUnreferencedProjectData(workspace) &&
        !workspace.changes().some((change) => change.path.startsWith("chats/")))
        return;
    for (const chat of await workspace.listFiles("chats")) {
        if (!chat.isDirectory)
            continue;
        const directory = `chats/${chat.name}`;
        for (const entry of await workspace.listFiles(directory)) {
            if (entry.isDirectory || !/^\d{10}\.json$/.test(entry.name))
                continue;
            const path = `${directory}/${entry.name}`;
            const record = await workspace.readJson(path);
            if (!("prompt" in record) && "block" in record)
                continue;
            await validate(path, storedChatMessageSchema.parse);
        }
    }
}
