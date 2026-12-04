import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const visualItemCollections = [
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
    gifItems: "gif",
    imageItems: "image",
    motionGraphicItems: "motion-graphic",
    solidItems: "solid",
    svgItems: "svg",
    textItems: "text",
    timelineItems: "timeline",
    videoItems: "video",
};
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function finiteField(item, field) {
    const value = item[field];
    if (typeof value !== "number" || !Number.isFinite(value))
        throw new Error(`Item ${String(item.id)}.${field} must be finite`);
    return value;
}
function migrateVisualItem(value, collection) {
    if (!isRecord(value))
        throw new Error(`${collection} entry must be an object`);
    if (value.type !== itemTypes[collection])
        throw new Error(`${collection} entry has unexpected type ${String(value.type)}`);
    if (Object.hasOwn(value, "transform"))
        throw new Error(`Item ${String(value.id)} already contains transform; refusing ambiguous migration`);
    const next = { ...value };
    const transform = {
        height: finiteField(value, "height"),
        left: finiteField(value, "left"),
        top: finiteField(value, "top"),
        width: finiteField(value, "width"),
    };
    if (Object.hasOwn(value, "rotation")) {
        const rotation = finiteField(value, "rotation");
        if (rotation !== 0)
            transform.rotation = rotation;
    }
    for (const field of ["height", "left", "rotation", "top", "width"])
        delete next[field];
    next.transform = transform;
    return next;
}
function migrateDocument(value) {
    if (!isRecord(value))
        throw new Error("Stored metadata document must be an object");
    const next = { ...value };
    for (const collection of visualItemCollections) {
        if (!Object.hasOwn(next, collection))
            continue;
        const items = next[collection];
        if (!Array.isArray(items))
            throw new Error(`${collection} must be an array`);
        next[collection] = items.map((item) => migrateVisualItem(item, collection));
    }
    if (Object.hasOwn(next, "timelines")) {
        if (!Array.isArray(next.timelines))
            throw new Error("timelines must be an array");
        next.timelines = next.timelines.map(migrateDocument);
    }
    return next;
}
export const storedProjectMigrationV44ToV45 = {
    fromVersion: 44,
    toVersion: 45,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, migrateDocument);
    },
};
