import { STORED_PROJECT_MODEL_SCHEMA_VERSION } from "../contracts/values.js";
import { ProjectMigrationOverlay, StoredProjectMigrationError, } from "./migrations/overlay.js";
import { storedProjectMigrations } from "./migrations/registry.js";
import { runStoredProjectMigrations } from "./migrations/runner.js";
import { validateCurrentProject } from "./migrations/validate-current-project.js";
export { MemoryProjectMigrationStorage } from "./migrations/memory-storage.js";
export { StoredProjectMigrationError } from "./migrations/overlay.js";
/** Convert and validate complete project files; the host owns atomic publication. */
export async function migrateProjectFiles(storage, context) {
    const workspace = new ProjectMigrationOverlay(storage);
    try {
        const result = await runStoredProjectMigrations(workspace, storedProjectMigrations, STORED_PROJECT_MODEL_SCHEMA_VERSION, validateCurrentProject, context);
        await workspace.assertUnchanged();
        return { ...result, changes: workspace.changes() };
    }
    catch (error) {
        if (error instanceof StoredProjectMigrationError)
            throw error;
        throw new StoredProjectMigrationError("invalid-project", `Cannot migrate project: ${String(error)}`, storage.projectFile, undefined, undefined, { cause: error });
    }
}
