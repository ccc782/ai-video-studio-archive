// The format barrier stops older readers from silently dropping authored
// Track participation, primary-Track identity and Item connections.
export const storedProjectMigrationV43ToV44 = {
    fromVersion: 43,
    toVersion: 44,
    migrate: async () => { },
};
