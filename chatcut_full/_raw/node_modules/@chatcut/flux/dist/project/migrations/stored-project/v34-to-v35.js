import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const colorAsset = "builtin:pixel-effect-color";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const records = (value) => Array.isArray(value) ? value.filter(isRecord) : [];
// The v34 Input group was layout-only; its boolean override never reached the renderer.
export function migrateColorPropertiesV34(properties) {
    const { input, ...values } = properties;
    if (input !== undefined && typeof input !== "boolean")
        throw new Error("Legacy Color input group must not contain an authored value");
    return values;
}
/** Frozen v34 storage transformation; no current catalog or business schemas. */
export function migrateItemColorV34ToV35(value) {
    if (Array.isArray(value))
        return value.map((entry) => migrateItemColorV34ToV35(entry));
    if (!isRecord(value))
        return value;
    const next = structuredClone(value);
    if (Array.isArray(next.pixelEffectItems)) {
        const effects = records(next.pixelEffectItems);
        const items = [
            "videoItems",
            "imageItems",
            "gifItems",
            "solidItems",
            "svgItems",
            "textItems",
            "motionGraphicItems",
            "timelineItems",
        ].flatMap((key) => records(next[key]));
        const removed = new Set();
        for (const effect of effects) {
            const target = isRecord(effect.target) ? effect.target : {};
            if (effect.assetId !== colorAsset && target.kind !== "timeline")
                continue;
            removed.add(effect.id);
            if (effect.enabled === false)
                continue;
            if (effect.assetId !== colorAsset)
                throw new Error(`Cannot migrate Pixel Effect ${String(effect.id)}: timeline targets are no longer supported`);
            const item = target.kind === "item"
                ? items.find((item) => item.id === target.itemId)
                : undefined;
            const peers = effects.filter((peer) => isRecord(peer.target) &&
                peer.target.kind === "item" &&
                peer.target.itemId === target.itemId &&
                peer.enabled !== false);
            // Retired Color effects must not prevent the rest of the project from opening.
            if (!item ||
                effect.startFrame !== 0 ||
                effect.durationFrames !== item.durationFrames ||
                item.colorGrade ||
                (isRecord(item.animation) &&
                    isRecord(item.animation.tracks) &&
                    Object.keys(item.animation.tracks).some((path) => path.startsWith("colorGrade."))) ||
                effect.mask ||
                peers.filter((peer) => peer.assetId === colorAsset).length !== 1 ||
                (isRecord(effect.propertyOverrides) &&
                    effect.propertyOverrides.input !== undefined &&
                    typeof effect.propertyOverrides.input !== "boolean"))
                continue;
            const animation = isRecord(item.animation) ? item.animation : {};
            const tracks = isRecord(animation.tracks) ? { ...animation.tracks } : {};
            if (isRecord(effect.animation) && isRecord(effect.animation.tracks)) {
                const entries = Object.entries(effect.animation.tracks);
                if (entries.some(([path]) => !path.startsWith("properties.") ||
                    path === "properties.inputProfile"))
                    continue;
                for (const [path, track] of entries)
                    tracks[`colorGrade.${path.slice("properties.".length)}`] = track;
            }
            item.colorGrade = {
                enabled: true,
                propertyOverrides: {
                    coreLook: "cinematic",
                    ...(isRecord(effect.propertyOverrides)
                        ? migrateColorPropertiesV34(effect.propertyOverrides)
                        : {}),
                    inputProfile: "none",
                },
            };
            if (isRecord(effect.animation) && isRecord(effect.animation.tracks))
                item.animation = { ...animation, tracks };
        }
        next.pixelEffectItems = next.pixelEffectItems.filter((effect) => !isRecord(effect) || !removed.has(effect.id));
        // Purge identities from selection/group projections after omitting old effects.
        if (Array.isArray(next.relations))
            next.relations = next.relations.flatMap((relation) => {
                if (!isRecord(relation) || !Array.isArray(relation.members))
                    return [relation];
                const members = relation.members.filter((member) => !isRecord(member) || !removed.has(member.id));
                return members.length >= 2 ? [{ ...relation, members }] : [];
            });
    }
    if (Array.isArray(next.pixelEffectAssets))
        next.pixelEffectAssets = next.pixelEffectAssets.filter((asset) => !isRecord(asset) || asset.id !== colorAsset);
    for (const [key, entry] of Object.entries(next))
        next[key] = migrateItemColorV34ToV35(entry);
    return next;
}
export const storedProjectMigrationV34ToV35 = {
    fromVersion: 34,
    toVersion: 35,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateItemColorV34ToV35(document));
    },
};
