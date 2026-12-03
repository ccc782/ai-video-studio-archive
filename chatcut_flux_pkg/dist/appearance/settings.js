import { defaultAppearanceSettings, currentMakeup, } from "./values.js";
export { defaultAppearanceSettings, appearanceFeatureValue, currentMakeup, } from "./values.js";
import { z } from "zod/v4";
import { APPEARANCE_FEATURES, APPEARANCE_PRESET_ONLY_FEATURES, BEAUTY_PRESETS, MAKEUP_PRESETS, } from "./catalog.js";
const unit = z.number().finite().min(0).max(1);
const percent = z.number().finite().min(0).max(100);
const point = z.tuple([unit, unit]);
const personId = z.string().regex(/^(?:-1|\d{1,8})$/);
const parameterValues = z.record(z.string().regex(/^p\d+$/), z.number().finite().min(-100).max(100));
const makeupSelection = z.object({ id: z.string(), amount: percent }).strict();
const makeupState = z
    .object({
    selected: z.record(z.string(), makeupSelection),
    disabledParts: z.array(z.string()).max(32),
})
    .strict();
export const appearanceStrokeSchema = z
    .object({
    id: z.string().min(1),
    personId,
    space: z.enum(["source", "face-uv"]).default("source"),
    tool: z.enum(["liquify", "smooth", "blemish"]),
    points: z.array(point).min(1).max(8192),
    size: percent.min(1),
    strength: percent.min(1),
    erase: z.boolean(),
})
    .strict();
export const appearanceBodyRegionSchema = z
    .object({
    id: z.string().min(1),
    tool: z.enum(["stretch", "slim", "scale"]),
    center: point,
    size: z.tuple([unit.positive(), unit.positive()]),
    rotation: z.number().finite().min(-180).max(180),
    amount: z.number().finite().min(-50).max(50),
})
    .strict();
export const appearanceSettingsSchema = z
    .object({
    mode: z.enum(["individual", "unified"]),
    groups: z.record(z.string(), z.boolean()),
    global: parameterValues,
    people: z.record(personId, parameterValues),
    skinTone: z
        .object({
        id: z.string().nullable(),
        temperature: z.number().finite().min(-50).max(50),
        amount: percent,
    })
        .strict(),
    makeup: z.record(personId, makeupState),
    preset: z.object({ id: z.string(), amount: percent }).strict().nullable(),
    manual: z
        .object({
        tool: z.enum(["liquify", "smooth", "blemish"]),
        size: percent.min(1),
        strength: percent.min(1),
        erase: z.boolean(),
        protectFeatures: z.boolean(),
        strokes: z.array(appearanceStrokeSchema).max(4096),
    })
        .strict(),
    bodyRegions: z.array(appearanceBodyRegionSchema).max(64),
})
    .strict();
export const appearanceFeatures = [
    ...APPEARANCE_FEATURES,
    ...APPEARANCE_PRESET_ONLY_FEATURES,
];
const features = new Map(appearanceFeatures.map((f) => [f.key, f]));
const makeupPresets = new Map(MAKEUP_PRESETS.map((f) => [f.id, f]));
export function readAppearanceSettings(value) {
    const parsed = appearanceSettingsSchema.safeParse(value);
    return parsed.success ? parsed.data : defaultAppearanceSettings();
}
export function appearanceFeature(key) {
    return features.get(key);
}
export function makeupPreset(id) {
    return makeupPresets.get(id);
}
function clamp(value, min, max) {
    if (!Number.isFinite(value))
        throw new Error("Appearance value must be finite");
    return Math.min(max, Math.max(min, value));
}
export function changeAppearanceValue(previous, key, value, faceId = "-1") {
    const feature = features.get(key);
    if (!feature || feature.control !== "number")
        throw new Error(`Unknown appearance control: ${key}`);
    const settings = structuredClone(previous);
    const target = feature.onlyGlobal || settings.mode === "unified" || faceId === "-1"
        ? settings.global
        : (settings.people[faceId] ??= {});
    target[key] = clamp(value, feature.min, feature.max);
    settings.preset = null;
    return settings;
}
export function resetAppearanceGroup(previous, group, faceId = "-1") {
    const settings = structuredClone(previous);
    for (const feature of appearanceFeatures) {
        if (feature.group !== group)
            continue;
        if (feature.onlyGlobal || settings.mode === "unified" || faceId === "-1")
            delete settings.global[feature.key];
        else if (settings.global[feature.key] !== undefined)
            (settings.people[faceId] ??= {})[feature.key] = feature.defaultValue;
        else
            delete settings.people[faceId]?.[feature.key];
    }
    if (group === "肤色")
        settings.skinTone = defaultAppearanceSettings().skinTone;
    if (group === "美妆")
        settings.makeup[settings.mode === "unified" ? "-1" : faceId] = {
            selected: {},
            disabledParts: [],
        };
    if (group === "手动美颜")
        settings.manual.strokes = settings.manual.strokes.filter((stroke) => faceId !== "-1" && stroke.personId !== faceId);
    if (group === "手动美体")
        settings.bodyRegions = [];
    settings.preset = null;
    return settings;
}
export function selectMakeup(previous, category, id, faceId = "-1", amount) {
    const settings = structuredClone(previous);
    const targetId = settings.mode === "unified" ? "-1" : faceId;
    const state = structuredClone(currentMakeup(settings, targetId));
    settings.makeup[targetId] = state;
    settings.groups["美妆"] = true;
    if (id === null) {
        delete state.selected[category];
        return settings;
    }
    const preset = makeupPresets.get(id);
    if (!preset || preset.category !== category)
        throw new Error(`Unknown ${category} makeup: ${id}`);
    if (category === "套装") {
        state.disabledParts = [];
        for (const [part, selection] of Object.entries(state.selected)) {
            if (part !== "套装" &&
                makeupPresets
                    .get(selection.id)
                    ?.exclusions.some((tag) => preset.exclusions.includes(tag)))
                delete state.selected[part];
        }
    }
    else {
        const suite = makeupPresets.get(state.selected["套装"]?.id ?? "");
        for (const tag of preset.exclusions)
            if (suite?.exclusions.includes(tag) && !state.disabledParts.includes(tag))
                state.disabledParts.push(tag);
    }
    state.selected[category] = {
        id,
        amount: clamp(amount ?? preset.defaultValue, 0, 100),
    };
    return settings;
}
export function applyBeautyPreset(previous, id, amount = 80, faceId = "-1") {
    if (id === null) {
        const preset = BEAUTY_PRESETS.find((entry) => entry.id === previous.preset?.id);
        let settings = structuredClone(previous);
        for (const entry of preset?.values ?? []) {
            const feature = features.get(entry.key);
            if (feature?.control === "skin-tone") {
                settings.skinTone = defaultAppearanceSettings().skinTone;
            }
            else if (feature?.control === "number") {
                settings = changeAppearanceValue(settings, feature.key, feature.defaultValue, faceId);
            }
            else {
                const makeup = makeupPresets.get(entry.key);
                if (makeup)
                    settings = selectMakeup(settings, makeup.category, null, faceId);
            }
        }
        settings.preset = null;
        return settings;
    }
    const preset = BEAUTY_PRESETS.find((entry) => entry.id === id);
    if (!preset)
        throw new Error(`Unknown beauty preset: ${id}`);
    const rate = clamp(amount, 0, 100) / 100;
    let settings = structuredClone(previous);
    for (const entry of preset.values) {
        const value = entry.min + (entry.max - entry.min) * rate;
        const feature = features.get(entry.key);
        if (feature?.control === "skin-tone") {
            settings.groups[feature.group] = true;
            settings.skinTone.id = feature.key;
            if (entry.slider === "warmth")
                settings.skinTone.temperature = value;
            else
                settings.skinTone.amount = value;
        }
        else if (feature?.control === "number") {
            settings.groups[feature.group] = true;
            settings = changeAppearanceValue(settings, feature.key, value, faceId);
        }
        else {
            const makeup = makeupPresets.get(entry.key);
            if (makeup)
                settings = selectMakeup(settings, makeup.category, makeup.id, faceId, value);
        }
    }
    settings.preset = { id, amount: rate * 100 };
    return settings;
}
