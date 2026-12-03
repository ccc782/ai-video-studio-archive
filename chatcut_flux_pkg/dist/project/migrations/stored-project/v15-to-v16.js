const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// Frozen v15 context IDs preserve existing processor code.
const names = {
    "color-descriptor": "sourceColor",
    "camera-motion": "cameraMotion",
    "face-tracking": "faceTracking",
    "object-tracking": "objectTracking",
    "portrait-matte": "portraitMatte",
    "depth-matte": "depthMatte",
    "smart-object-matte": "smartObjectMatte",
    "speech-enhance": "speechEnhance",
};
const builtins = {
    "builtin:effect-mask": [
        "portrait-matte",
        "smart-object-matte",
        "depth-matte",
    ],
    "builtin:pixel-effect-color": ["color-descriptor"],
    "builtin:effect-video-stabilization": ["camera-motion"],
    "builtin:effect-face-tracking-zoom": ["face-tracking"],
    "builtin:effect-ai-portrait-matte": ["portrait-matte"],
    "builtin:effect-ai-smart-object-matte": ["smart-object-matte"],
};
export const storedProjectMigrationV15ToV16 = {
    fromVersion: 15,
    toVersion: 16,
    migrate: async (workspace) => {
        const documents = new Map();
        const read = async (path) => {
            if (documents.has(path))
                return;
            const document = await workspace.readJson(path);
            documents.set(path, document);
            for (const key of ["pixelEffectAssets", "audioEffectAssets", "timelines"])
                for (const entry of Array.isArray(document[key]) ? document[key] : [])
                    if (isRecord(entry) && typeof entry.resourcePath === "string")
                        await read(entry.resourcePath);
        };
        await read(workspace.projectFile);
        const visit = async (directory) => {
            for (const entry of await workspace.listFiles(directory)) {
                const path = directory + "/" + entry.name;
                if (entry.isDirectory)
                    await visit(path);
                else if (entry.name.endsWith(".json"))
                    await read(path);
            }
        };
        await visit("assets/pixel-effect");
        await visit("assets/audio-effect");
        await visit("timelines");
        const declarations = new Map(Object.entries(builtins).map(([id, types]) => [
            id,
            types.map((type) => ({ id: names[type], type })),
        ]));
        const migrateAsset = (asset) => {
            if (typeof asset.id !== "string")
                return;
            if (asset.processingCapabilities !== undefined &&
                !Array.isArray(asset.processingCapabilities))
                throw new Error("Invalid v15 capability declarations: " + asset.id);
            if (Array.isArray(asset.processingCapabilities)) {
                if (asset.capabilities !== undefined)
                    throw new Error("Mixed capability formats: " + asset.id);
                asset.capabilities = asset.processingCapabilities.map((type) => {
                    if (typeof type !== "string" || !names[type])
                        throw new Error("Unknown v15 capability: " + String(type));
                    return { id: names[type], type };
                });
            }
            delete asset.processingCapabilities;
            if (Array.isArray(asset.capabilities))
                declarations.set(asset.id, asset.capabilities);
            else if (!declarations.has(asset.id))
                declarations.set(asset.id, []);
        };
        for (const document of documents.values()) {
            if (document.type === "pixel-effect" || document.type === "audio-effect")
                migrateAsset(document);
            for (const key of ["pixelEffectAssets", "audioEffectAssets"])
                if (Array.isArray(document[key]))
                    for (const asset of document[key])
                        if (isRecord(asset) && !asset.resourcePath)
                            migrateAsset(asset);
        }
        const migrateTimeline = (document) => {
            if (Array.isArray(document.timelines))
                for (const timeline of document.timelines)
                    if (isRecord(timeline) && !timeline.resourcePath)
                        migrateTimeline(timeline);
            if (!Array.isArray(document.pixelEffectItems))
                return;
            for (const effect of document.pixelEffectItems) {
                if (!isRecord(effect) || !isRecord(effect.processing))
                    continue;
                if (effect.capabilities !== undefined)
                    throw new Error("Mixed capability configurations: " + effect.id);
                const declared = declarations.get(String(effect.assetId));
                if (!declared && !String(effect.assetId).startsWith("builtin:"))
                    throw new Error("Missing capability declaration for " + effect.assetId);
                effect.capabilities = (declared ?? []).flatMap(({ id, type }) => isRecord(effect.processing) && isRecord(effect.processing[type])
                    ? [{ ...effect.processing[type], id }]
                    : []);
                delete effect.processing;
            }
        };
        for (const [path, document] of documents) {
            migrateTimeline(document);
            await workspace.writeJson(path, document);
        }
    },
};
