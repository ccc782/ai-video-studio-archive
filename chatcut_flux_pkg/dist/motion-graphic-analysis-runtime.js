export function freezeAnalysisValue(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
        for (const entry of Object.values(value))
            freezeAnalysisValue(entry);
        Object.freeze(value);
    }
    return value;
}
export function readMotionGraphicAnalysis(bundle, consumerId, frame) {
    const placement = bundle.placements.find((value) => value.consumerId === consumerId);
    if (!placement)
        throw new Error(`Missing imported analysis placement ${consumerId}; reimport this motion graphic`);
    const timelineFrame = placement.consumerStartFrame + frame / placement.consumerPlaybackRate;
    const data = {};
    for (const binding of placement.bindings) {
        if (binding.protocol === "caption_v1" ||
            binding.protocol === "transcription_v1")
            throw new Error(`Invalid vision artifact protocol ${binding.protocol}`);
        if (timelineFrame < (binding.fromFrame ?? binding.sourceStartFrame) ||
            timelineFrame >=
                (binding.toFrame ??
                    binding.sourceStartFrame + binding.sourceDurationFrames) ||
            timelineFrame < binding.sourceStartFrame ||
            timelineFrame >= binding.sourceStartFrame + binding.sourceDurationFrames)
            continue;
        const sourceTime = binding.image
            ? 0
            : binding.sourceInSeconds +
                ((timelineFrame - binding.sourceStartFrame) / placement.frameRate) *
                    binding.playbackRate;
        const sourceTick = Math.floor(sourceTime * 30 + 1e-7);
        const artifacts = binding.artifactIds.map((id) => bundle.artifacts[id]);
        const artifact = artifacts.find((value) => value && sourceTick >= value.start && sourceTick < value.end);
        if (!artifact)
            throw new Error(`Missing imported ${binding.protocol} analysis at source ${sourceTime}s`);
        let low = 0, high = artifact.frames.length;
        while (low < high) {
            const mid = (low + high) >>> 1;
            const sample = artifact.frames[mid];
            const time = artifact.version === 2 ? sample.sampleTime : sample.tick / 30;
            if (time === undefined)
                throw new Error("Imported analysis has no sample timestamp");
            if (time <= sourceTime + 1e-9)
                low = mid + 1;
            else
                high = mid;
        }
        const sample = artifact.frames[low - 1];
        if (!sample)
            throw new Error(`Missing imported ${binding.protocol} sample at source ${sourceTime}s`);
        (data[binding.protocol] ??= []).push({
            itemId: binding.sourceItemId,
            assetId: binding.sourceAssetId,
            sourceTick,
            item: binding.item,
            status: "ready",
            frame: sample,
            ...(artifact.configuration
                ? { configuration: artifact.configuration }
                : {}),
            model: artifact.model,
            sampleRate: artifact.hz,
        });
    }
    return { data: freezeAnalysisValue(data), space: placement.space };
}
export function motionGraphicAnalysisToLocalSpace(data, space) {
    const scale = Math.min(space.width / space.designWidth, space.height / space.designHeight);
    if (!Number.isFinite(scale) || scale <= 0)
        throw new Error("Invalid motion graphic analysis coordinate space");
    const angle = (-space.rotation * Math.PI) / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const cx = space.left + space.width / 2, cy = space.top + space.height / 2;
    return freezeAnalysisValue(Object.fromEntries(Object.entries(data).map(([key, samples]) => [
        key,
        samples.map((sample) => {
            const item = sample.item;
            const x = item.left +
                (item.width * (1 + item.cropLeft - item.cropRight)) / 2 -
                cx;
            const y = item.top +
                (item.height * (1 + item.cropTop - item.cropBottom)) / 2 -
                cy;
            const localX = (x * cos - y * sin + space.width / 2) / scale;
            const localY = (x * sin + y * cos + space.height / 2) / scale;
            const width = item.width / scale, height = item.height / scale;
            return {
                ...sample,
                item: {
                    ...item,
                    width,
                    height,
                    left: localX - (width * (1 + item.cropLeft - item.cropRight)) / 2,
                    top: localY - (height * (1 + item.cropTop - item.cropBottom)) / 2,
                    rotation: item.rotation - space.rotation,
                },
            };
        }),
    ])));
}
