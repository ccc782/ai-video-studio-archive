/** Scalar runtime declarations; list instances are expanded separately. */
export function flattenAssetProperties(properties) {
    const result = [];
    for (const property of properties ?? []) {
        if (property.type === "list" || property.type === "data")
            continue;
        if (property.type === "group") {
            result.push(...flattenAssetProperties(property.properties));
            continue;
        }
        if (property.type === "toggle") {
            result.push({
                key: property.key,
                label: property.label,
                type: "boolean",
                defaultValue: property.defaultValue,
            });
            result.push(...flattenAssetProperties(property.properties));
            continue;
        }
        result.push(property);
    }
    return result;
}
export function getAssetPropertyReferences(properties, overrides) {
    return instantiateAssetProperties(properties, overrides).flatMap((property) => {
        if (!["image", "video", "gif", "svg", "timeline", "lut"].includes(property.type))
            return [];
        const value = overrides?.[property.key] ?? property.defaultValue;
        return typeof value === "string" && value
            ? [{ assetId: value, key: property.key, type: property.type }]
            : [];
    });
}
/** Resolve list children in their own group/property scope using stable IDs. */
export function instantiateAssetProperties(properties, values, prefix = "") {
    const result = [];
    for (const property of properties ?? []) {
        if (property.type === "group") {
            result.push(...instantiateAssetProperties(property.properties, values, prefix));
        }
        else if (property.type === "toggle") {
            result.push({
                type: "boolean",
                key: prefix + property.key,
                label: property.label,
                defaultValue: (values?.[property.key] ??
                    property.defaultValue),
            });
            result.push(...instantiateAssetProperties(property.properties, values, prefix));
        }
        else if (property.type === "list") {
            const entries = values?.[property.key] ?? property.defaultValue;
            if (!Array.isArray(entries))
                continue;
            for (const entry of entries) {
                if (!entry ||
                    typeof entry !== "object" ||
                    typeof entry.id !== "string" ||
                    !entry.properties ||
                    typeof entry.properties !== "object" ||
                    Array.isArray(entry.properties))
                    continue;
                const variant = property.variants.find((variant) => variant.kind === entry.kind);
                if (!variant)
                    continue;
                result.push(...instantiateAssetProperties(variant.properties, entry.properties, `${prefix}${property.key}.${entry.id}.`));
            }
        }
        else
            result.push({
                ...property,
                key: prefix + property.key,
                defaultValue: values?.[property.key] === undefined
                    ? property.defaultValue
                    : values[property.key],
            });
    }
    return result;
}
