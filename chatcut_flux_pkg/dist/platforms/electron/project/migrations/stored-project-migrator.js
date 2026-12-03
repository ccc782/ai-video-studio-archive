import { ProjectMigrationWorkspace } from "./workspace.js";
import { migrateProject } from "../../../../project/migrations/migrate-project.js";
export function migrateStoredProject(projectFile, files, onError, context) {
    return migrateProject(new ProjectMigrationWorkspace(projectFile, files, onError), context);
}
