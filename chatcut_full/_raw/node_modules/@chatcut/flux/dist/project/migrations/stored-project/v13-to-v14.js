export const storedProjectMigrationV13ToV14 = {
    fromVersion: 13,
    toVersion: 14,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        await workspace.writeJson(workspace.projectFile, {
            ...manifest,
            lutAssets: [],
        });
    },
};
