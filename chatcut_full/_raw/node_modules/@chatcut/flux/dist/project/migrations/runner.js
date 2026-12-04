import { StoredProjectMigrationError, } from "./overlay.js";
export async function runStoredProjectMigrations(workspace, migrations, targetVersion, validate, context, projectFile = workspace.projectFile) {
    const initial = await workspace.readJson(workspace.projectFile);
    const initialVersion = typeof initial.schemaVersion === "number" &&
        Number.isSafeInteger(initial.schemaVersion) &&
        initial.schemaVersion > 0
        ? initial.schemaVersion
        : 1;
    if (initial.schemaVersion !== undefined &&
        initialVersion !== initial.schemaVersion)
        throw new StoredProjectMigrationError("unsupported-project-version", `Invalid project version: ${String(initial.schemaVersion)}`, projectFile);
    if (initialVersion > targetVersion)
        throw new StoredProjectMigrationError("unsupported-project-version", `Unsupported project version ${initialVersion}`);
    let version = initialVersion;
    while (version < targetVersion) {
        const migration = migrations.find((candidate) => candidate.fromVersion === version);
        if (!migration || migration.toVersion !== version + 1)
            throw new StoredProjectMigrationError("unsupported-project-version", `No migration from version ${version}`);
        try {
            await migration.migrate(workspace, context);
        }
        catch (error) {
            throw new StoredProjectMigrationError("invalid-project", `Migration v${version} to v${migration.toVersion} failed: ${String(error)}`, error instanceof StoredProjectMigrationError ? error.path : projectFile, version, migration.toVersion, { cause: error });
        }
        const manifest = await workspace.readJson(workspace.projectFile);
        version = migration.toVersion;
        await workspace.writeJson(workspace.projectFile, {
            ...manifest,
            schemaVersion: version,
        });
    }
    const migrated = version !== initialVersion;
    await validate(workspace);
    return {
        manifest: await workspace.readJson(workspace.projectFile),
        migrated,
    };
}
