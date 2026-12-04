const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Historical v7 fields: do not import current schemas or preset catalogs. */
export function migrateCaptionStyleV7ToV8(style) {
    if (!("highlightColor" in style) && !("highlightBackground" in style))
        return style;
    const { highlightColor, highlightBackground, ...rest } = style;
    const patch = {
        ...(typeof highlightColor === "string" ? { color: highlightColor } : {}),
        ...(highlightBackground !== undefined
            ? { background: highlightBackground }
            : {}),
    };
    // v7 used the same declarations for word emphasis and stacked row emphasis.
    // Copy sparse declarations to both slots without resolving inherited defaults.
    return {
        ...rest,
        activeToken: {
            ...patch,
            ...(isRecord(style.activeToken) ? style.activeToken : {}),
        },
        stackedActiveStyle: {
            ...patch,
            ...(isRecord(style.stackedActiveStyle) ? style.stackedActiveStyle : {}),
        },
    };
}
/** Only known caption-bearing positions are migrated; arbitrary metadata stays opaque. */
export function migrateCaptionDocumentV7ToV8(value) {
    if (!isRecord(value))
        return value;
    let result = value.type === "captions" ? migrateCaptionStyleV7ToV8(value) : { ...value };
    for (const key of ["captions", "captionModel"]) {
        if (isRecord(value[key]))
            result[key] = migrateCaptionDocumentV7ToV8(value[key]);
    }
    if (Array.isArray(value.timelines)) {
        result.timelines = value.timelines.map(migrateCaptionDocumentV7ToV8);
    }
    if (Array.isArray(value.tracks)) {
        result.tracks = value.tracks.map((track) => {
            if (!isRecord(track) || !Array.isArray(track.cards))
                return track;
            return {
                ...track,
                ...(isRecord(track.style)
                    ? { style: migrateCaptionStyleV7ToV8(track.style) }
                    : {}),
                cards: track.cards.map((card) => !isRecord(card)
                    ? card
                    : {
                        ...card,
                        ...(isRecord(card.style)
                            ? { style: migrateCaptionStyleV7ToV8(card.style) }
                            : {}),
                    }),
            };
        });
    }
    return result;
}
export const storedProjectMigrationV7ToV8 = {
    fromVersion: 7,
    toVersion: 8,
    migrate: async (workspace) => {
        const visited = new Set();
        const migrateFile = async (path) => {
            if (visited.has(path))
                return;
            visited.add(path);
            {
                const original = await workspace.readJson(path);
                const migrated = migrateCaptionDocumentV7ToV8(original);
                if (JSON.stringify(original) !== JSON.stringify(migrated))
                    await workspace.writeJson(path, migrated);
                await migrateCaptionReferences(original);
            }
        };
        const migrateCaptionReferences = async (document) => {
            const captions = document.captions;
            if (isRecord(captions) && typeof captions.captionModelPath === "string")
                await migrateFile(captions.captionModelPath);
            if (Array.isArray(document.timelines)) {
                for (const timeline of document.timelines) {
                    if (!isRecord(timeline))
                        continue;
                    if (typeof timeline.resourcePath === "string")
                        await migrateFile(timeline.resourcePath);
                    else
                        await migrateCaptionReferences(timeline);
                }
            }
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
        // Include orphaned versioned resources, without traversing chats or media metadata.
        await visit("timelines");
        await visit("captions");
    },
};
