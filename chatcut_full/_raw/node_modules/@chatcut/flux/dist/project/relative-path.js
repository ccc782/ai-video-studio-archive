/** Checks path segments with both separators, regardless of the host platform. */
export function isProjectRelativePath(path) {
    if (path.includes("\0") || /^(?:[\\/]|[A-Za-z]:)/.test(path))
        return false;
    let depth = 0;
    for (const segment of path.split(/[\\/]/)) {
        if (segment === "" || segment === ".")
            continue;
        depth += segment === ".." ? -1 : 1;
        if (depth < 0)
            return false;
    }
    return depth > 0;
}
