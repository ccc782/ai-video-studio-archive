import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const rows = (value) => Array.isArray(value) ? value.filter(record) : [];
const audioKeys = ["speech-enhance", "music-separation"];
function stableId(scope) {
    const hex = bytesToHex(sha256(utf8ToBytes(scope)));
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
function remapOccurrence(value, document, replacements, timelines) {
    if (typeof value !== "string")
        return value;
    let rest = value;
    let result = "";
    while (rest) {
        const colon = rest.indexOf(":");
        if (colon <= 0 || !/^\d+$/.test(rest.slice(0, colon)))
            return result + rest;
        const length = Number(rest.slice(0, colon));
        const end = colon + 1 + length;
        if (!Number.isSafeInteger(length) || length <= 0 || end > rest.length)
            return result + rest;
        const id = rest.slice(colon + 1, end);
        const replacement = replacements.get(document)?.get(id);
        if (replacement)
            return result + `${replacement.length}:${replacement}` + rest.slice(end);
        result += `${id.length}:${id}`;
        const nested = rows(document.timelineItems).find((item) => item.id === id);
        if (nested)
            document = timelines.get(String(nested.assetId)) ?? document;
        rest = rest.slice(end);
    }
    return result;
}
export const storedProjectMigrationV18ToV19 = {
    fromVersion: 18,
    toVersion: 19,
    migrate: async (workspace, context) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        const assets = new Map();
        for (const reference of rows(manifest.videoAssets)) {
            const resource = typeof reference.resourcePath === "string"
                ? await workspace.readJson(reference.resourcePath)
                : reference;
            const asset = { ...resource, ...reference };
            if (typeof asset.path === "string" && context?.readMediaHasAudio) {
                const hasAudio = await context.readMediaHasAudio(workspace.resolvePath(asset.path));
                if (hasAudio !== undefined)
                    asset.hasAudioTrack = hasAudio;
            }
            assets.set(String(reference.id ?? asset.id), asset);
        }
        const documents = new Map();
        const timelines = [];
        const visited = new Set();
        const collect = async (document, scope) => {
            if (Array.isArray(document.videoItems))
                timelines.push({ document, scope, tracks: new Map() });
            for (const reference of rows(document.timelines)) {
                if (typeof reference.resourcePath === "string")
                    await read(reference.resourcePath);
                else
                    await collect(reference, `${scope}:${String(reference.id)}`);
            }
        };
        const read = async (path) => {
            if (visited.has(path))
                return;
            visited.add(path);
            const document = path === workspace.projectFile
                ? manifest
                : await workspace.readJson(path);
            documents.set(path, document);
            await collect(document, path);
        };
        await read(workspace.projectFile);
        const visit = async (directory) => {
            for (const entry of await workspace.listFiles(directory)) {
                const path = `${directory}/${entry.name}`;
                if (entry.isDirectory)
                    await visit(path);
                else if (entry.name.endsWith(".json"))
                    await read(path);
            }
        };
        await visit("timelines");
        const occurrenceReplacements = new Map();
        const timelineById = new Map(timelines.map(({ document }) => [String(document.id), document]));
        for (const { document, scope, tracks: trackMap } of timelines) {
            const replacements = new Map();
            const audibleReplacements = new Map();
            occurrenceReplacements.set(document, replacements);
            const audioItems = rows(document.audioItems);
            const tracks = rows(document.tracks);
            const relations = rows(document.relations);
            const used = new Set(Object.values(document)
                .flatMap(rows)
                .map((entry) => String(entry.id)));
            const id = (key) => {
                let suffix = 0;
                let candidate;
                do {
                    candidate = stableId(`${String(manifest.projectId)}:${scope}:${key}:${suffix++}`);
                } while (used.has(candidate));
                used.add(candidate);
                return candidate;
            };
            for (const video of rows(document.videoItems)) {
                const videoId = String(video.id);
                const link = relations.find((entry) => entry.kind === "media-link" &&
                    Array.isArray(entry.itemIds) &&
                    entry.itemIds.includes(video.id));
                const partners = audioItems.filter((item) => Array.isArray(link?.itemIds) &&
                    link.itemIds.includes(item.id) &&
                    item.assetId === video.assetId);
                const processing = record(video.processing) ? video.processing : {};
                const soundProcessing = Object.fromEntries(audioKeys
                    .filter((key) => processing[key] !== undefined)
                    .map((key) => [key, processing[key]]));
                let audio;
                const streamId = String(video.audioStreamId ?? "").trim();
                if (!streamId &&
                    typeof assets.get(String(video.assetId))?.hasAudioTrack !== "boolean")
                    throw new Error(`Cannot determine whether Video Item ${videoId} has audio (asset ${String(video.assetId)})`);
                const enabled = streamId !== "off" &&
                    (streamId !== "" ||
                        assets.get(String(video.assetId))?.hasAudioTrack === true);
                if (enabled) {
                    const sourceTrackId = String(video.trackId);
                    let trackId = trackMap.get(sourceTrackId);
                    if (!trackId) {
                        const sourceTrack = tracks.find((track) => track.id === video.trackId);
                        trackId = id(`audio-track:${sourceTrackId}`);
                        tracks.push({
                            ...sourceTrack,
                            id: trackId,
                            type: "audio",
                            hidden: false,
                            solo: false,
                            muted: sourceTrack?.muted === true || sourceTrack?.hidden === true,
                        });
                        trackMap.set(sourceTrackId, trackId);
                    }
                    audio = {
                        id: id(`audio-item:${videoId}`),
                        type: "audio",
                        assetId: video.assetId,
                        trackId,
                        audioStreamId: String(video.audioStreamId ?? "").trim() || "default",
                        audioPitchMode: video.audioPitchMode ?? "preservePitch",
                        decibelAdjustment: video.decibelAdjustment ?? 0,
                        startFrame: video.startFrame,
                        durationFrames: video.durationFrames,
                        sourceIn: video.sourceIn,
                        fadeInDurationFrames: video.audioFadeInDurationFrames ??
                            video.fadeInDurationFrames ??
                            0,
                        fadeOutDurationFrames: video.audioFadeOutDurationFrames ??
                            video.fadeOutDurationFrames ??
                            0,
                        ...(video.speed ? { speed: video.speed } : {}),
                    };
                    const animation = record(video.animation)
                        ? video.animation
                        : undefined;
                    if (record(animation?.tracks) &&
                        animation.tracks.decibelAdjustment !== undefined)
                        audio.animation = {
                            tracks: { decibelAdjustment: animation.tracks.decibelAdjustment },
                        };
                    audioItems.push(audio);
                    audibleReplacements.set(videoId, String(audio.id));
                    if (link && Array.isArray(link.itemIds))
                        link.itemIds.push(audio.id);
                    else
                        relations.push({
                            id: id(`media-link:${videoId}`),
                            kind: "media-link",
                            itemIds: [video.id, audio.id],
                        });
                    for (const group of relations.filter((entry) => entry.kind === "group")) {
                        const members = rows(group.members);
                        if (members.some((member) => member.kind === "item" && member.id === video.id))
                            members.push({ kind: "item", id: audio.id });
                        group.members = members;
                    }
                }
                else if (partners.length === 1)
                    audio = partners[0];
                if (audio) {
                    replacements.set(videoId, String(audio.id));
                    if (video.view !== undefined && audio.view === undefined)
                        audio.view = video.view;
                    if (enabled && Object.keys(soundProcessing).length)
                        audio.processing = {
                            ...soundProcessing,
                            ...(record(audio.processing) ? audio.processing : {}),
                        };
                }
                for (const key of audioKeys)
                    delete processing[key];
                if (!Object.keys(processing).length)
                    delete video.processing;
                if (record(video.animation) && record(video.animation.tracks)) {
                    delete video.animation.tracks.decibelAdjustment;
                    if (!Object.keys(video.animation.tracks).length)
                        delete video.animation;
                }
                for (const key of [
                    "audioStreamId",
                    "audioPitchMode",
                    "decibelAdjustment",
                    "audioFadeInDurationFrames",
                    "audioFadeOutDurationFrames",
                    "view",
                ])
                    delete video[key];
            }
            const effects = rows(document.audioEffectItems);
            for (const effect of [...effects]) {
                if (!record(effect.target))
                    continue;
                const target = effect.target;
                if (target.kind === "item" &&
                    audibleReplacements.has(String(target.itemId)))
                    target.itemId = audibleReplacements.get(String(target.itemId));
                if (target.kind === "track" && trackMap.has(String(target.trackId))) {
                    const hasNestedAudio = rows(document.timelineItems).some((item) => item.trackId === target.trackId);
                    if (hasNestedAudio)
                        effects.push({
                            ...effect,
                            id: id(`audio-effect:${String(effect.id)}`),
                            target: {
                                ...target,
                                trackId: trackMap.get(String(target.trackId)),
                            },
                        });
                    else
                        target.trackId = trackMap.get(String(target.trackId));
                }
            }
            if (Array.isArray(document.audioEffectItems))
                document.audioEffectItems = effects;
            for (const transition of rows(document.audioTransitionItems)) {
                for (const key of ["incomingItemId", "outgoingItemId"])
                    transition[key] =
                        audibleReplacements.get(String(transition[key])) ?? transition[key];
                transition.trackId =
                    trackMap.get(String(transition.trackId)) ?? transition.trackId;
                const incoming = audioItems.find((item) => item.id === transition.incomingItemId);
                const outgoing = audioItems.find((item) => item.id === transition.outgoingItemId);
                if (incoming && outgoing && incoming.trackId !== outgoing.trackId)
                    transition.trackId = null;
            }
            document.audioItems = audioItems;
            document.tracks = tracks.map((track, order) => ({ ...track, order }));
            if (relations.length)
                document.relations = relations;
        }
        for (const { document, scope, tracks } of timelines) {
            const captions = document.captions;
            if (!record(captions))
                continue;
            const path = typeof captions.captionModelPath === "string" &&
                workspace.fileExtension(captions.captionModelPath).toLowerCase() ===
                    ".json"
                ? captions.captionModelPath
                : undefined;
            const model = path
                ? await workspace.readJson(path)
                : captions.captionModel;
            if (!record(model))
                continue;
            const before = JSON.stringify(model);
            for (const track of rows(model.tracks)) {
                if (tracks.has(String(track.sourceTrackId)))
                    track.sourceTrackId = tracks.get(String(track.sourceTrackId));
                for (const card of rows(track.cards)) {
                    card.id = remapOccurrence(card.id, document, occurrenceReplacements, timelineById);
                    for (const token of rows(card.tokens))
                        token.id = remapOccurrence(token.id, document, occurrenceReplacements, timelineById);
                }
            }
            if (path && JSON.stringify(model) !== before) {
                const output = `captions/${stableId(`${String(manifest.projectId)}:${scope}:audio-captions`)}.json`;
                await workspace.writeJson(output, model);
                captions.captionModelPath = output;
            }
        }
        for (const [path, document] of documents)
            await workspace.writeJson(path, document);
    },
};
