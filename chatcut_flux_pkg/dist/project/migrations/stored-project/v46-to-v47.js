import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const collections = [
    "videoItems",
    "imageItems",
    "gifItems",
    "svgItems",
    "textItems",
    "solidItems",
    "motionGraphicItems",
    "timelineItems",
];
const record = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
function migrateDocument(document) {
    const out = structuredClone(document);
    if (Array.isArray(out.timelines))
        out.timelines = out.timelines.map((t) => record(t) && !Object.hasOwn(t, "resourcePath") ? migrateDocument(t) : t);
    for (const key of collections) {
        if (!Array.isArray(out[key]))
            continue;
        for (const item of out[key]) {
            if (!record(item))
                continue;
            const grade = item.colorGrade;
            const animation = record(item.animation) && record(item.animation.tracks)
                ? item.animation.tracks
                : undefined;
            const paths = animation
                ? Object.keys(animation).filter((p) => p.startsWith("colorGrade."))
                : [];
            if (grade === undefined && !paths.length)
                continue;
            if (grade !== undefined && !record(grade))
                throw new Error(`Invalid Color on Item ${String(item.id)}`);
            const { enabled = true, inputProfile, sourceLut, ...fields } = grade ?? {};
            item.colorGrade = {
                enabled,
                ...(inputProfile !== undefined ? { inputProfile } : {}),
                ...(sourceLut !== undefined ? { sourceLut } : {}),
                corrections: [{ id: "primary", enabled: true, ...fields }],
            };
            for (const path of paths) {
                const field = path.slice("colorGrade.".length);
                animation[`colorGrade.corrections.primary.${field}`] =
                    animation[path];
                delete animation[path];
            }
        }
    }
    return out;
}
export const storedProjectMigrationV46ToV47 = {
    fromVersion: 46,
    toVersion: 47,
    migrate: async (workspace) => migrateStoredProjectMetadata(workspace, migrateDocument, {
        preserveInvalidOrphans: true,
    }),
};
