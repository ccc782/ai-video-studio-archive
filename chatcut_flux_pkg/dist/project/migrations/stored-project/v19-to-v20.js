const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const rows = (value) => Array.isArray(value) ? value.filter(record) : [];
const assetKeys = [
    "audioAssets",
    "audioEffectAssets",
    "audioTransitionAssets",
    "captionsAssets",
    "gifAssets",
    "imageAssets",
    "lutAssets",
    "motionGraphicAssets",
    "pixelEffectAssets",
    "pixelTransitionAssets",
    "svgAssets",
    "transcriptionAssets",
    "videoAssets",
];
// Codes that product behavior branches on. Any other authored reason is
// display text and keeps its wording in message.
const failureCodes = {
    no_audio: "no-audio",
    "no-audio": "no-audio",
    interrupted: "interrupted",
    cancelled: "cancelled",
    canceled: "cancelled",
    "source-unavailable": "source-unavailable",
};
function failureCode(reason) {
    return failureCodes[reason.trim().toLowerCase()] ?? "unknown";
}
export const storedProjectMigrationV19ToV20 = {
    fromVersion: 19,
    toVersion: 20,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        for (const key of assetKeys) {
            for (const entry of rows(manifest[key])) {
                const path = typeof entry.resourcePath === "string"
                    ? entry.resourcePath
                    : undefined;
                let asset = entry;
                if (path)
                    asset = await workspace.readJson(path);
                const status = asset.status;
                if (typeof status !== "string" || !status.startsWith("failed:"))
                    continue;
                const reason = status.slice("failed:".length).trim();
                asset.status = "failed";
                asset.error = {
                    code: failureCode(reason),
                    message: reason,
                    source: "asset",
                };
                if (path)
                    await workspace.writeJson(path, asset);
            }
        }
        await workspace.writeJson(workspace.projectFile, manifest);
    },
};
