import posix from "path-browserify";
import { motionGraphicAnalysisBundleSchema, } from "./contracts/motion-graphic-analysis.js";
export const MOTION_GRAPHIC_ANALYSIS_MAX_BYTES = 8 * 1024 * 1024;
const FOOTER = "\n/* Flux immutable analysis bundle v1 */\nexport const __fluxSpecialEffects = ";
export class MotionGraphicAnalysisError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "MotionGraphicAnalysisError";
    }
}
export function createMotionGraphicAnalysisEntry(originalCode, bundle) {
    if (/\b__fluxSpecialEffects\b/.test(originalCode))
        throw new MotionGraphicAnalysisError("invalid-bundle", "Original code uses reserved __fluxSpecialEffects identifier");
    const parsed = motionGraphicAnalysisBundleSchema.parse(bundle);
    const serialized = JSON.stringify(parsed);
    if (new TextEncoder().encode(serialized).byteLength >
        MOTION_GRAPHIC_ANALYSIS_MAX_BYTES)
        throw new MotionGraphicAnalysisError("invalid-bundle", "Imported analysis exceeds the 8 MiB runtime bundle limit");
    validateMotionGraphicAnalysisBundle(parsed);
    return originalCode + FOOTER + serialized + ";\n";
}
export function parseMotionGraphicAnalysisEntry(code) {
    const offset = code.lastIndexOf(FOOTER);
    if (offset === -1)
        return null;
    const tail = code.slice(offset + FOOTER.length);
    if (!tail.endsWith(";\n"))
        throw new MotionGraphicAnalysisError("invalid-bundle", "Modified analysis footer requires reimport");
    if (new TextEncoder().encode(tail).byteLength >
        MOTION_GRAPHIC_ANALYSIS_MAX_BYTES + 2)
        throw new MotionGraphicAnalysisError("invalid-bundle", "Imported analysis exceeds the 8 MiB runtime bundle limit");
    const bundle = motionGraphicAnalysisBundleSchema.parse(JSON.parse(tail.slice(0, -2)));
    validateMotionGraphicAnalysisBundle(bundle);
    return { originalCode: code.slice(0, offset), bundle };
}
function canonical(value) {
    if (Array.isArray(value))
        return `[${value.map(canonical).join(",")}]`;
    if (value !== null && typeof value === "object")
        return `{${Object.keys(value)
            .sort()
            .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
            .join(",")}}`;
    return JSON.stringify(value) ?? "undefined";
}
export function validateMotionGraphicAnalysisBundle(bundle) {
    const ids = new Set();
    for (const placement of bundle.placements) {
        if (ids.has(placement.consumerId))
            throw new MotionGraphicAnalysisError("invalid-bundle", `Duplicate analysis consumer ${placement.consumerId}`);
        ids.add(placement.consumerId);
        for (const binding of placement.bindings) {
            if (binding.protocol === "caption_v1" ||
                binding.protocol === "transcription_v1")
                throw new MotionGraphicAnalysisError("invalid-bundle", `Vision artifact cannot provide ${binding.protocol}`);
            const artifacts = binding.artifactIds
                .map((id) => {
                const artifact = bundle.artifacts[id];
                if (!artifact ||
                    artifact.effect !== binding.protocol ||
                    artifact.sourceKey !== binding.sourceKey ||
                    canonical(artifact.configuration) !==
                        canonical(binding.configuration))
                    throw new MotionGraphicAnalysisError("invalid-bundle", `Analysis artifact does not match ${binding.protocol}/${binding.sourceItemId}`);
                if (artifact.end <= artifact.start ||
                    artifact.end - artifact.start > 60)
                    throw new MotionGraphicAnalysisError("invalid-bundle", "Invalid analysis chunk range");
                if (artifact.version === 1 &&
                    (artifact.frames.length !== artifact.end - artifact.start ||
                        artifact.frames.some((frame, index) => frame.tick !== artifact.start + index ||
                            frame.sampleTime !== undefined)))
                    throw new MotionGraphicAnalysisError("invalid-bundle", "Incomplete version 1 analysis samples");
                let previous = -Infinity;
                for (const frame of artifact.frames) {
                    const time = artifact.version === 2 ? frame.sampleTime : frame.tick / 30;
                    if (time === undefined ||
                        time < artifact.start / 30 ||
                        time >= artifact.end / 30 ||
                        time <= previous ||
                        frame.tick !== Math.floor(time * 30 + 1e-7))
                        throw new MotionGraphicAnalysisError("invalid-bundle", "Invalid analysis sample timestamp");
                    previous = time;
                }
                if ((artifact.version === 2
                    ? artifact.frames[0].sampleTime
                    : artifact.frames[0].tick / 30) !==
                    artifact.start / 30)
                    throw new MotionGraphicAnalysisError("invalid-bundle", "Analysis chunk lacks its first sample");
                return artifact;
            })
                .sort((a, b) => a.start - b.start);
            if (artifacts.some((artifact) => artifact.model !== artifacts[0].model ||
                artifact.hz !== artifacts[0].hz))
                throw new MotionGraphicAnalysisError("invalid-bundle", "Mixed analysis provider models in one binding");
            for (let i = 1; i < artifacts.length; i++)
                if (artifacts[i].start < artifacts[i - 1].end)
                    throw new MotionGraphicAnalysisError("invalid-bundle", "Overlapping analysis chunks");
            const startFrame = Math.max(placement.consumerStartFrame, binding.sourceStartFrame, binding.fromFrame ?? -Infinity);
            const endFrame = Math.min(placement.consumerStartFrame + placement.consumerDurationFrames, binding.sourceStartFrame + binding.sourceDurationFrames, binding.toFrame ?? Infinity);
            if (endFrame <= startFrame)
                continue;
            const start = binding.image
                ? 0
                : (binding.sourceInSeconds +
                    ((startFrame - binding.sourceStartFrame) / placement.frameRate) *
                        binding.playbackRate) *
                    30;
            const end = binding.image
                ? 1
                : (binding.sourceInSeconds +
                    ((endFrame - binding.sourceStartFrame) / placement.frameRate) *
                        binding.playbackRate) *
                    30;
            let covered = start;
            for (const artifact of artifacts) {
                if (artifact.end <= covered)
                    continue;
                if (artifact.start > covered + 1e-7)
                    break;
                covered = artifact.end;
                if (covered + 1e-7 >= end)
                    break;
            }
            if (covered + 1e-7 < end)
                throw new MotionGraphicAnalysisError("missing-coverage", `Missing imported analysis coverage for ${binding.protocol}/${binding.sourceItemId}: ${covered / 30}–${end / 30}s`);
        }
    }
}
export function validateMotionGraphicAnalysisProject(project) {
    const pending = [project.state.timelineId];
    const visited = new Set();
    while (pending.length) {
        const timelineId = pending.pop();
        if (visited.has(timelineId))
            continue;
        visited.add(timelineId);
        const timeline = project.timelines[timelineId];
        if (!timeline)
            continue;
        for (const item of Object.values(timeline.items)) {
            if (item.type === "timeline")
                pending.push(item.assetId);
        }
        for (const item of Object.values(timeline.items)) {
            if (item.type !== "motion-graphic")
                continue;
            if (timeline.videoTracks.some((track) => track.hidden && track.items.includes(item.id)))
                continue;
            const asset = project.assets[item.assetId];
            if (asset?.type !== "motion-graphic" || !asset.analysis)
                continue;
            if (asset.analysis.status === "error")
                throw new MotionGraphicAnalysisError("dependency-error", asset.analysis.error ?? `Missing analysis for ${asset.id}`);
            const placement = asset.analysis.prepared?.find((value) => value.consumerId === item.id);
            if (!placement)
                throw new MotionGraphicAnalysisError("stale-binding", `Analysis placement ${item.id} must be prepared again`);
            const stale = (detail) => {
                throw new MotionGraphicAnalysisError("stale-binding", `Imported analysis ${item.id} requires reimport: ${detail}`);
            };
            if (placement.inputTracks &&
                canonical(placement.inputTracks) !==
                    canonical(timeline.videoTracks.map((track) => ({
                        id: track.id,
                        hidden: track.hidden ?? false,
                        items: track.items,
                    }))))
                stale("input track selection changed");
            if (project.frameRate !== placement.frameRate ||
                item.startFrame !== placement.consumerStartFrame ||
                item.durationFrames !== placement.consumerDurationFrames ||
                item.playbackRate !== placement.consumerPlaybackRate)
                stale("consumer timing changed");
            if (asset.width !== placement.space.designWidth ||
                asset.height !== placement.space.designHeight ||
                geometryChanged(item, placement.space))
                stale("consumer geometry changed");
            if (hasGeometryAnimation(item.animation))
                stale("animated consumer geometry is not prepared");
            for (const binding of placement.bindings) {
                const source = timeline.items[binding.sourceItemId];
                if (!source ||
                    !("assetId" in source) ||
                    source.assetId !== binding.sourceAssetId ||
                    !("left" in source))
                    stale(`source ${binding.sourceItemId} changed`);
                const typedSource = source;
                if (typedSource.startFrame !== binding.sourceStartFrame ||
                    typedSource.durationFrames !== binding.sourceDurationFrames ||
                    (typedSource.sourceIn ?? 0) / 1_000_000 !== binding.sourceInSeconds ||
                    (typedSource.speed?.rate ?? 1) !== binding.playbackRate ||
                    (typedSource.speed && typedSource.speed.mode !== "constant"))
                    stale(`source ${binding.sourceItemId} timing changed`);
                const sourceAsset = project.assets[binding.sourceAssetId];
                if (!sourceAsset ||
                    !("path" in sourceAsset) ||
                    typeof sourceAsset.path !== "string" ||
                    (binding.sourceContentSha256 === undefined &&
                        binding.sourcePath !== undefined &&
                        normalizeAnalysisPath(sourceAsset.path) !==
                            normalizeAnalysisPath(binding.sourcePath, asset.path)) ||
                    (binding.sourceContentSha256 !== undefined &&
                        (!("contentSha256" in sourceAsset) ||
                            sourceAsset.contentSha256 !== binding.sourceContentSha256)))
                    stale(`source ${binding.sourceItemId} media changed`);
                if (geometryChanged(typedSource, binding.item) ||
                    hasGeometryAnimation(typedSource.animation))
                    stale(`source ${binding.sourceItemId} geometry changed`);
            }
        }
    }
}
function geometryChanged(actual, expected) {
    return Object.entries(expected).some(([key, value]) => key !== "designWidth" &&
        key !== "designHeight" &&
        actual[key] !== value);
}
function hasGeometryAnimation(animation) {
    return (!!animation &&
        Object.keys(animation.tracks).some((key) => key.startsWith("crop") ||
            [
                "transform.x",
                "transform.y",
                "transform.width",
                "transform.height",
                "transform.rotation",
            ].includes(key)));
}
// Project media locations are resolved by the host before render conversion.
function normalizeAnalysisPath(path, relativeTo) {
    const portable = path.replaceAll("\\", "/");
    if (/^(?:\/|[a-z]:\/)/i.test(portable) || !relativeTo)
        return posix.normalize(portable);
    return posix.normalize(posix.join(posix.dirname(relativeTo.replaceAll("\\", "/")), portable));
}
