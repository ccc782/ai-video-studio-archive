import { sha1 } from "@noble/hashes/legacy.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import posix from "path-browserify";
import equal from "deep-eql";
import { migrateStoredTimelineV5ToV6 } from "./v5-to-v6.js";
export function migrateTimelineRelations(resource) {
    const linked = normalizeLegacyMediaLinks(resource);
    const { groups, clipLinks, ...timeline } = linked;
    if (groups === undefined && clipLinks === undefined)
        return linked;
    if (linked.relations !== undefined)
        throw new TypeError("Timeline has competing relationship representations");
    if (groups !== undefined && !Array.isArray(groups))
        throw new TypeError("Timeline groups must be an array");
    if (clipLinks !== undefined && !Array.isArray(clipLinks))
        throw new TypeError("Timeline clip links must be an array");
    return {
        ...timeline,
        relations: [
            ...(groups ?? []).map(({ type: _type, ...group }) => ({ ...group, kind: "group" })),
            ...(clipLinks ?? []).map((link) => ({
                ...link,
                kind: "media-link",
            })),
        ],
    };
}
export const storedProjectMigrationV14ToV15 = {
    fromVersion: 14,
    toVersion: 15,
    migrate: async (workspace) => {
        await separateStoredProjectAudioVideo(workspace);
    },
};
function mediaProcessingForMedia(processing, media) {
    if (!processing)
        return undefined;
    const keys = media === "audio"
        ? ["speech-enhance"]
        : [
            "noise-reduction",
            "frame-interpolation",
            "super-resolution",
            "stabilization",
        ];
    const result = Object.fromEntries(keys
        .filter((key) => processing[key] !== undefined)
        .map((key) => [key, structuredClone(processing[key])]));
    return Object.keys(result).length ? result : undefined;
}
const ITEM_LISTS = [
    "audioItems",
    "gifItems",
    "imageItems",
    "motionGraphicItems",
    "solidItems",
    "svgItems",
    "textItems",
    "timelineItems",
    "videoItems",
];
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function records(value) {
    if (value == null)
        return [];
    if (!Array.isArray(value))
        throw new TypeError("A project record list must be an array.");
    return value.map((entry) => {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry))
            throw new TypeError("A project record list contains a malformed entry.");
        return entry;
    });
}
// Stable RFC 4122 v5 identities make interrupted/repeated reads of an old file
// produce the same migration plan, including for read-only project bundles.
function migrationIds(scope, existing) {
    let index = 0;
    const used = new Set(existing);
    return () => {
        for (;;) {
            const bytes = sha1
                .create()
                .update(hexToBytes("64932b826c13477ca4eb8fc3c99811f0"))
                .update(utf8ToBytes(`${scope}:${index++}`))
                .digest()
                .subarray(0, 16);
            bytes[6] = (bytes[6] & 15) | 80;
            bytes[8] = (bytes[8] & 63) | 128;
            const hex = bytesToHex(bytes);
            const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
            if (!used.has(id)) {
                used.add(id);
                return id;
            }
        }
    };
}
function remapOccurrenceId(id, replacements) {
    if (typeof id !== "string")
        return id;
    let rest = id, result = "";
    while (rest) {
        const colon = rest.indexOf(":");
        if (colon <= 0 || !/^\d+$/.test(rest.slice(0, colon)))
            return result + rest;
        const size = Number(rest.slice(0, colon));
        const end = colon + 1 + size;
        if (!Number.isSafeInteger(size) || size <= 0 || end > rest.length)
            return result + rest;
        const value = rest.slice(colon + 1, end);
        const replacement = replacements.get(value) ?? value;
        result += `${replacement.length}:${replacement}`;
        rest = rest.slice(end);
    }
    return result;
}
/** Preserve raw v14 source clocks and treatment while separating enabled video sound. */
export function separateStoredTimelineAudioVideo(resource, assets, projectId) {
    const normalized = migrateStoredTimelineV5ToV6(resource);
    if (!equal(resource, normalized))
        resource = normalized;
    const originalVideos = records(resource.videoItems);
    const tracks = records(resource.tracks).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
    const audioTracks = tracks.filter((track) => track.type === "audio");
    const videoTracks = tracks.filter((track) => track.type !== "audio");
    const audioItems = [...records(resource.audioItems)];
    const used = new Set([
        ...tracks,
        ...ITEM_LISTS.flatMap((key) => records(resource[key])),
        ...records(resource.groups),
    ].map((row) => String(row.id)));
    const newId = migrationIds(`${projectId}:${String(resource.id)}:separate-av`, used);
    const audioByVideo = new Map();
    const audioTrackByVideo = new Map();
    const pairByVideo = new Map();
    const pictures = new Map();
    const pairs = [];
    let separated = false;
    const effects = records(resource.audioEffectItems);
    const videosByTrack = new Map();
    for (const track of videoTracks) {
        const videos = originalVideos.filter((video) => video.trackId === track.id &&
            String(video.audioStreamId ?? "").trim() !== "off");
        // Stored false has no probe provenance. Shared treatment cannot leave an unresolved member behind.
        if (videos.length &&
            videos.every((video) => assets[String(video.assetId)]?.hasAudioTrack === true))
            videosByTrack.set(String(track.id), videos);
    }
    let changed = true;
    while (changed) {
        changed = false;
        const convertedTrackByItem = new Map([...videosByTrack].flatMap(([trackId, videos]) => videos.map((video) => [String(video.id), trackId])));
        for (const transition of records(resource.audioTransitionItems)) {
            const incoming = convertedTrackByItem.get(String(transition.incomingItemId));
            const outgoing = convertedTrackByItem.get(String(transition.outgoingItemId));
            if (!incoming && !outgoing)
                continue;
            if (incoming &&
                outgoing &&
                (transition.trackId === null ||
                    (incoming === outgoing && transition.trackId === incoming)))
                continue;
            if (incoming)
                changed = videosByTrack.delete(incoming) || changed;
            if (outgoing)
                changed = videosByTrack.delete(outgoing) || changed;
        }
    }
    const updatedVideoTracks = videoTracks.map((track, index) => {
        const videos = videosByTrack.get(String(track.id));
        if (!videos)
            return track;
        separated = true;
        const candidate = audioTracks[index];
        const reusable = candidate &&
            !audioItems.some((item) => item.trackId === candidate.id) &&
            !candidate.locked &&
            !candidate.hidden &&
            !candidate.muted &&
            !candidate.name &&
            !candidate.audioDucking &&
            !effects.some((effect) => {
                const target = effect.target;
                return target?.kind === "track" && target.trackId === candidate.id;
            });
        const audioTrack = {
            ...track,
            id: reusable ? candidate.id : newId(),
            type: "audio",
            hidden: false,
            muted: track.muted === true || track.hidden === true,
        };
        audioTrackByVideo.set(String(track.id), String(audioTrack.id));
        if (reusable)
            audioTracks[index] = audioTrack;
        else
            audioTracks.splice(Math.min(index, audioTracks.length), 0, audioTrack);
        for (const video of videos) {
            const audioId = newId(), pairId = newId();
            const animation = isRecord(video.animation) ? video.animation : undefined;
            const tracks = animation && isRecord(animation.tracks) ? animation.tracks : undefined;
            const gain = tracks?.decibelAdjustment;
            const picture = { ...video, audioStreamId: "off" };
            const processing = isRecord(video.processing)
                ? video.processing
                : undefined;
            const videoProcessing = mediaProcessingForMedia(processing, "video");
            const audioProcessing = mediaProcessingForMedia(processing, "audio");
            if (videoProcessing)
                picture.processing = videoProcessing;
            else
                delete picture.processing;
            if (gain !== undefined) {
                const { decibelAdjustment: _gain, ...visual } = tracks;
                if (Object.keys(visual).length)
                    picture.animation = { ...animation, tracks: visual };
                else
                    delete picture.animation;
            }
            pictures.set(String(video.id), picture);
            audioByVideo.set(String(video.id), audioId);
            pairByVideo.set(String(video.id), pairId);
            audioItems.push({
                id: audioId,
                type: "audio",
                assetId: video.assetId,
                ...(audioProcessing ? { processing: audioProcessing } : {}),
                trackId: audioTrack.id,
                audioPitchMode: video.audioPitchMode ?? "preservePitch",
                audioStreamId: String(video.audioStreamId ?? "").trim() || "default",
                decibelAdjustment: video.decibelAdjustment ?? 0,
                ...(gain === undefined
                    ? {}
                    : { animation: { tracks: { decibelAdjustment: gain } } }),
                durationFrames: video.durationFrames,
                fadeInDurationFrames: video.audioFadeInDurationFrames ?? video.fadeInDurationFrames ?? 0,
                fadeOutDurationFrames: video.audioFadeOutDurationFrames ?? video.fadeOutDurationFrames ?? 0,
                ...(video.speed ? { speed: video.speed } : {}),
                sourceIn: video.sourceIn,
                startFrame: video.startFrame,
            });
            pairs.push({
                id: pairId,
                type: "avSplit",
                members: [
                    { kind: "item", id: video.id },
                    { kind: "item", id: audioId },
                ],
            });
        }
        return { ...track, muted: false, audioDucking: null };
    });
    const videoItems = originalVideos.map((video) => {
        return pictures.get(String(video.id)) ?? video;
    });
    if (!separated)
        return resource;
    const groups = records(resource.groups)
        .map((group) => {
        const members = records(group.members).map((member) => {
            const pair = member.kind === "item"
                ? pairByVideo.get(String(member.id))
                : undefined;
            return pair ? { kind: "group", id: pair } : member;
        });
        return {
            ...group,
            members,
            type: group.type === "avSplit" &&
                members.some((member) => member.kind === "group")
                ? "normal"
                : group.type,
        };
    })
        .concat(pairs);
    const audioEffectItems = effects.map((effect) => {
        const target = effect.target;
        const itemId = target?.kind === "item"
            ? audioByVideo.get(String(target.itemId))
            : undefined;
        const trackId = target?.kind === "track"
            ? audioTrackByVideo.get(String(target.trackId))
            : undefined;
        return itemId
            ? { ...effect, target: { kind: "item", itemId } }
            : trackId
                ? { ...effect, target: { kind: "track", trackId } }
                : effect;
    });
    const audioTransitionItems = records(resource.audioTransitionItems).map((transition) => {
        const incoming = audioByVideo.get(String(transition.incomingItemId));
        const outgoing = audioByVideo.get(String(transition.outgoingItemId));
        return {
            ...transition,
            trackId: transition.trackId === null
                ? null
                : (audioTrackByVideo.get(String(transition.trackId)) ??
                    transition.trackId),
            ...(incoming ? { incomingItemId: incoming } : {}),
            ...(outgoing ? { outgoingItemId: outgoing } : {}),
        };
    });
    const captions = resource.captions;
    const model = captions?.captionModel;
    const reboundCaptions = model
        ? {
            ...captions,
            captionModel: {
                ...model,
                tracks: records(model.tracks).map((captionTrack) => ({
                    ...captionTrack,
                    ...(captionTrack.sourceTrackId == null
                        ? {}
                        : {
                            sourceTrackId: audioTrackByVideo.get(String(captionTrack.sourceTrackId)) ??
                                captionTrack.sourceTrackId,
                        }),
                    cards: records(captionTrack.cards).map((card) => ({
                        ...card,
                        id: remapOccurrenceId(card.id, audioByVideo),
                        tokens: records(card.tokens).map((token) => ({
                            ...token,
                            id: remapOccurrenceId(token.id, audioByVideo),
                        })),
                    })),
                })),
            },
        }
        : resource.captions;
    return {
        ...resource,
        tracks: updatedVideoTracks
            .concat(audioTracks)
            .map((track, order) => ({ ...track, order })),
        videoItems,
        audioItems,
        groups,
        audioEffectItems,
        audioTransitionItems,
        captions: reboundCaptions,
    };
}
export async function separateStoredProjectAudioVideo(workspace) {
    // Private A/V previews reused public caption and LUT versions; both upgrades are idempotent.
    const manifest = await workspace.readJson(workspace.projectFile);
    const assets = {};
    for (const reference of records(manifest.videoAssets)) {
        const asset = typeof reference.resourcePath === "string"
            ? await workspace.readJson(reference.resourcePath)
            : reference;
        // Items name the manifest row, which the loader lets override a shared
        // resource's own id; key by it so shared sources are recognized.
        assets[String(reference.id ?? asset.id)] = {
            ...asset,
            type: "video",
        };
    }
    const migrateTimeline = async (resource) => {
        const captions = resource.captions && typeof resource.captions === "object"
            ? resource.captions
            : undefined;
        // Imported subtitles have no timeline item/track identities to rebind.
        const captionPath = typeof captions?.captionModelPath === "string" &&
            ![".srt", ".vtt", ".ttml"].includes(workspace.fileExtension(captions.captionModelPath).toLowerCase())
            ? captions.captionModelPath
            : null;
        const source = captionPath
            ? {
                ...resource,
                captions: {
                    ...captions,
                    captionModel: await workspace.readJson(captionPath),
                },
            }
            : resource;
        const result = separateStoredTimelineAudioVideo(source, assets, String(manifest.projectId));
        if (result === source)
            return resource;
        if (!captionPath)
            return result;
        const updatedCaptions = result.captions;
        if (equal(updatedCaptions.captionModel, source.captions.captionModel)) {
            return { ...result, captions: resource.captions };
        }
        const captionId = migrationIds(`${String(manifest.projectId)}:${String(resource.id)}:caption-av`, new Set())();
        const outputPath = posix.join("captions", `${captionId}.json`);
        await workspace.writeJson(outputPath, updatedCaptions.captionModel);
        const { captionModel: _captionModel, ...storedCaptions } = updatedCaptions;
        return {
            ...result,
            captions: {
                ...storedCaptions,
                captionModelPath: outputPath,
            },
        };
    };
    await migrateTimelineDocuments(workspace, async (resource) => migrateTimelineRelations(await migrateTimeline(resource)));
}
/** Normal groups are ambiguous historical authoring facts; only typed AVSplit pairs become links. */
export function normalizeLegacyMediaLinks(resource) {
    const groups = records(resource.groups);
    const pairs = groups.filter((group) => group.type === "avSplit");
    if (!pairs.length)
        return resource;
    const types = new Map([
        ...records(resource.videoItems).map((item) => [String(item.id), "video"]),
        ...records(resource.audioItems).map((item) => [String(item.id), "audio"]),
    ]);
    const existing = records(resource.clipLinks);
    const links = [...existing];
    const byId = new Map();
    const usedIds = new Set(existing.map((link) => String(link.id)));
    const usedItems = new Set(existing.flatMap((link) => Array.isArray(link.itemIds) ? link.itemIds.map(String) : []));
    for (const group of pairs) {
        if (typeof group.id !== "string" || !group.id || usedIds.has(group.id))
            throw new TypeError("An AVSplit group needs a unique identity for its media link.");
        const members = records(group.members);
        if (members.length !== 2 ||
            members.some((member) => member.kind !== "item" || typeof member.id !== "string" || !member.id))
            throw new TypeError(`AVSplit group ${group.id} needs two direct item members.`);
        const itemIds = members.map((member) => String(member.id));
        if (types.get(itemIds[0]) === types.get(itemIds[1]) ||
            !types.has(itemIds[0]) ||
            !types.has(itemIds[1]))
            throw new TypeError(`AVSplit group ${group.id} must reference one picture and one sound item.`);
        if (itemIds[0] === itemIds[1] || itemIds.some((id) => usedItems.has(id)))
            throw new TypeError(`AVSplit group ${group.id} overlaps another media link.`);
        for (const id of itemIds)
            usedItems.add(id);
        usedIds.add(group.id);
        byId.set(group.id, members);
        links.push({ id: group.id, itemIds });
    }
    const manual = groups
        .filter((group) => group.type !== "avSplit")
        .map((group) => {
        if (group.type !== "normal")
            throw new TypeError(`Unsupported historical group type ${String(group.type)}.`);
        const members = records(group.members).flatMap((member) => member.kind === "group" && byId.has(String(member.id))
            ? byId.get(String(member.id))
            : [member]);
        return { ...group, members };
    });
    return { ...resource, groups: manual, clipLinks: links };
}
/** Required representation upgrades cover inline, referenced and orphan timeline files. */
async function migrateTimelineDocuments(workspace, transform) {
    const visited = new Set();
    const migrateFile = async (path) => {
        if (visited.has(path))
            return;
        visited.add(path);
        const before = await workspace.readJson(path);
        const after = await transform(before);
        if (!equal(before, after))
            await workspace.writeJson(path, after);
    };
    const manifest = await workspace.readJson(workspace.projectFile);
    if (Array.isArray(manifest.timelines)) {
        const timelines = [];
        for (const reference of manifest.timelines) {
            if (typeof reference !== "object" ||
                reference === null ||
                Array.isArray(reference))
                throw new TypeError("A timeline reference must be a record.");
            if (typeof reference.resourcePath === "string") {
                await migrateFile(reference.resourcePath);
                timelines.push(reference);
            }
            else
                timelines.push(await transform(reference));
        }
        if (!equal(manifest.timelines, timelines))
            await workspace.writeJson(workspace.projectFile, {
                ...manifest,
                timelines,
            });
    }
    const visit = async (directory) => {
        for (const entry of await workspace.listFiles(directory)) {
            const path = `${directory}/${entry.name}`;
            if (entry.isDirectory)
                await visit(path);
            else if (entry.name.endsWith(".json"))
                await migrateFile(path);
        }
    };
    await visit("timelines");
}
