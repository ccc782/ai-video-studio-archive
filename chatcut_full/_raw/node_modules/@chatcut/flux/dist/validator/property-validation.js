import { assetPropertiesSchema } from "../contracts/assets-schema.js";
import { flattenAssetProperties } from "../assets/properties.js";
class ScriptError extends Error {
    hint;
    constructor(message, hint) {
        super(message);
        this.hint = hint;
        this.name = "MotionGraphicValidationError";
    }
}
function normalizePropertyType(value) {
    return value === "string" ? "text" : typeof value === "string" ? value : null;
}
export function validateMotionGraphicProperties(properties) {
    if (properties == null)
        return { keys: [], normalized: null };
    return validatePropertyTree("Motion Graphic", properties, true);
}
export function validateAudioEffectPropertyDefinitions(properties) {
    return validatePropertyTree("Audio Effect", properties ?? [], false);
}
export function validateShaderProperties(properties) {
    return validateShaderPropertyDefinitions(properties).keys;
}
export function validateShaderPropertyDefinitions(properties) {
    return validatePropertyTree("Shader", properties ?? [], false);
}
function validatePropertyTree(owner, properties, aliases) {
    function normalize(value) {
        if (!Array.isArray(value))
            return value;
        return value.map((entry) => {
            if (!entry || typeof entry !== "object" || Array.isArray(entry))
                return entry;
            const record = normalizePropertyAliases(entry);
            if (aliases)
                record.type = normalizePropertyType(record.type);
            if (record.type === "group" || record.type === "toggle")
                record.properties = normalize(record.properties);
            return record;
        });
    }
    const result = assetPropertiesSchema.safeParse(normalize(properties));
    if (!result.success)
        throw new ScriptError(`${owner} properties are invalid: ${result.error.message}`);
    return {
        keys: flattenAssetProperties(result.data).map((property) => property.key),
        normalized: result.data,
    };
}
function normalizePropertyAliases(property) {
    const normalized = { ...property };
    if (!("key" in normalized) && typeof normalized.id === "string") {
        normalized.key = normalized.id;
    }
    if (!("defaultValue" in normalized) && "value" in normalized) {
        normalized.defaultValue = normalized.value;
    }
    delete normalized.id;
    delete normalized.value;
    return normalized;
}
