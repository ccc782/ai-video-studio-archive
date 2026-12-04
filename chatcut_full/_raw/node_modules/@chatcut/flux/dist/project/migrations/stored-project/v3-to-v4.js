import posix from "path-browserify";
export function migrateStoredResourceV3ToV4(resource, resourceFile) {
    if (resource.type !== "motion-graphic" &&
        resource.type !== "pixel-effect" &&
        resource.type !== "pixel-transition" &&
        resource.type !== "audio-effect") {
        return { resource };
    }
    if (typeof resource.path === "string" &&
        resource.code === undefined &&
        resource.html === undefined)
        return { resource };
    const extension = resource.type === "motion-graphic"
        ? resource.runtime === "html"
            ? ".ts"
            : ".jsx"
        : resource.type === "audio-effect"
            ? ".js"
            : ".ts";
    const resourceExtension = posix.extname(resourceFile);
    const stem = resourceExtension
        ? posix.basename(resourceFile, resourceExtension)
        : posix.basename(resourceFile);
    const sourceFile = posix.join(posix.dirname(resourceFile), `${stem}${extension}`);
    const path = sourceFile;
    const sourceCode = typeof resource.code === "string" ? resource.code : "";
    const code = resource.runtime === "html" && typeof resource.html === "string"
        ? `export const html = ${JSON.stringify(resource.html)};\n${sourceCode}`
        : sourceCode;
    const migrated = { ...resource, path };
    delete migrated.code;
    delete migrated.html;
    return {
        generatedTextFile: { path: sourceFile, text: code },
        resource: migrated,
    };
}
async function migrateStoredProjectV3ToV4(workspace) {
    const manifest = await workspace.readJson(workspace.projectFile);
    for (const property of [
        "audioEffectAssets",
        "pixelEffectAssets",
        "pixelTransitionAssets",
        "audioTransitionAssets",
    ]) {
        const references = manifest[property];
        if (!Array.isArray(references))
            continue;
        manifest[property] = references.filter((reference) => typeof reference !== "object" ||
            reference === null ||
            typeof reference.id !== "string" ||
            !String(reference.id).startsWith("builtin:"));
    }
    await workspace.writeJson(workspace.projectFile, manifest);
    for (const property of [
        "motionGraphicAssets",
        "pixelEffectAssets",
        "pixelTransitionAssets",
        "audioEffectAssets",
    ]) {
        await workspace.migrateReferencedJson(property, async (resource, resourceFile) => {
            const result = migrateStoredResourceV3ToV4(resource, resourceFile);
            if (result.generatedTextFile) {
                const generated = result.generatedTextFile;
                if ((await workspace.exists(generated.path)) &&
                    (await workspace.readText(generated.path)) !== generated.text)
                    throw new Error(`Generated source conflicts with existing file: ${generated.path}`);
                await workspace.writeText(result.generatedTextFile.path, result.generatedTextFile.text);
            }
            return result.resource;
        });
    }
}
export const storedProjectMigrationV3ToV4 = {
    fromVersion: 3,
    migrate: migrateStoredProjectV3ToV4,
    toVersion: 4,
};
