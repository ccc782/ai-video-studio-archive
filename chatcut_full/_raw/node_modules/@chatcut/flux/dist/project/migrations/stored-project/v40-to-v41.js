import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
import { PIXEL_BLENDING_MODES } from "../../../contracts/values.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const itemCollections = [
    "audioItems",
    "gifItems",
    "imageItems",
    "motionGraphicItems",
    "solidItems",
    "svgItems",
    "textItems",
    "timelineItems",
    "videoItems",
];
const itemTypes = {
    audioItems: "audio",
    gifItems: "gif",
    imageItems: "image",
    motionGraphicItems: "motion-graphic",
    solidItems: "solid",
    svgItems: "svg",
    textItems: "text",
    timelineItems: "timeline",
    videoItems: "video",
};
const cropCollections = new Set([
    "gifItems",
    "imageItems",
    "motionGraphicItems",
    "svgItems",
    "timelineItems",
    "videoItems",
]);
const compositeCollections = new Set([
    "gifItems",
    "imageItems",
    "motionGraphicItems",
    "solidItems",
    "svgItems",
    "timelineItems",
    "textItems",
    "videoItems",
]);
const volumeCollections = new Set([
    "audioItems",
    "timelineItems",
]);
function requireFiniteNumber(item, property) {
    const value = item[property];
    if (typeof value !== "number" || !Number.isFinite(value))
        throw new Error(`Legacy Item ${String(item.id)}.${property} must be finite`);
    return value;
}
function requireBlendingMode(item) {
    const value = item.blendingMode;
    if (typeof value !== "string" ||
        !PIXEL_BLENDING_MODES.includes(value))
        throw new Error(`Legacy Item ${String(item.id)}.blendingMode is not a supported mode`);
    return value;
}
function rejectUnexpectedLegacyFields(item, collection) {
    const fields = new Set();
    if (!compositeCollections.has(collection))
        fields.add("opacity").add("blendingMode");
    if (!cropCollections.has(collection))
        for (const field of ["cropTop", "cropRight", "cropBottom", "cropLeft"])
            fields.add(field);
    if (!volumeCollections.has(collection))
        fields.add("decibelAdjustment");
    if (![
        "gifItems",
        "imageItems",
        "solidItems",
        "svgItems",
        "timelineItems",
        "videoItems",
    ].includes(collection))
        fields.add("borderRadius");
    for (const field of fields)
        if (Object.hasOwn(item, field))
            throw new Error(`Legacy Item ${String(item.id)}.${field} is not valid for ${collection}`);
}
function migrateItem(value, collection) {
    if (!isRecord(value))
        throw new Error(`Legacy ${collection} entry must be an object`);
    const expectedType = itemTypes[collection];
    if (value.type !== expectedType)
        throw new Error(`Legacy ${collection} entry has unexpected type ${String(value.type)}`);
    for (const control of ["composite", "crop", "volume"])
        if (Object.hasOwn(value, control))
            throw new Error(`Legacy ${collection} entry already contains ${control}; refusing ambiguous migration`);
    rejectUnexpectedLegacyFields(value, collection);
    const next = { ...value };
    if (compositeCollections.has(collection)) {
        const composite = {};
        if (Object.hasOwn(value, "opacity")) {
            const opacity = requireFiniteNumber(value, "opacity");
            if (opacity !== 1)
                composite.opacity = opacity;
            delete next.opacity;
        }
        if (Object.hasOwn(value, "blendingMode")) {
            const blendingMode = requireBlendingMode(value);
            if (blendingMode !== "normal")
                composite.blendingMode = blendingMode;
            delete next.blendingMode;
        }
        if (Object.hasOwn(value, "borderRadius")) {
            const borderRadius = requireFiniteNumber(value, "borderRadius");
            if (borderRadius !== 0)
                composite.borderRadius = borderRadius;
            delete next.borderRadius;
        }
        if (Object.keys(composite).length)
            next.composite = composite;
    }
    if (cropCollections.has(collection)) {
        const crop = {};
        for (const [legacy, current] of [
            ["cropTop", "top"],
            ["cropRight", "right"],
            ["cropBottom", "bottom"],
            ["cropLeft", "left"],
        ]) {
            if (!Object.hasOwn(value, legacy))
                continue;
            const number = requireFiniteNumber(value, legacy);
            if (number !== 0)
                crop[current] = number;
            delete next[legacy];
        }
        if (Object.keys(crop).length)
            next.crop = crop;
    }
    if (volumeCollections.has(collection) &&
        Object.hasOwn(value, "decibelAdjustment")) {
        const level = requireFiniteNumber(value, "decibelAdjustment");
        if (level !== 0)
            next.volume = { level };
        delete next.decibelAdjustment;
    }
    return next;
}
function migrateCaptions(value) {
    if (value === null)
        return null;
    if (!isRecord(value))
        throw new Error("captions must be an object or null");
    if (Object.hasOwn(value, "composite"))
        throw new Error("Legacy captions entry already contains composite");
    if (Object.hasOwn(value, "borderRadius"))
        throw new Error("Legacy captions entry cannot contain borderRadius");
    for (const field of [
        "cropTop",
        "cropRight",
        "cropBottom",
        "cropLeft",
        "decibelAdjustment",
    ])
        if (Object.hasOwn(value, field))
            throw new Error(`Legacy captions entry cannot contain ${field}`);
    const next = { ...value };
    const composite = {};
    if (Object.hasOwn(value, "opacity")) {
        const opacity = requireFiniteNumber(value, "opacity");
        if (opacity !== 1)
            composite.opacity = opacity;
        delete next.opacity;
    }
    if (Object.hasOwn(value, "blendingMode")) {
        const blendingMode = requireBlendingMode(value);
        if (blendingMode !== "normal")
            composite.blendingMode = blendingMode;
        delete next.blendingMode;
    }
    if (Object.keys(composite).length)
        next.composite = composite;
    return next;
}
function migrateDocument(value) {
    if (!isRecord(value))
        throw new Error("Stored metadata document must be an object");
    const next = { ...value };
    for (const collection of itemCollections) {
        if (!Object.hasOwn(next, collection))
            continue;
        if (!Array.isArray(next[collection]))
            throw new Error(`${collection} must be an array`);
        next[collection] = next[collection].map((item) => migrateItem(item, collection));
    }
    if (Object.hasOwn(next, "captions"))
        next.captions = migrateCaptions(next.captions);
    if (Object.hasOwn(next, "timelines")) {
        if (!Array.isArray(next.timelines))
            throw new Error("timelines must be an array");
        next.timelines = next.timelines.map(migrateDocument);
    }
    return next;
}
export const storedProjectMigrationV40ToV41 = {
    fromVersion: 40,
    toVersion: 41,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, migrateDocument);
    },
};
