import { migrateKeyframeInterpolationV23ToV24 } from "./v23-to-v24.js";
import { StoredProjectMigrationError } from "../overlay.js";
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
export function migrateCaptionTimelineV31ToV32(timeline, model) {
    if (Object.hasOwn(timeline, "captionTracks")) {
        const settings = record(timeline.captionSettings)
            ? timeline.captionSettings
            : {};
        if (!Object.hasOwn(timeline, "captionsEnabled") &&
            typeof settings.enabled === "boolean")
            return timeline;
        const { captionsEnabled, ...rest } = timeline;
        return {
            ...rest,
            captionSettings: {
                ...settings,
                enabled: typeof settings.enabled === "boolean"
                    ? settings.enabled
                    : typeof captionsEnabled === "boolean"
                        ? captionsEnabled
                        : settings.preset !== "none",
            },
        };
    }
    const { captions, ...rest } = timeline;
    if (!record(captions))
        return { ...rest, captionTracks: [], captionSettings: { enabled: true } };
    if (!model || !Array.isArray(model.tracks))
        throw new StoredProjectMigrationError("invalid-project", "Caption migration requires the complete saved caption model");
    const { captionModelPath: _path, captionModel: _model, ...settings } = captions;
    const nonStyle = new Set([
        "id",
        "assetId",
        "type",
        "blendingMode",
        "colorGrade",
        "height",
        "left",
        "top",
        "width",
        "rotation",
        "opacity",
    ]);
    const defaults = Object.fromEntries(Object.entries(settings).filter(([key]) => !nonStyle.has(key)));
    const trackIds = new Set();
    let itemCount = 0;
    const captionTracks = model.tracks.map((track) => {
        if (!record(track) ||
            typeof track.id !== "string" ||
            !Array.isArray(track.cards) ||
            trackIds.has(track.id))
            throw new StoredProjectMigrationError("invalid-project", "Caption migration found an invalid or duplicate track");
        trackIds.add(track.id);
        const { cards, ...properties } = track;
        const style = { ...defaults, ...(record(track.style) ? track.style : {}) };
        for (const slot of ["token", "activeToken", "stackedActiveStyle"])
            if (record(defaults[slot]) ||
                (record(track.style) && record(track.style[slot])))
                style[slot] = {
                    ...(record(defaults[slot]) ? defaults[slot] : {}),
                    ...(record(track.style) && record(track.style[slot])
                        ? track.style[slot]
                        : {}),
                };
        const itemIds = new Set();
        return {
            ...properties,
            ...(typeof track.sourceTrackId === "string" && cards.length
                ? {
                    migrationBaseline: {
                        version: 1,
                        requiresRebase: true,
                        inputFingerprint: "",
                        wordCount: 0,
                        assetIds: [],
                    },
                }
                : {}),
            ...Object.fromEntries(["height", "left", "top", "width"].flatMap((key) => properties[key] === undefined && settings[key] !== undefined
                ? [[key, settings[key]]]
                : [])),
            style,
            items: cards.map((card) => {
                if (!record(card) ||
                    typeof card.id !== "string" ||
                    itemIds.has(card.id) ||
                    !Array.isArray(card.tokens) ||
                    !Number.isSafeInteger(card.start) ||
                    !Number.isSafeInteger(card.end) ||
                    Number(card.end) < Number(card.start))
                    throw new StoredProjectMigrationError("invalid-project", "Caption migration found an invalid or duplicate item");
                itemIds.add(card.id);
                if (++itemCount > 20_000)
                    throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds 20000 items");
                return { ...card, trackId: track.id };
            }),
        };
    });
    if (captionTracks.length > 256)
        throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds 256 tracks");
    return {
        ...rest,
        captionTracks,
        captionSettings: { ...settings, enabled: settings.preset !== "none" },
    };
}
export const storedProjectMigrationV31ToV32 = {
    fromVersion: 31,
    toVersion: 32,
    migrate: async (workspace, context) => {
        const originals = new Map();
        const retain = async (path) => {
            if (originals.has(path))
                return;
            const bytes = await workspace.readBytes(path);
            originals.set(path, (await workspace.readOriginalBytes(path)) ?? bytes);
        };
        const visited = new Set();
        const migrateFile = async (path) => {
            if (visited.has(path))
                return;
            visited.add(path);
            if (visited.size > 1024)
                throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds 1024 timeline files");
            await retain(path);
            const original = await workspace.readJson(path);
            const source = migrateKeyframeInterpolationV23ToV24(original);
            let next = source;
            if (Array.isArray(source.timelines)) {
                const timelines = [];
                for (const value of source.timelines) {
                    if (record(value) && typeof value.resourcePath === "string") {
                        await migrateFile(value.resourcePath);
                        timelines.push(value);
                    }
                    else if (record(value))
                        timelines.push(await migrateTimeline(value));
                    else
                        timelines.push(value);
                }
                next = { ...next, timelines };
            }
            if (typeof source.id === "string" &&
                (Object.hasOwn(source, "captions") || Array.isArray(source.tracks)))
                next = await migrateTimeline(next);
            if (JSON.stringify(next) !== JSON.stringify(original)) {
                await retain(path);
                await workspace.writeJson(path, next);
            }
        };
        const migrateTimeline = async (timeline) => {
            const captions = timeline.captions;
            let model = null;
            if (record(captions)) {
                if (record(captions.captionModel))
                    model = captions.captionModel;
                else if (typeof captions.captionModelPath === "string") {
                    const path = captions.captionModelPath.replace(/^(\.\/)+/, "");
                    await retain(path);
                    if (/\.(srt|vtt|ttml)$/i.test(path)) {
                        if (!context?.parseCaptionModel)
                            throw new StoredProjectMigrationError("invalid-project", "Caption migration requires a subtitle reader", path);
                        model = context.parseCaptionModel(await workspace.readText(path), path);
                    }
                    else
                        model = await workspace.readJson(path);
                }
            }
            return migrateCaptionTimelineV31ToV32(timeline, model);
        };
        await retain(workspace.projectFile);
        await migrateFile(workspace.projectFile);
        let visitedDirectories = 0;
        const visit = async (directory, depth = 0) => {
            if (++visitedDirectories > 1024 || depth > 64)
                throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds timeline directory limits");
            for (const entry of await workspace.listFiles(directory)) {
                const path = `${directory}/${entry.name}`;
                if (entry.isDirectory)
                    await visit(path, depth + 1);
                else if (entry.name.endsWith(".json"))
                    await migrateFile(path);
            }
        };
        await visit("timelines");
        const recoveryEntries = new Set((await workspace.listFiles(".project-migrations")).map((entry) => entry.name));
        let recoveryDirectory = "v31-to-v32";
        for (let generation = 2; recoveryEntries.has(recoveryDirectory); generation++)
            recoveryDirectory = `v31-to-v32-${generation}`;
        for (const [path, bytes] of originals)
            await workspace.writeBytes(`.project-migrations/${recoveryDirectory}/${path}`, bytes);
    },
};
