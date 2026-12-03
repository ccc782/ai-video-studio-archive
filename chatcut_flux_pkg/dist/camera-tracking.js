import { cameraCoverScale, inverseCameraRotation, } from "./camera-framing.js";
import { outputTimeAtSource } from "./speed-curve.js";
export const CAMERA_TRACKING_EFFECT_ID = "builtin:effect-camera-tracking";
function center(rect) {
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
}
function sameValue(a, b) {
    return typeof a === "number" || typeof b === "number"
        ? a === b
        : a[0] === b[0] && a[1] === b[1];
}
function cameraTrack(points, key) {
    const track = { timing: "microseconds", points: [] };
    for (let i = 0; i < points.length; ++i) {
        const point = points[i];
        const previous = points[i - 1];
        const next = points[i + 1];
        const endOfPass = next !== undefined && next.pass !== point.pass;
        // Preserve the end of a hold and the cut to an independently selected target.
        if (!endOfPass &&
            previous?.pass === point.pass &&
            sameValue(previous[key], point[key]) &&
            (!next || sameValue(next[key], point[key])))
            continue;
        track.points.push({
            time: point.time,
            value: point[key],
            ...(endOfPass && { easing: "step" }),
        });
    }
    return track;
}
function fitScales(points, reference, aspect) {
    const count = points.some((point) => point.rotationCompensation !== 0)
        ? 101
        : 1;
    const fixed = Array(count).fill(1);
    const keepSize = [...fixed];
    for (const point of points) {
        for (let strength = 0; strength < count; ++strength) {
            const rotation = inverseCameraRotation((point.rotationCompensation * strength) / 100, aspect);
            const cover = cameraCoverScale(reference, point.targetCenter, rotation);
            const fixedCover = point.customFraming ? Math.min(2, cover) : cover;
            fixed[strength] = Math.max(fixed[strength], fixedCover);
            keepSize[strength] = Math.max(keepSize[strength], point.customFraming ? fixedCover : cover / point.sizeCompensation);
        }
    }
    return { fixed, keepSize };
}
function localMean(values, index, radius) {
    let sum = 0;
    for (let offset = -radius; offset <= radius; ++offset) {
        sum += values[Math.max(0, Math.min(values.length - 1, index + offset))];
    }
    return sum / (2 * radius + 1);
}
function holdMissing(points, seedIndex) {
    for (const direction of [-1, 1]) {
        let held = points[seedIndex];
        for (let i = seedIndex + direction; i >= 0 && i < points.length; i += direction) {
            const point = points[i];
            if (point.located) {
                held = point;
                continue;
            }
            point.targetCenter = held.targetCenter;
            point.sizeCompensation = held.sizeCompensation;
            point.fittedSizeCompensation = held.fittedSizeCompensation;
            point.rotationCompensation = held.rotationCompensation;
        }
    }
}
function fitCustomSizes(points, zoom) {
    const crop = [];
    const fittedCrop = [];
    for (const point of points) {
        const areaRatio = 1 / (point.sizeCompensation * point.sizeCompensation);
        crop.push(Math.max(0.5, Math.min(3, areaRatio)));
        fittedCrop.push(Math.max(0.5, Math.min(0.9, areaRatio / zoom)));
    }
    for (let i = 0; i < points.length; ++i) {
        points[i].sizeCompensation = 1 / localMean(crop, i, 7);
        points[i].fittedSizeCompensation = 1 / localMean(fittedCrop, i, 7);
    }
}
function refinePersonMotion(points, seedIndex) {
    // Start each tracking direction at the picked frame. Sudden landmark turns
    // advance one tenth of the angle; the camera itself rolls at most 9 degrees.
    for (const direction of [-1, 1]) {
        let previous = 0;
        for (let i = seedIndex + direction; i >= 0 && i < points.length; i += direction) {
            const point = points[i];
            if (point.located) {
                const wrapped = (point.rotationCompensation - previous) % 180;
                const delta = wrapped > 90
                    ? wrapped - 180
                    : wrapped < -90
                        ? wrapped + 180
                        : wrapped;
                previous = Math.max(-9, Math.min(9, previous + delta / (Math.abs(delta) > 3 ? 10 : 1)));
            }
            point.rotationCompensation = previous;
        }
    }
    const xs = points.map((point) => point.targetCenter[0]);
    const ys = points.map((point) => point.targetCenter[1]);
    const extents = points.map((point) => 1 / point.sizeCompensation);
    const angles = points.map((point) => point.rotationCompensation);
    const smoothedExtents = extents.map((_, i) => localMean(extents, i, 7));
    // The 11.7 reference shot holds a smaller, typical subject extent across the
    // shot. Use observed frames so a prolonged loss cannot change that framing.
    const observedExtents = smoothedExtents
        .filter((_, i) => points[i].located)
        .sort((a, b) => a - b);
    const targetExtent = observedExtents[Math.floor((observedExtents.length - 1) / 5)];
    for (let i = 0; i < points.length; ++i) {
        const point = points[i];
        if (points.length >= 3)
            point.targetCenter = [localMean(xs, i, 1), localMean(ys, i, 1)];
        if (points.length >= 15) {
            point.sizeCompensation = targetExtent / smoothedExtents[i];
            point.rotationCompensation = localMean(angles, i, 7);
        }
    }
}
function cameraPoints(item, pass, index) {
    const seed = pass.samples.find((sample) => sample.sourceTimestamp === pass.seedTimestamp);
    if (!seed?.rect)
        return null;
    const reference = pass.referenceRect ?? seed.rect;
    const referenceArea = reference.width * reference.height;
    let rect = pass.samples.find((sample) => sample.rect)?.rect ?? seed.rect;
    let size = 1;
    let rotation = 0;
    let seedIndex = 0;
    const points = [];
    for (const sample of pass.samples) {
        if (sample.rect) {
            rect = sample.rect;
            if (seed.subjectExtent !== undefined && seed.subjectExtent > 0) {
                if (sample.subjectExtent !== undefined && sample.subjectExtent > 0) {
                    size = seed.subjectExtent / sample.subjectExtent;
                }
            }
            else {
                size = Math.sqrt(referenceArea / (rect.width * rect.height));
            }
            if (pass.part !== "custom" &&
                seed.rotationDegrees !== undefined &&
                sample.rotationDegrees !== undefined) {
                rotation = seed.rotationDegrees - sample.rotationDegrees;
            }
        }
        const point = {
            customFraming: pass.part === "custom" ? 1 : 0,
            fittedSizeCompensation: 1,
            located: sample.rect !== null,
            pass: index,
            rotationCompensation: rotation,
            sizeCompensation: size,
            targetCenter: center(rect),
            time: outputTimeAtSource(item, sample.sourceTimestamp),
        };
        // Distinct source PTS can round to the same output microsecond.
        if (points.at(-1)?.time === point.time)
            points[points.length - 1] = point;
        else
            points.push(point);
        if (sample === seed)
            seedIndex = points.length - 1;
    }
    holdMissing(points, seedIndex);
    if (pass.part !== "custom") {
        refinePersonMotion(points, seedIndex);
        holdMissing(points, seedIndex);
    }
    if (points[0].time > points.at(-1).time) {
        points.reverse();
        seedIndex = points.length - 1 - seedIndex;
    }
    return { points, reference, seedIndex };
}
/** Bake selected source observations on the full-length Item Effect clock. */
export function buildCameraTrackingPath({ item, width, height, continuations = [], ...first }) {
    if (!(width > 0 && height > 0))
        return null;
    const initial = cameraPoints(item, first, 0);
    if (!initial)
        return null;
    const referenceCenter = center(initial.reference);
    let points = initial.points;
    const segments = [initial];
    for (const [i, pass] of continuations.entries()) {
        const continuation = cameraPoints(item, pass, i + 1);
        if (!continuation)
            return null;
        const added = continuation.points;
        const start = added[0].time;
        const end = added.at(-1).time;
        points = [
            ...points.filter((point) => point.time < start),
            ...added,
            ...points.filter((point) => point.time > end),
        ];
        segments.push(continuation);
    }
    const fit = fitScales(points, referenceCenter, width / height);
    const hasCustom = points.some((point) => point.customFraming);
    if (hasCustom) {
        for (const segment of segments) {
            if (segment.points[0].customFraming) {
                fitCustomSizes(segment.points, Math.min(2, fit.fixed[0]));
                holdMissing(segment.points, segment.seedIndex);
            }
        }
    }
    return {
        animation: {
            tracks: {
                "properties.targetCenter": cameraTrack(points, "targetCenter"),
                "properties.sizeCompensation": cameraTrack(points, "sizeCompensation"),
                "properties.rotationCompensation": cameraTrack(points, "rotationCompensation"),
                ...(hasCustom && {
                    "properties.customFraming": cameraTrack(points, "customFraming"),
                    "properties.fittedSizeCompensation": cameraTrack(points, "fittedSizeCompensation"),
                }),
            },
        },
        propertyOverrides: { referenceCenter, fitScales: fit },
    };
}
