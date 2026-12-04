const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const rows = (value) => Array.isArray(value) ? value.filter(record) : [];
// Video assets carried an import-time estimate named hasAudioTrack. The probe
// result is now the single authoritative hasAudio field.
const videoAssetKeys = ["videoAssets"];
export const storedProjectMigrationV20ToV21 = {
    fromVersion: 20,
    toVersion: 21,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        for (const key of videoAssetKeys) {
            for (const entry of rows(manifest[key])) {
                const path = typeof entry.resourcePath === "string"
                    ? entry.resourcePath
                    : undefined;
                let asset = entry;
                if (path)
                    asset = await workspace.readJson(path);
                if (!("hasAudioTrack" in asset))
                    continue;
                const value = asset.hasAudioTrack;
                delete asset.hasAudioTrack;
                asset.hasAudio = value === true;
                if (path)
                    await workspace.writeJson(path, asset);
            }
        }
        await workspace.writeJson(workspace.projectFile, manifest);
    },
};
