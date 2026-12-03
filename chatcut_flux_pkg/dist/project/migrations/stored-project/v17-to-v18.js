const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
export const storedProjectMigrationV17ToV18 = {
    fromVersion: 17,
    toVersion: 18,
    migrate: async (workspace) => {
        const visited = new Set();
        const migrateDocument = async (document) => {
            for (const key of ["audioItems", "videoItems"]) {
                const items = document[key];
                if (!Array.isArray(items))
                    continue;
                for (const item of items) {
                    if (!record(item) || !record(item.beatMarkers))
                        continue;
                    const markers = item.beatMarkers;
                    item.view = {
                        ...(record(item.view) ? item.view : {}),
                        beats: markers.mode === "all" || markers.mode === "downbeats"
                            ? markers.mode
                            : "off",
                    };
                    delete item.beatMarkers;
                }
            }
            if (Array.isArray(document.timelines))
                for (const timeline of document.timelines) {
                    if (!record(timeline))
                        continue;
                    if (typeof timeline.resourcePath === "string")
                        await migrateFile(timeline.resourcePath);
                    else
                        await migrateDocument(timeline);
                }
        };
        const migrateFile = async (path) => {
            if (visited.has(path))
                return;
            visited.add(path);
            const document = await workspace.readJson(path);
            const before = JSON.stringify(document);
            await migrateDocument(document);
            if (JSON.stringify(document) !== before)
                await workspace.writeJson(path, document);
        };
        await migrateFile(workspace.projectFile);
        const visit = async (directory) => {
            for (const entry of await workspace.listFiles(directory)) {
                const path = `${directory}/${entry.name}`;
                if (entry.isDirectory)
                    await visit(path);
                else if (entry.name.endsWith(".json"))
                    await migrateFile(path);
            }
        };
        await visit("timelines");
    },
};
