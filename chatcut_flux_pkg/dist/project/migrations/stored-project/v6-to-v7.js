import posix from "path-browserify";
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function migrateStoredChatMessageV6ToV7(resource) {
    const reply = resource.reply;
    const migrated = isRecord(reply)
        ? {
            ...resource,
            reply: {
                ...reply,
                status: reply.status === undefined ? "completed" : reply.status,
                blocks: Array.isArray(reply.blocks)
                    ? reply.blocks.map((block) => isRecord(block) &&
                        block.type === "tool" &&
                        block.status === undefined
                        ? { ...block, status: "completed" }
                        : block)
                    : reply.blocks,
            },
        }
        : resource;
    return migrated;
}
export const storedProjectMigrationV6ToV7 = {
    fromVersion: 6,
    toVersion: 7,
    migrate: async (workspace) => {
        const chats = "chats";
        for (const chat of await workspace.listFiles(chats)) {
            if (!chat.isDirectory)
                continue;
            const directory = posix.join(chats, chat.name);
            for (const entry of await workspace.listFiles(directory)) {
                if (entry.isDirectory || !/^\d{10}\.json$/.test(entry.name))
                    continue;
                const path = posix.join(directory, entry.name);
                await (async () => {
                    const resource = await workspace.readJson(path);
                    // Desktop also stores host-owned display blocks in numbered entries.
                    if (!("prompt" in resource) && "block" in resource)
                        return;
                    const migrated = migrateStoredChatMessageV6ToV7(resource);
                    if (JSON.stringify(migrated) !== JSON.stringify(resource)) {
                        await workspace.writeJson(path, migrated);
                    }
                })();
            }
        }
    },
};
