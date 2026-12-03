const contentProjections = new WeakMap();
const projectionInputs = new WeakMap();
const projections = new WeakMap();
function sameValue(left, right) {
    if (Object.is(left, right))
        return true;
    if (!left ||
        !right ||
        typeof left !== "object" ||
        typeof right !== "object" ||
        Array.isArray(left) !== Array.isArray(right))
        return false;
    const entries = Object.entries(left);
    return (entries.length === Object.keys(right).length &&
        entries.every(([key, value]) => Object.hasOwn(right, key) &&
            sameValue(value, right[key])));
}
function remember(tracks, settings, item) {
    let bySettings = projections.get(tracks);
    if (!bySettings) {
        bySettings = new WeakMap();
        projections.set(tracks, bySettings);
    }
    bySettings.set(settings, item);
    contentProjections.set(tracks, item.captionModel);
    projectionInputs.set(item, { tracks, settings });
    return item;
}
export function projectMemoryCaptionTracks(timeline) {
    const tracks = timeline.captionTracks;
    if (!tracks)
        return timeline.captions;
    const settings = timeline.captionSettings;
    if (!settings?.id) {
        if (tracks.length)
            throw new Error("Caption tracks require presentation settings");
        return null;
    }
    const cached = projections.get(tracks)?.get(settings);
    if (cached)
        return cached;
    let captionModel = contentProjections.get(tracks);
    if (!captionModel) {
        const ids = new Set();
        const projected = tracks.map(({ items, ...track }) => {
            if (ids.has(track.id))
                throw new Error("Duplicate caption track ownership");
            ids.add(track.id);
            const itemIds = new Set();
            return {
                ...track,
                cards: items.map(({ trackId, ...card }) => {
                    if (trackId !== track.id || itemIds.has(card.id))
                        throw new Error("Invalid caption item ownership");
                    itemIds.add(card.id);
                    return card;
                }),
            };
        });
        captionModel = { tracks: projected };
        contentProjections.set(tracks, captionModel);
    }
    const { enabled: _enabled, ...presentation } = settings;
    return remember(tracks, settings, {
        ...presentation,
        captionModel,
    });
}
function fromProjection(timeline) {
    const item = timeline.captions;
    if (!item)
        return timeline.captionTracks
            ? {
                ...timeline,
                captionTracks: [],
                captionSettings: {
                    enabled: timeline.captionSettings?.enabled ?? true,
                },
            }
            : timeline;
    if (!item.captionModel)
        throw new Error("Caption projection requires a complete model");
    const { captionModel, ...presentation } = item;
    const settings = {
        ...presentation,
        enabled: timeline.captionSettings?.enabled ?? item.preset !== "none",
    };
    const tracks = captionModel.tracks.map(({ cards, ...track }) => ({
        ...track,
        items: cards.map((card) => ({ ...card, trackId: track.id })),
    }));
    remember(tracks, settings, item);
    return { ...timeline, captionTracks: tracks, captionSettings: settings };
}
/** Legacy edit inputs are adapted once; only Timeline tracks own saved items. */
export function normalizeMemoryTimelineCaptions(timeline, previous) {
    if (!timeline.captionTracks)
        return Object.hasOwn(timeline, "captions")
            ? fromProjection(timeline)
            : timeline;
    if (!previous &&
        !timeline.captionTracks.length &&
        !timeline.captionSettings?.id &&
        timeline.captions)
        return fromProjection(timeline);
    const known = timeline.captions && projectionInputs.get(timeline.captions);
    if (known?.tracks === timeline.captionTracks &&
        known.settings === timeline.captionSettings)
        return timeline;
    if (previous && timeline.captions !== previous.captions) {
        const directChanged = timeline.captionTracks !== previous.captionTracks ||
            timeline.captionSettings !== previous.captionSettings;
        if (!directChanged ||
            (sameValue(timeline.captionTracks, previous.captionTracks) &&
                sameValue(timeline.captionSettings, previous.captionSettings)))
            return fromProjection(timeline);
        const projectionChanged = !sameValue(timeline.captions, previous.captions);
        if (projectionChanged &&
            !sameValue(projectMemoryCaptionTracks(timeline), timeline.captions))
            throw new Error("Caption projection conflicts with canonical track edits");
    }
    const captions = projectMemoryCaptionTracks(timeline);
    if (captions &&
        timeline.captions &&
        captions !== timeline.captions &&
        sameValue(captions, timeline.captions)) {
        remember(timeline.captionTracks, timeline.captionSettings, timeline.captions);
        return timeline;
    }
    return captions === timeline.captions ? timeline : { ...timeline, captions };
}
export function normalizeMemoryProjectCaptions(project, previous) {
    let timelines = project.timelines;
    for (const [id, timeline] of Object.entries(project.timelines)) {
        const normalized = normalizeMemoryTimelineCaptions(timeline, previous?.timelines[id]);
        if (normalized === timeline)
            continue;
        if (timelines === project.timelines)
            timelines = { ...timelines };
        timelines[id] = normalized;
    }
    return timelines === project.timelines ? project : { ...project, timelines };
}
