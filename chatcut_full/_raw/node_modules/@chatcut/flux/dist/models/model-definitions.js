export function modelPackageDependencies(definition, names) {
    return Object.fromEntries(Object.entries(names).map(([key, name]) => {
        const file = definition.files.find((file) => file.name === name);
        if (!file)
            throw new Error(`Unknown model file: ${definition.id}/${String(name)}`);
        return [key, { id: definition.id, version: definition.version, ...file }];
    }));
}
