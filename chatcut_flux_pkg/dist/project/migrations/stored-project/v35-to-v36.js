import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const records = (value) => Array.isArray(value) ? value.filter(isRecord) : [];
// Frozen defaults from the v35 built-in controls.
const defaultSettings = {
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
const legacyControls = new Map([
    ["builtin:effect-video-stabilization", { kind: "stabilization", rank: 0 }],
    ["builtin:effect-beauty", { kind: "beauty", rank: 1 }],
    ["builtin:effect-body-shape", { kind: "body", rank: 2 }],
]);
function migrateDocument(value) {
    if (Array.isArray(value))
        return value.map((entry) => migrateDocument(entry));
    if (!isRecord(value))
        return value;
    const next = value;
    if (Array.isArray(next.pixelEffectItems)) {
        const effects = records(next.pixelEffectItems);
        const items = ["videoItems", "imageItems", "gifItems"].flatMap((key) => records(next[key]));
        const removed = new Set();
        const ordered = effects
            .slice()
            .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0) ||
            String(a.id).localeCompare(String(b.id)));
        for (const effect of ordered) {
            const legacy = legacyControls.get(String(effect.assetId));
            if (!legacy)
                continue;
            removed.add(effect.id);
            if (effect.enabled === false)
                continue;
            const target = isRecord(effect.target) ? effect.target : {};
            const item = target.kind === "item"
                ? items.find((item) => item.id === target.itemId)
                : undefined;
            const processing = item && isRecord(item.processing) ? item.processing : {};
            const appearance = item && isRecord(item.appearance) ? item.appearance : {};
            const peers = ordered.filter((peer) => isRecord(peer.target) &&
                peer.target.kind === "item" &&
                peer.target.itemId === target.itemId);
            const existing = legacy.kind === "stabilization"
                ? processing.stabilization
                : appearance[legacy.kind];
            const preceding = peers
                .slice(0, peers.indexOf(effect))
                .some((peer) => peer.enabled !== false &&
                (!legacyControls.has(String(peer.assetId)) ||
                    legacyControls.get(String(peer.assetId)).rank > legacy.rank));
            const duplicate = peers.filter((peer) => peer.assetId === effect.assetId).length !== 1;
            const unsupported = !item ||
                (legacy.kind === "stabilization" && item.type !== "video") ||
                (effect.startFrame ?? 0) !== 0 ||
                effect.durationFrames !== item.durationFrames ||
                existing !== undefined ||
                preceding ||
                duplicate ||
                effect.mask ||
                effect.animation;
            if (unsupported) {
                throw new Error(`Cannot migrate fixed-control Effect ${String(effect.id)}: its placement cannot be represented as Item processing`);
            }
            const properties = isRecord(effect.propertyOverrides)
                ? effect.propertyOverrides
                : {};
            if (legacy.kind === "stabilization") {
                const bounded = (value, fallback, min, max) => typeof value === "number" && Number.isFinite(value)
                    ? Math.max(min, Math.min(max, value))
                    : fallback;
                item.processing = {
                    ...processing,
                    stabilization: {
                        enabled: effect.enabled !== false,
                        propertyOverrides: {
                            strength: bounded(properties.strength, 0.75, 0, 1),
                            smoothingDurationSeconds: bounded(properties.smoothingDurationSeconds, 0.5, 0.05, 2),
                            cropPolicy: properties.cropPolicy === "transparent"
                                ? "transparent"
                                : "auto",
                        },
                    },
                };
            }
            else {
                const settings = properties.appearance ?? defaultSettings;
                if (!isRecord(settings)) {
                    throw new Error(`Cannot migrate fixed-control Effect ${String(effect.id)}: invalid Appearance settings`);
                }
                item.appearance = {
                    ...appearance,
                    [legacy.kind]: {
                        enabled: effect.enabled !== false,
                        settings: structuredClone(settings),
                    },
                };
            }
        }
        next.pixelEffectItems = next.pixelEffectItems.filter((effect) => !isRecord(effect) || !removed.has(effect.id));
        if (Array.isArray(next.relations))
            next.relations = next.relations.flatMap((relation) => {
                if (!isRecord(relation) || !Array.isArray(relation.members))
                    return [relation];
                const members = relation.members.filter((member) => !isRecord(member) || !removed.has(member.id));
                return members.length >= 2 ? [{ ...relation, members }] : [];
            });
    }
    if (Array.isArray(next.pixelEffectAssets))
        next.pixelEffectAssets = next.pixelEffectAssets.filter((asset) => !isRecord(asset) || !legacyControls.has(String(asset.id)));
    for (const [key, entry] of Object.entries(next))
        next[key] = migrateDocument(entry);
    return next;
}
export function migrateItemControlsV35ToV36(value) {
    return migrateDocument(structuredClone(value));
}
export const storedProjectMigrationV35ToV36 = {
    fromVersion: 35,
    toVersion: 36,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateItemControlsV35ToV36(document));
    },
};
