import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const strokeDefaults = {
    outlineStyle: "none",
    outlineColor: "#ffffff",
    outlineWidth: 4,
    outlinePlacement: 4,
    outlineDashLength: 12,
    outlineDashGap: 8,
    outlineDashOffset: 0,
};
export function migrateMaskDocumentV21ToV22(value) {
    if (!isRecord(value))
        return value;
    const document = { ...value };
    if (Array.isArray(value.timelines))
        document.timelines = value.timelines.map(migrateMaskDocumentV21ToV22);
    if (!Array.isArray(value.pixelEffectItems))
        return document;
    document.pixelEffectItems = value.pixelEffectItems.map((item) => {
        if (!isRecord(item) ||
            item.assetId !== "builtin:effect-mask" ||
            !isRecord(item.mask))
            return item;
        const overrides = isRecord(item.propertyOverrides)
            ? { ...item.propertyOverrides }
            : {};
        let selected;
        const linearIds = new Set();
        const clean = (entry) => {
            if (!isRecord(entry) || !isRecord(entry.parameters))
                return entry;
            const prefix = `mask.${entry.id}.`;
            const style = overrides[`${prefix}outlineStyle`] ?? entry.parameters.outlineStyle;
            if (entry.enabled !== false && (style === "solid" || style === "dashed"))
                selected = entry;
            const parameters = { ...entry.parameters };
            if (entry.kind === "linear") {
                linearIds.add(String(entry.id));
                delete parameters.feather;
            }
            for (const key of Object.keys(strokeDefaults))
                delete parameters[key];
            return { ...entry, parameters };
        };
        const mask = { ...item.mask };
        if (Array.isArray(mask.nodes))
            mask.nodes = mask.nodes.map(clean);
        if (Array.isArray(mask.corrections))
            mask.corrections = mask.corrections.map(clean);
        if (selected && isRecord(selected.parameters))
            for (const [key, fallback] of Object.entries(strokeDefaults))
                overrides[key] ??=
                    overrides[`mask.${selected.id}.${key}`] ??
                        selected.parameters[key] ??
                        fallback;
        for (const key of Object.keys(overrides))
            if (/^mask\.[^.]+\.outline/.test(key) ||
                [...linearIds].some((id) => key === `mask.${id}.feather`))
                delete overrides[key];
        let animation = item.animation;
        if (isRecord(animation) && isRecord(animation.tracks)) {
            const tracks = { ...animation.tracks };
            for (const path of Object.keys(tracks)) {
                if ([...linearIds].some((id) => path === `properties.mask.${id}.feather`)) {
                    delete tracks[path];
                    continue;
                }
                const match = /^properties\.mask\.([^.]+)\.(outline\w+)$/.exec(path);
                if (!match)
                    continue;
                if (selected && match[1] === selected.id && match[2] in strokeDefaults)
                    tracks[`properties.${match[2]}`] ??= tracks[path];
                delete tracks[path];
            }
            animation = { ...animation, tracks };
        }
        return {
            ...item,
            mask,
            propertyOverrides: overrides,
            ...(animation !== undefined ? { animation } : {}),
        };
    });
    return document;
}
export const storedProjectMigrationV21ToV22 = {
    fromVersion: 21,
    toVersion: 22,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        if (!("lutAssets" in manifest))
            await workspace.writeJson(workspace.projectFile, {
                ...manifest,
                lutAssets: [],
            });
        await migrateStoredProjectMetadata(workspace, (document) => migrateMaskDocumentV21ToV22(document));
    },
};
