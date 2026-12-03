export function mergeAudioEffectObservationRequests(lists) {
    const merged = new Map();
    for (const requests of lists) {
        for (const request of requests) {
            if (!request.effectId)
                throw new TypeError("effectId is required");
            const previous = merged.get(request.effectId);
            merged.set(request.effectId, {
                effectId: request.effectId,
                spectrum: Boolean(previous?.spectrum || request.spectrum),
            });
        }
    }
    if (merged.size > 4)
        throw new RangeError("at most four audio effects may be observed");
    return [...merged.values()];
}
