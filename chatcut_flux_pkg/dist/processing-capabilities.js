import { processingConfigurationSchema } from "./contracts/processing-configuration-schema.js";
import { processingCapabilitySupportsConsumer, isProcessingCapabilityContextId, } from "./contracts/processing-capabilities.js";
import { parse } from "acorn";
export function declaresCapability(declarations, capabilityType) {
    return (declarations?.some((declaration) => declaration.type === capabilityType) ??
        false);
}
export class CapabilityValidationError extends Error {
}
/** Conditions are data expressions, never executable JavaScript. */
function parseCondition(source) {
    if (!source.trim() || source.length > 4096)
        throw new CapabilityValidationError("Invalid capability condition length");
    const program = (() => {
        try {
            return parse(source, { ecmaVersion: 2022 });
        }
        catch (error) {
            if (!(error instanceof SyntaxError))
                throw error;
            throw new CapabilityValidationError(error.message);
        }
    })();
    if (program.body.length !== 1 ||
        program.body[0]?.type !== "ExpressionStatement")
        throw new CapabilityValidationError("Capability condition must be one expression");
    const expression = program.body[0].expression;
    const properties = new Set();
    const visit = (node, depth) => {
        if (depth > 32)
            throw new CapabilityValidationError("Capability condition is too deeply nested");
        switch (node.type) {
            case "Identifier":
                properties.add(node.name);
                return;
            case "Literal":
                if (["boolean", "string", "number"].includes(typeof node.value) &&
                    (typeof node.value !== "number" || Number.isFinite(node.value)))
                    return;
                break;
            case "UnaryExpression":
                if (node.operator === "!") {
                    visit(node.argument, depth + 1);
                    return;
                }
                break;
            case "LogicalExpression":
                if (node.operator === "&&" || node.operator === "||") {
                    visit(node.left, depth + 1);
                    visit(node.right, depth + 1);
                    return;
                }
                break;
            case "BinaryExpression":
                if (["===", "!==", "==", "!=", "<", "<=", ">", ">="].includes(node.operator) &&
                    node.left.type !== "PrivateIdentifier") {
                    visit(node.left, depth + 1);
                    visit(node.right, depth + 1);
                    return;
                }
        }
        throw new CapabilityValidationError(`Unsupported capability condition syntax: ${node.type}`);
    };
    visit(expression, 0);
    return { expression, properties };
}
function evaluate(node, values) {
    if (node.type === "Literal")
        return node.value;
    if (node.type === "Identifier") {
        const value = values.get(node.name);
        if (!["boolean", "number", "string"].includes(typeof value) ||
            (typeof value === "number" && !Number.isFinite(value)))
            throw new CapabilityValidationError(`Condition requires a scalar property: ${node.name}`);
        return value;
    }
    if (node.type === "UnaryExpression") {
        const value = evaluate(node.argument, values);
        if (typeof value !== "boolean")
            throw new CapabilityValidationError("Condition ! requires a boolean");
        return !value;
    }
    if (node.type === "LogicalExpression") {
        const left = evaluate(node.left, values), right = evaluate(node.right, values);
        if (typeof left !== "boolean" || typeof right !== "boolean")
            throw new CapabilityValidationError("Condition logical operators require booleans");
        return node.operator === "&&" ? left && right : left || right;
    }
    if (node.type === "BinaryExpression" &&
        node.left.type !== "PrivateIdentifier") {
        const left = evaluate(node.left, values), right = evaluate(node.right, values);
        if (typeof left !== typeof right)
            throw new CapabilityValidationError("Condition comparisons require matching types");
        switch (node.operator) {
            case "==":
            case "===":
                return left === right;
            case "!=":
            case "!==":
                return left !== right;
        }
        if (typeof left !== "number" || typeof right !== "number")
            throw new CapabilityValidationError("Condition ordering requires numbers");
        switch (node.operator) {
            case "<":
                return left < right;
            case "<=":
                return left <= right;
            case ">":
                return left > right;
            case ">=":
                return left >= right;
        }
    }
    throw new CapabilityValidationError("Invalid capability condition");
}
function resolveCapabilities(consumer, asset, instance, options = {}) {
    const declarations = asset.capabilities ?? [];
    validateDeclarations(declarations);
    validateItems(declarations, instance.capabilities ?? []);
    return declarations.map((entry) => {
        if (!processingCapabilitySupportsConsumer(entry.type, consumer))
            throw new CapabilityValidationError(`Unsupported processing capability for ${consumer}: ${entry.type}`);
        const item = instance.capabilities?.find((item) => item.id === entry.id);
        const enabled = options.condition
            ? options.condition(entry)
            : conditionEnabled(entry.condition, asset.properties, instance.propertyOverrides, instance.animation);
        const { id: _id, trackId, ...parameters } = item ?? { id: entry.id };
        const definedParameters = Object.fromEntries(Object.entries(parameters).filter(([, value]) => value !== undefined));
        const configuration = processingConfigurationSchema.safeParse({
            [entry.type]: definedParameters,
        });
        if (!configuration.success)
            throw new CapabilityValidationError(`Invalid ${entry.type} configuration for ${entry.id}: ${configuration.error.message}`);
        return {
            ...definedParameters,
            id: entry.id,
            type: entry.type,
            trackId,
            enabled,
        };
    });
}
export function resolveAudioCapabilities(asset, effect) {
    return resolveCapabilities("audio-effect", asset, effect);
}
export function resolveMotionGraphicCapabilities(asset, item) {
    return resolveCapabilities("motion-graphic", asset, item);
}
function validateDeclarations(declarations) {
    const ids = new Set();
    if (declarations.length > 64)
        throw new CapabilityValidationError("Too many capability declarations");
    for (const entry of declarations) {
        if (!isProcessingCapabilityContextId(entry.id) || ids.has(entry.id))
            throw new CapabilityValidationError("Invalid or duplicate capability ID: " + entry.id);
        ids.add(entry.id);
    }
}
function validateItems(declarations, items) {
    const ids = new Set();
    for (const item of items) {
        if (ids.has(item.id) || !declarations.some((entry) => entry.id === item.id))
            throw new CapabilityValidationError("Unknown or duplicate capability item: " + item.id);
        ids.add(item.id);
    }
}
function propertyDefaults(properties, values = new Map()) {
    for (const property of properties ?? []) {
        if (property.type === "group") {
            propertyDefaults(property.properties, values);
            continue;
        }
        if (property.type !== "data" && property.type !== "list")
            values.set(property.key, property.defaultValue);
        if (property.type === "toggle")
            propertyDefaults(property.properties, values);
    }
    return values;
}
export function capabilityConditionsUseProperties(declarations, keys) {
    return declarations.some(({ condition, list }) => list
        ? [...keys].some((key) => key === list.key || key.startsWith(`${list.key}.`))
        : condition !== undefined &&
            [...parseCondition(condition).properties].some((key) => keys.has(key)));
}
function conditionEnabled(condition, properties, overrides, animation) {
    if (condition === undefined)
        return true;
    const values = propertyDefaults(properties);
    const parsed = parseCondition(condition);
    for (const key of parsed.properties)
        if (overrides && Object.hasOwn(overrides, key) && values.has(key))
            values.set(key, overrides[key]);
    for (const key of parsed.properties) {
        if (!values.has(key))
            throw new CapabilityValidationError("Unknown capability condition property: " + key);
        if (animation?.tracks["properties." + key])
            throw new CapabilityValidationError("Capability condition property cannot be animated: " + key);
    }
    const result = evaluate(parsed.expression, values);
    if (typeof result !== "boolean")
        throw new CapabilityValidationError("Capability condition must return a boolean");
    return result;
}
export function pixelCapabilityDeclarations(asset) {
    if ("processingCapabilities" in asset)
        throw new CapabilityValidationError("Pixel capability declarations require v16 format");
    const declarations = asset.capabilities ?? [];
    validateDeclarations(declarations);
    for (const entry of declarations)
        if (!processingCapabilitySupportsConsumer(entry.type, "pixel-effect"))
            throw new CapabilityValidationError("Unknown pixel capability: " + entry.type);
    return declarations;
}
export function resolvePixelCapabilities(asset, effect = {}) {
    if ("processing" in effect)
        throw new CapabilityValidationError("Pixel capability items require v16 format");
    const declarations = pixelCapabilityDeclarations(asset);
    return resolveCapabilities("pixel-effect", { ...asset, capabilities: declarations }, effect, {
        condition: (entry) => {
            const declaration = declarations.find((candidate) => candidate.id === entry.id);
            return declaration.list
                ? listConditionEnabled(declaration, asset, effect)
                : conditionEnabled(entry.condition, asset.properties, effect.propertyOverrides, effect.animation);
        },
    });
}
function listConditionEnabled(entry, asset, effect) {
    const find = (properties) => {
        for (const property of properties) {
            if (property.type === "list" && property.key === entry.list.key)
                return property;
            if (property.type === "group" || property.type === "toggle") {
                const found = find(property.properties);
                if (found)
                    return found;
            }
        }
    };
    const property = find(asset.properties ?? []);
    const variant = property?.variants.find((variant) => variant.kind === entry.list.kind);
    if (!property || !variant)
        throw new CapabilityValidationError("Unknown capability list or variant: " + entry.list.key);
    const values = effect.propertyOverrides?.[property.key] ?? property.defaultValue;
    if (!Array.isArray(values))
        throw new CapabilityValidationError("Capability list value must be an array");
    // Validate the condition even when the list is empty.
    conditionEnabled(entry.condition, variant.properties, undefined);
    let enabled = false;
    const ids = new Set();
    for (const value of values) {
        if (!value ||
            typeof value !== "object" ||
            typeof value.id !== "string" ||
            !/^[A-Za-z0-9_-]+$/.test(value.id) ||
            ids.has(value.id) ||
            !property.variants.some((v) => v.kind === value.kind) ||
            !value.properties ||
            typeof value.properties !== "object" ||
            Array.isArray(value.properties))
            throw new CapabilityValidationError("Invalid capability list entry");
        ids.add(value.id);
        if (value.kind !== variant.kind)
            continue;
        const prefix = `${property.key}.${value.id}.`;
        const overrides = { ...value.properties };
        for (const [key, value] of Object.entries(effect.propertyOverrides ?? {}))
            if (key.startsWith(prefix))
                overrides[key.slice(prefix.length)] = value;
        const tracks = Object.fromEntries(Object.entries(effect.animation?.tracks ?? {})
            .filter(([key]) => key.startsWith(`properties.${prefix}`))
            .map(([key, value]) => [
            key.slice(`properties.${prefix}`.length),
            value,
        ]));
        const animation = {
            tracks: Object.fromEntries(Object.entries(tracks).map(([key, value]) => [
                `properties.${key}`,
                value,
            ])),
        };
        enabled =
            conditionEnabled(entry.condition, variant.properties, overrides, animation) || enabled;
    }
    return enabled;
}
