import { parse } from "acorn";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const builtin = "builtin:audio-effect-speech-enhance";
// Frozen v16 scalar condition grammar; historical JSON must not use current schemas.
function condition(source, properties) {
    if (source === undefined)
        return true;
    if (typeof source !== "string" || source.length > 4096)
        throw new Error("Invalid v16 condition");
    const program = parse(source, { ecmaVersion: 2022 });
    if (program.body.length !== 1 ||
        program.body[0]?.type !== "ExpressionStatement")
        throw new Error("Invalid v16 condition expression");
    const evaluate = (node, depth = 0) => {
        if (depth > 32)
            throw new Error("Condition exceeds depth limit");
        if (node.type === "Literal" || node.type === "Identifier") {
            const value = node.type === "Literal" ? node.value : properties[node.name];
            if (!["boolean", "string", "number"].includes(typeof value) ||
                (typeof value === "number" && !Number.isFinite(value)))
                throw new Error("Invalid v16 scalar condition");
            return value;
        }
        if (node.type === "UnaryExpression" && node.operator === "!") {
            const value = evaluate(node.argument, depth + 1);
            if (typeof value !== "boolean")
                throw new Error("Invalid v16 boolean condition");
            return !value;
        }
        if (node.type === "LogicalExpression") {
            const left = evaluate(node.left, depth + 1);
            const right = evaluate(node.right, depth + 1);
            if (typeof left !== "boolean" || typeof right !== "boolean")
                throw new Error("Invalid v16 boolean condition");
            if (node.operator === "&&")
                return left && right;
            if (node.operator === "||")
                return left || right;
        }
        if (node.type === "BinaryExpression" &&
            node.left.type !== "PrivateIdentifier") {
            const left = evaluate(node.left, depth + 1), right = evaluate(node.right, depth + 1);
            if (typeof left !== typeof right)
                throw new Error("Invalid v16 comparison");
            if (["==", "==="].includes(node.operator))
                return left === right;
            if (["!=", "!=="].includes(node.operator))
                return left !== right;
            if (typeof left === "number" && typeof right === "number") {
                if (node.operator === "<")
                    return left < right;
                if (node.operator === "<=")
                    return left <= right;
                if (node.operator === ">")
                    return left > right;
                if (node.operator === ">=")
                    return left >= right;
            }
        }
        throw new Error("Unsupported v16 condition");
    };
    const result = evaluate(program.body[0].expression);
    if (typeof result !== "boolean")
        throw new Error("Invalid v16 condition result");
    return result;
}
export const storedProjectMigrationV16ToV17 = {
    fromVersion: 16,
    toVersion: 17,
    migrate: async (workspace) => {
        const documents = new Map();
        const read = async (path) => {
            if (documents.has(path))
                return;
            const document = await workspace.readJson(path);
            documents.set(path, document);
            for (const key of ["timelines", "audioEffectAssets"])
                for (const entry of Array.isArray(document[key]) ? document[key] : [])
                    if (isRecord(entry) && typeof entry.resourcePath === "string")
                        await read(entry.resourcePath);
        };
        await read(workspace.projectFile);
        const visit = async (directory) => {
            for (const entry of await workspace.listFiles(directory)) {
                const path = directory + "/" + entry.name;
                if (entry.isDirectory)
                    await visit(path);
                else if (entry.name.endsWith(".json"))
                    await read(path);
            }
        };
        await visit("timelines");
        await visit("assets/audio-effect");
        const assets = new Map();
        for (const document of documents.values()) {
            if (document.type === "audio-effect" && typeof document.id === "string")
                assets.set(document.id, document);
            for (const asset of Array.isArray(document.audioEffectAssets)
                ? document.audioEffectAssets
                : [])
                if (isRecord(asset) &&
                    typeof asset.id === "string" &&
                    !asset.resourcePath)
                    assets.set(asset.id, asset);
        }
        const migrate = (document) => {
            for (const child of Array.isArray(document.timelines)
                ? document.timelines
                : [])
                if (isRecord(child) && !child.resourcePath)
                    migrate(child);
            if (!Array.isArray(document.audioEffectItems))
                return;
            const items = [
                ...(Array.isArray(document.audioItems) ? document.audioItems : []),
                ...(Array.isArray(document.videoItems) ? document.videoItems : []),
            ].filter(isRecord);
            const states = new Map();
            for (const effect of document.audioEffectItems) {
                if (!isRecord(effect))
                    continue;
                const asset = assets.get(String(effect.assetId));
                const declarations = (Array.isArray(asset?.capabilities) ? asset.capabilities : [])
                    .filter(isRecord)
                    .filter((entry) => entry.type === "speech-enhance");
                if (effect.assetId !== builtin && !declarations.length)
                    continue;
                const target = effect.target;
                if (!isRecord(target) || target.kind !== "item")
                    throw new Error("Speech Enhance migration requires an Item target");
                const item = items.find((item) => item.id === target.itemId);
                if (!item)
                    throw new Error("Speech Enhance target is missing: " + target.itemId);
                const properties = {};
                for (const property of Array.isArray(asset?.properties)
                    ? asset.properties
                    : [])
                    if (isRecord(property) && typeof property.key === "string")
                        properties[property.key] = property.defaultValue;
                Object.assign(properties, isRecord(effect.propertyOverrides) ? effect.propertyOverrides : {});
                const enabled = effect.enabled !== false &&
                    (effect.assetId === builtin ||
                        declarations.some((entry) => condition(entry.condition, properties)));
                states.set(item, (states.get(item) ?? false) || enabled);
                if (Array.isArray(effect.capabilities))
                    effect.capabilities = effect.capabilities.filter((entry) => !isRecord(entry) ||
                        !declarations.some((declaration) => declaration.id === entry.id));
            }
            for (const [item, enabled] of states) {
                const processing = isRecord(item.processing) ? item.processing : {};
                if (processing["speech-enhance"] === undefined)
                    processing["speech-enhance"] = { enabled };
                item.processing = processing;
            }
            document.audioEffectItems = document.audioEffectItems.filter((effect) => !isRecord(effect) || effect.assetId !== builtin);
        };
        for (const document of documents.values())
            migrate(document);
        for (const asset of assets.values())
            if (Array.isArray(asset.capabilities))
                asset.capabilities = asset.capabilities.filter((entry) => !isRecord(entry) || entry.type !== "speech-enhance");
        for (const [path, document] of documents)
            await workspace.writeJson(path, document);
    },
};
