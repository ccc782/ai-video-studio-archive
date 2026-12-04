export function projectFileError(error) {
    const seen = new WeakMap();
    const pending = [];
    let nextReferenceId = 0;
    const serialize = (value) => {
        const fields = typeof value === "object" && value !== null
            ? value
            : {};
        const previous = seen.get(fields);
        if (previous) {
            previous.referenceId ??= nextReferenceId++;
            return { reference: previous.referenceId };
        }
        const target = {
            name: typeof fields.name === "string" ? fields.name : "UnknownError",
            message: typeof fields.message === "string" ? fields.message : String(value),
            ...(typeof fields.stack === "string" ? { stack: fields.stack } : {}),
            ...(typeof fields.code === "string" ? { code: fields.code } : {}),
            ...(typeof fields.errno === "number" ? { errno: fields.errno } : {}),
            ...(typeof fields.syscall === "string"
                ? { syscall: fields.syscall }
                : {}),
            ...(typeof fields.path === "string" ? { path: fields.path } : {}),
            ...(typeof fields.dest === "string" ? { destination: fields.dest } : {}),
        };
        seen.set(fields, target);
        pending.push({ fields, target });
        return target;
    };
    const result = serialize(error);
    while (pending.length) {
        const { fields, target } = pending.pop();
        if (fields.cause !== undefined)
            target.cause = serialize(fields.cause);
        if (Array.isArray(fields.errors))
            target.errors = fields.errors.map(serialize);
    }
    return result;
}
