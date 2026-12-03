import { encodeResourceId } from "../../resource-filename.js";
import { StoredProjectMigrationError } from "../overlay.js";
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
export const storedProjectMigrationV32ToV33 = {
    fromVersion: 32,
    toVersion: 33,
    migrate: async (workspace) => {
        const visited = new Set();
        const owners = new Set();
        const originals = new Map();
        const retain = async (path) => {
            if (originals.has(path))
                return;
            const bytes = await workspace.readBytes(path);
            originals.set(path, bytes);
        };
        const migrateTimeline = async (timeline) => {
            if (!Object.hasOwn(timeline, "captionTracks"))
                return timeline;
            const { captionTracks, ...stored } = timeline;
            if (!Array.isArray(captionTracks) || captionTracks.length > 256)
                throw new StoredProjectMigrationError("invalid-project", "Invalid caption track collection");
            const settings = record(timeline.captionSettings)
                ? timeline.captionSettings
                : {};
            if (!settings.id) {
                if (captionTracks.length)
                    throw new StoredProjectMigrationError("invalid-project", "Caption presentation settings are missing");
                return {
                    ...stored,
                    captionSettings: { enabled: settings.enabled !== false },
                };
            }
            if (typeof timeline.id !== "string" || typeof settings.id !== "string")
                throw new StoredProjectMigrationError("invalid-project", "Invalid caption resource identity");
            const ids = new Set();
            let itemCount = 0;
            const tracks = captionTracks.map((value) => {
                if (!record(value) ||
                    typeof value.id !== "string" ||
                    ids.has(value.id) ||
                    !Array.isArray(value.items))
                    throw new StoredProjectMigrationError("invalid-project", "Invalid or duplicate caption track");
                ids.add(value.id);
                const { items, ...track } = value;
                const cardIds = new Set();
                const cards = items.map((item) => {
                    if (!record(item) ||
                        typeof item.id !== "string" ||
                        cardIds.has(item.id) ||
                        item.trackId !== track.id)
                        throw new StoredProjectMigrationError("invalid-project", "Invalid caption item ownership");
                    if (++itemCount > 20_000)
                        throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds 20000 items");
                    cardIds.add(item.id);
                    return item;
                });
                return { ...track, cards };
            });
            const path = `captions/${encodeResourceId(timeline.id)}/${encodeResourceId(settings.id)}.json`;
            if (owners.has(path) || (await workspace.exists(path)))
                throw new StoredProjectMigrationError("file-conflict", "Caption resource already exists", path);
            owners.add(path);
            await workspace.writeJson(path, { tracks });
            return {
                ...stored,
                captionSettings: { ...settings, captionModelPath: path },
            };
        };
        const migrateFile = async (path) => {
            if (visited.has(path))
                return;
            visited.add(path);
            if (visited.size > 1024)
                throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds 1024 timeline files");
            await retain(path);
            const original = await workspace.readJson(path);
            let next = original;
            if (Array.isArray(original.timelines)) {
                const timelines = [];
                for (const value of original.timelines) {
                    if (record(value) && typeof value.resourcePath === "string") {
                        await migrateFile(value.resourcePath);
                        timelines.push(value);
                    }
                    else
                        timelines.push(record(value) ? await migrateTimeline(value) : value);
                }
                next = { ...next, timelines };
            }
            if (Object.hasOwn(next, "captionTracks"))
                next = await migrateTimeline(next);
            if (JSON.stringify(next) !== JSON.stringify(original))
                await workspace.writeJson(path, next);
        };
        await migrateFile(workspace.projectFile);
        let directories = 0;
        const visit = async (directory, depth = 0) => {
            if (++directories > 1024 || depth > 64)
                throw new StoredProjectMigrationError("invalid-project", "Caption migration exceeds directory limits");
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
        let recoveryDirectory = "v32-to-v33";
        for (let generation = 2; recoveryEntries.has(recoveryDirectory); generation++)
            recoveryDirectory = `v32-to-v33-${generation}`;
        for (const [path, bytes] of originals)
            await workspace.writeBytes(`.project-migrations/${recoveryDirectory}/${path}`, bytes);
    },
};
