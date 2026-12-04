export class ProjectFileConflictError extends Error {
    code = "project-file-conflict";
    path;
    constructor(path) {
        super(`Project file changed outside this session: ${path}. Reload the Project before saving.`);
        this.name = "ProjectFileConflictError";
        this.path = path;
    }
}
