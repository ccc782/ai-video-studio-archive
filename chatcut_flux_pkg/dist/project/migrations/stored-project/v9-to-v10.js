import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// Frozen v9 capability names; migration must not depend on current catalogs.
const capabilities = [
    "color-descriptor",
    "camera-motion",
    "face-tracking",
    "object-tracking",
    "portrait-matte",
    "smart-object-matte",
    "super-resolution",
];
export function migrateProcessingDocumentV9ToV10(value) {
    if (!isRecord(value))
        return value;
    const document = { ...value };
    if (Array.isArray(value.timelines))
        document.timelines = value.timelines.map(migrateProcessingDocumentV9ToV10);
    if (!Array.isArray(value.pixelEffectItems))
        return document;
    document.pixelEffectItems = value.pixelEffectItems.map((item) => {
        if (!isRecord(item))
            return item;
        const { processingTrackId, ...effect } = item;
        const processing = isRecord(item.processing)
            ? { ...item.processing }
            : {};
        if (typeof processingTrackId === "string" && processingTrackId) {
            for (const capability of capabilities) {
                processing[capability] = {
                    trackId: processingTrackId,
                    ...(isRecord(processing[capability]) ? processing[capability] : {}),
                };
            }
        }
        const properties = isRecord(item.propertyOverrides)
            ? { ...item.propertyOverrides }
            : {};
        if ("trackingTimestampUs" in properties) {
            processing["object-tracking"] = {
                ...(isRecord(processing["object-tracking"])
                    ? processing["object-tracking"]
                    : {}),
                selection: {
                    contentSha256: properties.trackingContentSha256,
                    videoStreamId: properties.trackingVideoStreamId,
                    timestamp: properties.trackingTimestampUs,
                    rect: {
                        x: properties.trackingX,
                        y: properties.trackingY,
                        width: properties.trackingWidth,
                        height: properties.trackingHeight,
                    },
                },
            };
            for (const key of [
                "trackingContentSha256",
                "trackingVideoStreamId",
                "trackingTimestampUs",
                "trackingX",
                "trackingY",
                "trackingWidth",
                "trackingHeight",
            ])
                delete properties[key];
        }
        if ("targetSelected" in properties || "selectionId" in properties) {
            if (properties.targetSelected === true) {
                processing["smart-object-matte"] = {
                    ...(isRecord(processing["smart-object-matte"])
                        ? processing["smart-object-matte"]
                        : {}),
                    selection: {
                        id: properties.selectionId,
                        itemId: properties.selectionItemId,
                        assetId: properties.selectionAssetId,
                        contentSha256: properties.selectionContentSha256,
                        sourceIn: properties.selectionSourceInUs,
                        timestamp: properties.promptTimestampUs,
                        point: { x: properties.promptX, y: properties.promptY },
                    },
                };
            }
            for (const key of [
                "targetSelected",
                "selectionId",
                "selectionItemId",
                "selectionAssetId",
                "selectionContentSha256",
                "selectionSourceInUs",
                "promptTimestampUs",
                "promptX",
                "promptY",
            ])
                delete properties[key];
        }
        if (Object.keys(processing).length)
            effect.processing = processing;
        if (isRecord(item.propertyOverrides))
            effect.propertyOverrides = properties;
        return effect;
    });
    return document;
}
export const storedProjectMigrationV9ToV10 = {
    fromVersion: 9,
    toVersion: 10,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateProcessingDocumentV9ToV10(document));
    },
};
