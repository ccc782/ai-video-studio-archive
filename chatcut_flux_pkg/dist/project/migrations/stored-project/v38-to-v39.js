import { readStoredProjectMetadata } from "../../stored-project-metadata.js";
import { migrateStoredChatMessageV30ToV31 } from "./v30-to-v31.js";
import { migrateColorPropertiesV34 } from "./v34-to-v35.js";
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const visualCollections = [
    "videoItems",
    "imageItems",
    "gifItems",
    "svgItems",
    "textItems",
    "solidItems",
    "motionGraphicItems",
    "timelineItems",
];
export function migrateColorLayoutV38ToV39(value) {
    if (!record(value))
        return value;
    const next = { ...value };
    for (const property of visualCollections) {
        const items = next[property];
        if (!Array.isArray(items))
            continue;
        next[property] = items.map((item) => {
            if (!record(item) ||
                !record(item.colorGrade) ||
                !Object.hasOwn(item.colorGrade, "input"))
                return item;
            return {
                ...item,
                colorGrade: migrateColorPropertiesV34(item.colorGrade),
            };
        });
    }
    if (Array.isArray(next.timelines))
        next.timelines = next.timelines.map(migrateColorLayoutV38ToV39);
    return next;
}
export function migrateMediaInfoV38ToV39(value) {
    if (!record(value))
        return value;
    const migrateAsset = (asset) => {
        if (!record(asset) || !record(asset.mediaInfo))
            return asset;
        const info = asset.mediaInfo;
        if (typeof info.containerFormat !== "string" ||
            typeof info.videoCodec !== "string" ||
            typeof info.frameRate !== "number" ||
            !Number.isFinite(info.frameRate))
            return asset;
        const required = [
            "audioChannels",
            "audioCodec",
            "audioSampleRate",
            "audioStreamEndTimestamp",
            "audioStreamStartTimestamp",
            "videoStreamEndTimestamp",
            "hasAlpha",
        ];
        if (required.every((key) => Object.hasOwn(info, key)))
            return asset;
        // Old source-probe caches omitted unknown fields; re-probe rather than inventing stream facts.
        const next = { ...asset };
        delete next.mediaInfo;
        return next;
    };
    if (value.type === "video" || value.type === "audio")
        return migrateAsset(value);
    const next = { ...value };
    for (const key of ["videoAssets", "audioAssets"])
        if (Array.isArray(next[key]))
            next[key] = next[key].map(migrateAsset);
    return next;
}
export const storedProjectMigrationV38ToV39 = {
    fromVersion: 38,
    toVersion: 39,
    migrate: async (workspace) => {
        const originals = new Map();
        for (const [path, document] of await readStoredProjectMetadata(workspace)) {
            const next = migrateMediaInfoV38ToV39(migrateColorLayoutV38ToV39(document));
            if (JSON.stringify(next) === JSON.stringify(document))
                continue;
            originals.set(path, (await workspace.readOriginalBytes(path)) ??
                (await workspace.readBytes(path)));
            await workspace.writeJson(path, next);
        }
        for (const chat of await workspace.listFiles("chats")) {
            if (!chat.isDirectory)
                continue;
            const directory = `chats/${chat.name}`;
            for (const entry of await workspace.listFiles(directory)) {
                if (entry.isDirectory || !/^\d{10}\.json$/.test(entry.name))
                    continue;
                const path = `${directory}/${entry.name}`;
                const message = await workspace.readJson(path);
                const next = migrateStoredChatMessageV30ToV31(message);
                if (next === message)
                    continue;
                originals.set(path, (await workspace.readOriginalBytes(path)) ??
                    (await workspace.readBytes(path)));
                await workspace.writeJson(path, next);
            }
        }
        if (!originals.size)
            return;
        if (!originals.has(workspace.projectFile))
            originals.set(workspace.projectFile, (await workspace.readOriginalBytes(workspace.projectFile)) ??
                (await workspace.readBytes(workspace.projectFile)));
        for (const [path, bytes] of originals)
            await workspace.writeBytes(`.project-migrations/v38-to-v39/${path}`, bytes);
    },
};
