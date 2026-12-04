// The format barrier stops older readers from silently dropping Item enabled state.
export const storedProjectMigrationV41ToV42 = {
    fromVersion: 41,
    toVersion: 42,
    migrate: async () => { },
};
