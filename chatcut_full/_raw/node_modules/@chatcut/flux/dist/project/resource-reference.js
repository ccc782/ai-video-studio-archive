import posix from "path-browserify";
import { isProjectRelativePath } from "./relative-path.js";
import { projectPath, StoredProjectMigrationError, } from "./migrations/overlay.js";
/** Resolve one metadata locator to its unique project-relative spelling. */
export function normalizeResourceReferencePath(path) {
    if (!isProjectRelativePath(path))
        throw new StoredProjectMigrationError("invalid-path", `Invalid project resource path: ${path}`, path);
    const normalized = posix.normalize(path.replaceAll("\\", "/"));
    if (normalized.split("/").some((part) => part.startsWith(".project-")) ||
        normalized.startsWith("chats/"))
        throw new StoredProjectMigrationError("invalid-path", `Resource reference points outside project metadata: ${path}`, path);
    return projectPath(normalized);
}
