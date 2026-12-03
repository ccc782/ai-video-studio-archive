export function migrateStoredResourceV2ToV3(resource) {
    if (resource.type !== "audio" &&
        resource.type !== "image" &&
        resource.type !== "video") {
        return resource;
    }
    const migrated = { ...resource };
    delete migrated.contentSha256;
    return migrated;
}
async function migrateStoredProjectV2ToV3(workspace) {
    for (const property of ["audioAssets", "imageAssets", "videoAssets"]) {
        await workspace.migrateReferencedJson(property, (resource) => migrateStoredResourceV2ToV3(resource));
    }
}
export const storedProjectMigrationV2ToV3 = {
    fromVersion: 2,
    migrate: migrateStoredProjectV2ToV3,
    toVersion: 3,
};
