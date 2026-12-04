import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { toByteArray } from "base64-js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// The old null/empty selection bypassed grading. Materialize its identity LUT.
const IDENTITY_CUBE = "LUT_1D_SIZE 2\n0 0 0\n1 1 1\n";
function propertyList(value) {
    if (!Array.isArray(value))
        return [];
    return value
        .filter(isRecord)
        .flatMap((property) => property.type === "group"
        ? propertyList(property.properties)
        : [property]);
}
function withoutLutProperty(value, key) {
    if (!Array.isArray(value))
        return value;
    return value
        .filter((property) => !isRecord(property) || property.key !== key)
        .map((property) => isRecord(property) && property.type === "group"
        ? {
            ...property,
            properties: withoutLutProperty(property.properties, key),
        }
        : property);
}
async function materializeLut(workspace, value) {
    let text;
    if (value === null || value === "")
        text = IDENTITY_CUBE;
    else if (typeof value !== "string")
        throw new Error("Legacy LUT value must be a string or null");
    else if (value.startsWith("data:")) {
        const comma = value.indexOf(",");
        if (comma < 0)
            throw new Error("Legacy LUT data URL has no payload");
        const payload = value.slice(comma + 1);
        text = value.slice(0, comma).endsWith(";base64")
            ? new TextDecoder("utf-8", { fatal: true }).decode(legacyBase64(payload))
            : decodeURIComponent(payload);
    }
    else {
        // Referenced project-local LUTs already have the native representation.
        await workspace.readBytes(value);
        return value;
    }
    const hash = bytesToHex(sha256(utf8ToBytes(text)));
    const path = `assets/pixel-effect/lut-v9/${hash}.cube`;
    if (await workspace.exists(path)) {
        if ((await workspace.readText(path)) !== text)
            throw new Error(`Migrated LUT file conflicts with ${path}`);
    }
    else
        await workspace.writeText(path, text);
    return path;
}
function timelines(document) {
    return [
        document,
        ...(Array.isArray(document.timelines)
            ? document.timelines
                .filter(isRecord)
                .filter((value) => !value.resourcePath)
            : []),
    ];
}
export const storedProjectMigrationV8ToV9 = {
    fromVersion: 8,
    toVersion: 9,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        const assetPaths = new Set();
        const timelinePaths = new Set([workspace.projectFile]);
        for (const [key, paths] of [
            ["pixelEffectAssets", assetPaths],
            ["timelines", timelinePaths],
        ]) {
            for (const ref of Array.isArray(manifest[key]) ? manifest[key] : [])
                if (isRecord(ref) && typeof ref.resourcePath === "string")
                    paths.add(ref.resourcePath);
        }
        const visit = async (directory, paths) => {
            for (const entry of await workspace.listFiles(directory)) {
                const path = `${directory}/${entry.name}`;
                if (entry.isDirectory)
                    await visit(path, paths);
                else if (entry.name.endsWith(".json"))
                    paths.add(path);
            }
        };
        await visit("assets/pixel-effect", assetPaths);
        await visit("timelines", timelinePaths);
        for (const assetPath of assetPaths) {
            // Keep the asset, all of its item overrides, and any generated resources atomic.
            await (async () => {
                const asset = await workspace.readJson(assetPath);
                if (asset.type !== "pixel-effect" || typeof asset.id !== "string")
                    return;
                const properties = propertyList(asset.properties);
                const declaration = properties.find((property) => property.type === "lut") ??
                    properties.find((property) => property.key === "lut" && property.type === "text");
                if (!declaration || typeof declaration.key !== "string")
                    return;
                const runtime = isRecord(asset.runtime)
                    ? asset.runtime.kind
                    : undefined;
                if (declaration.type !== "lut" && runtime !== "lut") {
                    // Cloud import previously renamed the declaration but retained the old processor.
                    if (typeof asset.path !== "string" ||
                        !(await workspace.readText(asset.path)).includes("extends LutEffectProcessorBase"))
                        return;
                }
                const key = declaration.key;
                const defaultPath = await materializeLut(workspace, declaration.defaultValue);
                const migrated = {
                    ...asset,
                    path: defaultPath,
                    runtime: { kind: "lut" },
                    properties: withoutLutProperty(asset.properties, key),
                };
                const intensity = properties.find((property) => property.key === "intensity")?.defaultValue;
                const addedReferences = [];
                const variants = new Map([[defaultPath, asset.id]]);
                const currentManifest = await workspace.readJson(workspace.projectFile);
                const references = Array.isArray(currentManifest.pixelEffectAssets)
                    ? currentManifest.pixelEffectAssets
                    : [];
                const reference = references.find((ref) => isRecord(ref) && ref.id === asset.id);
                for (const timelinePath of timelinePaths) {
                    const document = await workspace.readJson(timelinePath);
                    let changed = false;
                    for (const timeline of timelines(document)) {
                        if (!Array.isArray(timeline.pixelEffectItems))
                            continue;
                        for (const item of timeline.pixelEffectItems) {
                            if (!isRecord(item) || item.assetId !== asset.id)
                                continue;
                            const overrides = isRecord(item.propertyOverrides)
                                ? { ...item.propertyOverrides }
                                : {};
                            if (Object.hasOwn(overrides, key)) {
                                const path = await materializeLut(workspace, overrides[key]);
                                let id = variants.get(path);
                                if (!id) {
                                    id = `${asset.id}:lut-v9:${bytesToHex(sha256(utf8ToBytes(path))).slice(0, 16)}`;
                                    if (references.some((ref) => isRecord(ref) && ref.id === id))
                                        throw new Error(`Migrated LUT asset conflicts with ${id}`);
                                    const resourcePath = `assets/pixel-effect/lut-v9/${bytesToHex(sha256(utf8ToBytes(id)))}.json`;
                                    if (await workspace.exists(resourcePath))
                                        throw new Error(`Migrated LUT asset conflicts with ${resourcePath}`);
                                    await workspace.writeJson(resourcePath, {
                                        ...migrated,
                                        id,
                                        path,
                                    });
                                    addedReferences.push({
                                        ...(isRecord(reference) ? reference : {}),
                                        id,
                                        resourcePath,
                                    });
                                    variants.set(path, id);
                                }
                                item.assetId = id;
                                delete overrides[key];
                            }
                            if (overrides.intensity === undefined &&
                                typeof intensity === "number")
                                overrides.intensity = intensity;
                            item.propertyOverrides = overrides;
                            changed = true;
                        }
                    }
                    if (changed)
                        await workspace.writeJson(timelinePath, document);
                }
                await workspace.writeJson(assetPath, migrated);
                if (addedReferences.length) {
                    const updated = await workspace.readJson(workspace.projectFile);
                    await workspace.writeJson(workspace.projectFile, {
                        ...updated,
                        pixelEffectAssets: [...references, ...addedReferences],
                    });
                }
            })();
        }
    },
};
function legacyBase64(payload) {
    const text = payload
        .split("=", 1)[0]
        .replace(/[^A-Za-z0-9+/_-]/g, "")
        .replaceAll("-", "+")
        .replaceAll("_", "/");
    const complete = text.length % 4 === 1 ? text.slice(0, -1) : text;
    return toByteArray(complete.padEnd(Math.ceil(complete.length / 4) * 4, "="));
}
