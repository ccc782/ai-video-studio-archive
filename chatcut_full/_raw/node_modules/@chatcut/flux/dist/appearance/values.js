function clamp(value, min, max) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
export function defaultAppearanceSettings() {
    return {
        mode: "individual",
        groups: {},
        global: {},
        people: {},
        skinTone: { id: null, temperature: 0, amount: 60 },
        makeup: {},
        preset: null,
        manual: {
            tool: "liquify",
            size: 20,
            strength: 50,
            erase: false,
            protectFeatures: false,
            strokes: [],
        },
        bodyRegions: [],
    };
}
export function appearanceFeatureValue(settings, feature, faceId = "-1", includeDisabled = false) {
    if (!includeDisabled && !settings.groups[feature.group])
        return 0;
    const value = feature.onlyGlobal || settings.mode === "unified"
        ? settings.global[feature.key]
        : (settings.people[faceId]?.[feature.key] ??
            settings.global[feature.key]);
    return clamp(value ?? feature.defaultValue, feature.min, feature.max);
}
export function currentMakeup(settings, faceId = "-1") {
    return (settings.makeup[settings.mode === "unified" ? "-1" : faceId] ??
        settings.makeup["-1"] ?? { selected: {}, disabledParts: [] });
}
