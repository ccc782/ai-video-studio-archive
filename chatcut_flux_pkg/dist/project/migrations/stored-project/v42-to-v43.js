import { encodeResourceId } from "../../resource-filename.js";
import { normalizeResourceReferencePath } from "../../resource-reference.js";
import { readStoredProjectMetadata } from "../../stored-project-metadata.js";
import { StoredProjectMigrationError } from "../overlay.js";
import posix from "path-browserify";
// These are the v42 manifest collections and their frozen v42 loading rules.
// Generic resources used the manifest record as an overlay. File,
// transcription and translation resources only used it to verify identity.
const collections = [
    assetCollection("audioAssets", "assets/audio", "overlay"),
    assetCollection("audioEffectAssets", "assets/audio-effect", "overlay"),
    assetCollection("audioTransitionAssets", "assets/audio-transition", "overlay"),
    assetCollection("captionsAssets", "assets/captions", "overlay"),
    assetCollection("fileAssets", "assets/file", "strict-identity"),
    assetCollection("gifAssets", "assets/gif", "overlay"),
    assetCollection("imageAssets", "assets/image", "overlay"),
    assetCollection("lutAssets", "assets/lut", "overlay"),
    assetCollection("motionGraphicAssets", "assets/motion-graphic", "overlay"),
    assetCollection("pixelEffectAssets", "assets/pixel-effect", "overlay"),
    assetCollection("pixelTransitionAssets", "assets/pixel-transition", "overlay"),
    assetCollection("svgAssets", "assets/svg", "overlay"),
    assetCollection("videoAssets", "assets/video", "overlay"),
    {
        property: "timelines",
        directory: "timelines",
        domain: "timeline",
        identityKey: "id",
        referenceKind: "path",
        semantics: "overlay",
    },
    {
        property: "transcriptionAssets",
        directory: "assets/transcription",
        domain: "transcription",
        identityKey: "assetId",
        referenceKind: "transcription",
        semantics: "strict-identity",
    },
    {
        property: "translationAssets",
        directory: "translation",
        domain: "translation",
        identityKey: "id",
        referenceKind: "path",
        semantics: "strict-identity",
    },
];
function assetCollection(property, directory, semantics) {
    return {
        property,
        directory,
        domain: "asset",
        identityKey: "id",
        referenceKind: "asset",
        semantics,
    };
}
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonemptyString = (value) => typeof value === "string" && value.length > 0 ? value : undefined;
const mediaTypes = new Set(["audio", "gif", "image", "svg", "video"]);
const collectionMediaTypes = new Map([
    ["audioAssets", "audio"],
    ["gifAssets", "gif"],
    ["imageAssets", "image"],
    ["svgAssets", "svg"],
    ["videoAssets", "video"],
]);
const pixelEffectRuntimes = new Set(["web", "lut", "html", "remotion"]);
const pixelTransitionRuntimes = new Set(["web", "html", "remotion"]);
const status = (value) => value === "failed" || value === "pending" ? value : undefined;
function positiveNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? value
        : 1;
}
// v42 admitted the legacy `filename` spelling at the validation boundary. v43
// stores only `fileName`, so the compatibility rule lives in this step.
function canonicalizeMediaFilename(resource) {
    if (!mediaTypes.has(String(resource.type)))
        return resource;
    const filename = resource.filename;
    const fileName = resource.fileName;
    if (filename !== undefined && fileName !== undefined && filename !== fileName)
        throw new StoredProjectMigrationError("invalid-project", "Media filename conflicts with fileName");
    if (filename === undefined)
        return resource;
    const { filename: _filename, ...canonical } = resource;
    return { ...canonical, fileName: fileName ?? filename };
}
function canonicalizeMediaResource(resource, type) {
    const canonical = canonicalizeMediaFilename({ ...resource, type });
    const id = nonemptyString(canonical.id);
    const path = nonemptyString(canonical.path) ?? "";
    const fileName = canonical.fileName ?? nonemptyString(path)?.split(/[\\/]/).at(-1) ?? id;
    const next = { ...canonical, fileName, path, type };
    if (status(resource.status))
        next.status = resource.status;
    else
        delete next.status;
    if (type === "gif" ||
        type === "image" ||
        type === "svg" ||
        type === "video") {
        next.height = positiveNumber(resource.height);
        next.width = positiveNumber(resource.width);
    }
    if (type === "video")
        next.hasAudio = resource.hasAudio === true;
    return next;
}
function canonicalizeMotionGraphic(resource) {
    const id = nonemptyString(resource.id);
    const runtime = resource.runtime;
    if (runtime !== "html" && runtime !== "remotion")
        throw new StoredProjectMigrationError("invalid-project", "Invalid Motion Graphic runtime");
    const { filename, ...canonical } = resource;
    const next = {
        ...canonical,
        description: nonemptyString(resource.description) ?? "",
        fileName: nonemptyString(filename) ?? nonemptyString(resource.fileName) ?? id,
        height: positiveNumber(resource.height),
        name: nonemptyString(resource.name) ?? id,
        properties: Array.isArray(resource.properties) ? resource.properties : null,
        runtime,
        type: "motion-graphic",
        width: positiveNumber(resource.width),
    };
    if (status(resource.status))
        next.status = resource.status;
    else
        delete next.status;
    return next;
}
function canonicalizePixelResource(resource, type) {
    const id = nonemptyString(resource.id);
    const runtime = record(resource.runtime) ? resource.runtime.kind : undefined;
    const acceptedRuntimes = type === "pixel-effect" ? pixelEffectRuntimes : pixelTransitionRuntimes;
    const next = {
        ...resource,
        description: nonemptyString(resource.description) ?? "",
        name: nonemptyString(resource.name) ?? id,
        properties: Array.isArray(resource.properties) ? resource.properties : null,
        type,
    };
    if (acceptedRuntimes.has(String(runtime)))
        next.runtime = { kind: runtime };
    else
        delete next.runtime;
    if (status(resource.status))
        next.status = resource.status;
    else
        delete next.status;
    return next;
}
function canonicalizeResource(resource) {
    if (mediaTypes.has(String(resource.type)))
        return canonicalizeMediaResource(resource, String(resource.type));
    if (resource.type === "motion-graphic")
        return canonicalizeMotionGraphic(resource);
    if (resource.type === "pixel-effect")
        return canonicalizePixelResource(resource, "pixel-effect");
    if (resource.type === "pixel-transition")
        return canonicalizePixelResource(resource, "pixel-transition");
    return resource;
}
function canonicalizeCollectionResource(resource, collection) {
    const mediaType = collectionMediaTypes.get(collection.property);
    if (mediaType)
        return canonicalizeMediaResource(resource, mediaType);
    if (collection.property === "motionGraphicAssets")
        return canonicalizeMotionGraphic(resource);
    if (collection.property === "pixelEffectAssets")
        return canonicalizePixelResource(resource, "pixel-effect");
    if (collection.property === "pixelTransitionAssets")
        return canonicalizePixelResource(resource, "pixel-transition");
    if (collection.property === "captionsAssets" && resource.type === undefined)
        return { ...resource, type: "captions" };
    return resource;
}
function canonicalizeAt(path, resource, collection) {
    try {
        return collection
            ? canonicalizeCollectionResource(resource, collection)
            : canonicalizeResource(resource);
    }
    catch (error) {
        throw new StoredProjectMigrationError("invalid-project", `Cannot canonicalize ${path}: ${String(error)}`, path, undefined, undefined, { cause: error });
    }
}
function overlayContent(reference, collection) {
    const content = { ...reference };
    delete content.resourcePath;
    if (collection.referenceKind === "asset") {
        delete content.folderId;
        delete content.hidden;
        delete content.origin;
        delete content.sortOrder;
        // `name` remains intentionally: v42 used it both for organization and as
        // an overlay on resource kinds whose content owns a name.
    }
    return content;
}
function migratedReference(entry, resourcePath) {
    if (entry.collection.referenceKind === "path")
        return { resourcePath };
    if (entry.collection.referenceKind === "transcription") {
        return Object.hasOwn(entry.reference, "statKey")
            ? { resourcePath, statKey: entry.reference.statKey }
            : { resourcePath };
    }
    const next = { resourcePath };
    for (const key of ["folderId", "hidden", "origin", "name", "sortOrder"])
        if (Object.hasOwn(entry.reference, key))
            next[key] = entry.reference[key];
    return next;
}
function canonicalDestination(entry) {
    return normalizeResourceReferencePath(`${entry.collection.directory}/${encodeResourceId(entry.identity)}.json`);
}
async function availableDestination(entry, workspace, reserved) {
    const encodedId = encodeResourceId(entry.identity);
    const sourceDirectory = posix.dirname(entry.sourcePath);
    const directories = [
        entry.collection.directory,
        ...(sourceDirectory === "." ? [""] : [sourceDirectory]),
    ].filter((directory, index, values) => values.indexOf(directory) === index);
    for (const directory of directories) {
        for (let generation = 1;; generation++) {
            const suffix = generation === 1 ? "" : `-${generation}`;
            const name = `${encodedId}${suffix}.json`;
            const path = normalizeResourceReferencePath(directory ? `${directory}/${name}` : name);
            try {
                if (!reserved.has(path) && !(await workspace.exists(path))) {
                    reserved.add(path);
                    return path;
                }
            }
            catch (error) {
                if (directory === directories.at(-1))
                    throw error;
                break;
            }
        }
    }
    throw new Error("No resource destination directory is available");
}
async function recoveryDirectory(workspace) {
    const rootEntries = await workspace.listFiles();
    const migrationRoot = rootEntries.find((entry) => entry.name === ".project-migrations");
    if (migrationRoot && !migrationRoot.isDirectory) {
        const names = new Set(rootEntries.map((entry) => entry.name));
        let name = ".project-migrations-v42-to-v43";
        for (let generation = 2; names.has(name); generation++)
            name = `.project-migrations-v42-to-v43-${generation}`;
        return name;
    }
    const entries = new Set((await workspace.listFiles(".project-migrations")).map((entry) => entry.name));
    let name = "v42-to-v43";
    for (let generation = 2; entries.has(name); generation++)
        name = `v42-to-v43-${generation}`;
    return `.project-migrations/${name}`;
}
export const storedProjectMigrationV42ToV43 = {
    fromVersion: 42,
    toVersion: 43,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        const originals = new Map();
        const retain = async (path) => {
            if (originals.has(path))
                return;
            originals.set(path, (await workspace.readOriginalBytes(path)) ??
                (await workspace.readBytes(path)));
        };
        await retain(workspace.projectFile);
        const references = [];
        const logicalIdentities = new Map();
        const sourceRecords = new Map();
        const readSource = async (path) => {
            const cached = sourceRecords.get(path);
            if (cached)
                return cached;
            const source = await workspace.readJson(path);
            sourceRecords.set(path, source);
            return source;
        };
        for (const collection of collections) {
            const values = manifest[collection.property];
            if (!Array.isArray(values))
                continue;
            for (const value of values) {
                if (!record(value) || typeof value.resourcePath !== "string")
                    continue;
                const sourcePath = normalizeResourceReferencePath(value.resourcePath);
                const identity = nonemptyString(value[collection.identityKey]) ??
                    (collection.semantics === "overlay"
                        ? nonemptyString((await readSource(sourcePath))[collection.identityKey])
                        : undefined);
                if (!identity)
                    throw new StoredProjectMigrationError("invalid-project", `Referenced ${collection.property} resource has no recoverable identity`, sourcePath);
                const owner = logicalIdentities.get(`${collection.domain}:${identity}`);
                if (owner)
                    throw new StoredProjectMigrationError("invalid-project", `Duplicate ${collection.domain} identity ${identity}`, owner);
                logicalIdentities.set(`${collection.domain}:${identity}`, sourcePath);
                references.push({
                    collection,
                    identity,
                    reference: value,
                    sourcePath,
                });
            }
        }
        const referencesBySource = new Map();
        for (const reference of references) {
            const group = referencesBySource.get(reference.sourcePath) ?? [];
            group.push(reference);
            referencesBySource.set(reference.sourcePath, group);
        }
        const migratedReferences = new Map();
        const generatedPaths = new Set();
        for (const [sourcePath, sourceReferences] of referencesBySource) {
            const source = await readSource(sourcePath);
            for (const entry of sourceReferences)
                if (entry.collection.semantics === "strict-identity" &&
                    entry.identity !==
                        nonemptyString(source[entry.collection.identityKey]))
                    throw new StoredProjectMigrationError("invalid-project", `${entry.collection.property} identity does not match its resource`, sourcePath);
            const keeper = sourceReferences.find((entry) => entry.collection.semantics === "strict-identity") ??
                sourceReferences.find((entry) => entry.identity ===
                    nonemptyString(source[entry.collection.identityKey])) ??
                sourceReferences.find((entry) => canonicalDestination(entry) === sourcePath) ??
                sourceReferences[0];
            for (const entry of sourceReferences) {
                const destination = entry === keeper
                    ? sourcePath
                    : await availableDestination(entry, workspace, generatedPaths);
                const effective = canonicalizeAt(sourcePath, entry.collection.semantics === "overlay"
                    ? {
                        ...source,
                        ...overlayContent(entry.reference, entry.collection),
                    }
                    : source, entry.collection);
                if (destination === sourcePath) {
                    if (JSON.stringify(effective) !== JSON.stringify(source)) {
                        await retain(sourcePath);
                        await workspace.writeJson(sourcePath, effective);
                    }
                }
                else
                    await workspace.writeJson(destination, effective);
                migratedReferences.set(entry.reference, migratedReference(entry, destination));
            }
        }
        const migratedManifest = { ...manifest };
        for (const collection of collections) {
            const values = manifest[collection.property];
            if (!Array.isArray(values))
                continue;
            migratedManifest[collection.property] = values.map((value) => {
                if (!record(value))
                    return value;
                const migrated = migratedReferences.get(value);
                if (migrated)
                    return migrated;
                if (nonemptyString(value.id)?.startsWith("builtin:") &&
                    [
                        "audioEffectAssets",
                        "audioTransitionAssets",
                        "pixelEffectAssets",
                        "pixelTransitionAssets",
                    ].includes(collection.property))
                    return value;
                return canonicalizeAt(workspace.projectFile, value, collection);
            });
        }
        await workspace.writeJson(workspace.projectFile, migratedManifest);
        // v42's filename spelling was also legal in unreferenced metadata. The
        // shared traversal deliberately excludes source packages and media bytes.
        for (const [path, document] of await readStoredProjectMetadata(workspace)) {
            if (path === workspace.projectFile)
                continue;
            const next = canonicalizeAt(path, document);
            if (JSON.stringify(next) === JSON.stringify(document))
                continue;
            await retain(path);
            await workspace.writeJson(path, next);
        }
        const recoveryRoot = await recoveryDirectory(workspace);
        for (const [path, bytes] of originals)
            await workspace.writeBytes(`${recoveryRoot}/${path}`, bytes);
    },
};
