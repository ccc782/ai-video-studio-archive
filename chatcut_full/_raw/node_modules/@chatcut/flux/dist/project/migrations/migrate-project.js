import { STORED_PROJECT_MODEL_SCHEMA_VERSION } from "../../contracts/index.js";
import { storedProjectMigrations } from "./registry.js";
import { runStoredProjectMigrations } from "./runner.js";
import { validateCurrentProject } from "./validate-current-project.js";
import { StoredProjectMigrationError, } from "./overlay.js";
export async function migrateProject(workspace, context) {
    const projectFile = workspace.resolvePath(workspace.projectFile);
    try {
        const result = await runStoredProjectMigrations(workspace, storedProjectMigrations, STORED_PROJECT_MODEL_SCHEMA_VERSION, validateCurrentProject, context, projectFile);
        return {
            filesToPublish: workspace.changes().map((change) => ({
                ...change,
                path: workspace.resolvePath(change.path),
            })),
            manifest: result.manifest,
            migrated: result.migrated,
            workspace,
            readJson: (path) => workspace.readJson(workspace.relativePath(path)),
            readText: (path) => workspace.readText(workspace.relativePath(path)),
        };
    }
    catch (error) {
        workspace.log(error instanceof StoredProjectMigrationError
            ? (error.path ?? projectFile)
            : projectFile, error);
        if (error instanceof StoredProjectMigrationError)
            throw error;
        throw new StoredProjectMigrationError("invalid-project", `Cannot migrate project: ${String(error)}`, projectFile, undefined, undefined, { cause: error });
    }
}
