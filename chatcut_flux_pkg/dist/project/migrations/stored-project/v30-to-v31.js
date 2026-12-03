function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function containsText(value, text) {
    if (typeof value === "string")
        return value.includes(text);
    if (Array.isArray(value))
        return value.some((entry) => containsText(entry, text));
    return (isRecord(value) &&
        Object.values(value).some((entry) => containsText(entry, text)));
}
export function migrateStoredChatMessageV30ToV31(resource) {
    const reply = resource.reply;
    if (!("prompt" in resource) ||
        !isRecord(reply) ||
        typeof reply.status !== "string" ||
        !reply.status.startsWith("failed:") ||
        !Array.isArray(reply.blocks))
        return resource;
    const message = reply.status.slice("failed:".length);
    // Keep status-only failure wording without changing existing error payloads.
    const blocks = message && !containsText([reply.blocks, reply.error], message)
        ? [...reply.blocks, { text: message, type: "text" }]
        : reply.blocks;
    return { ...resource, reply: { ...reply, blocks, status: "failed" } };
}
export const storedProjectMigrationV30ToV31 = {
    fromVersion: 30,
    toVersion: 31,
    migrate: async (workspace) => {
        for (const chat of await workspace.listFiles("chats")) {
            if (!chat.isDirectory)
                continue;
            const directory = `chats/${chat.name}`;
            for (const entry of await workspace.listFiles(directory)) {
                if (entry.isDirectory || !/^\d{10}\.json$/.test(entry.name))
                    continue;
                const path = `${directory}/${entry.name}`;
                {
                    const resource = await workspace.readJson(path);
                    const migrated = migrateStoredChatMessageV30ToV31(resource);
                    if (migrated !== resource)
                        await workspace.writeJson(path, migrated);
                }
            }
        }
    },
};
