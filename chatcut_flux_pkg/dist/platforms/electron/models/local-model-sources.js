import { readFileSync } from "node:fs";
import path from "node:path";
export function localModelSources(manifestPath) {
    const sources = new Map();
    const addresses = new Set();
    const address = (definition) => JSON.stringify([definition.id, definition.name]);
    const key = (definition) => JSON.stringify([
        definition.id,
        definition.version,
        definition.name,
        definition.sha256,
    ]);
    if (!manifestPath)
        return () => undefined;
    const file = path.resolve(manifestPath);
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
        throw new TypeError("Invalid local model manifest");
    const record = manifest;
    if (record.version !== 1 ||
        !record.models ||
        typeof record.models !== "object" ||
        Array.isArray(record.models))
        throw new TypeError("Local model manifest requires version 1 and model records");
    const entries = [
        ...Object.values(record.models),
        ...Object.entries(record)
            .filter(([name]) => name !== "models" && name !== "version")
            .map(([, value]) => value),
    ];
    for (const entry of entries) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry))
            throw new TypeError("Invalid local model source");
        const value = entry;
        if (typeof value.id !== "string" ||
            !value.id ||
            typeof value.version !== "string" ||
            !value.version ||
            typeof value.name !== "string" ||
            !value.name ||
            typeof value.bytes !== "number" ||
            !Number.isSafeInteger(value.bytes) ||
            value.bytes <= 0 ||
            typeof value.sha256 !== "string" ||
            !/^[0-9a-f]{64}$/.test(value.sha256) ||
            typeof value.path !== "string" ||
            !value.path)
            throw new TypeError(`Invalid local model identity or path: ${String(value.id)}`);
        const definition = {
            id: value.id,
            version: value.version,
            name: value.name,
            bytes: value.bytes,
            sha256: value.sha256,
        };
        const source = path.resolve(path.dirname(file), value.path);
        const identity = key(definition);
        const existing = sources.get(identity);
        if (existing &&
            (existing.path !== source ||
                existing.definition.bytes !== definition.bytes))
            throw new TypeError(`Conflicting local model sources: ${definition.id}`);
        sources.set(identity, { definition, path: source });
        addresses.add(address(definition));
    }
    return (definition) => {
        const source = sources.get(key(definition));
        if (source && source.definition.bytes === definition.bytes)
            return source.path;
        if (addresses.has(address(definition)))
            throw new TypeError(`Local model identity does not match the model requirement: ${definition.id}`);
        return undefined;
    };
}
