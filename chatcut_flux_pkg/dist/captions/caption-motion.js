import { getAttachedCaptionTokenIndex, isCaptionPunctuationOnly, } from "./caption-punctuation.js";
import { normalizeLegacyCaptionAnimation } from "./caption-animation-compat.js";
import { evaluateCubicBezier } from "../animation/easing.js";
const NAMED_EASINGS = {
    ease: [0.25, 0.1, 0.25, 1],
    "ease-in": [0.42, 0, 1, 1],
    "ease-in-out": [0.42, 0, 0.58, 1],
    "ease-out": [0, 0, 0.58, 1],
    linear: [0, 0, 1, 1],
};
export function getCaptionCssAnimationPhaseDurationMs(animation, phase) {
    return animation?.[phase]?.durationMs ?? 0;
}
export function sampleCaptionCssAnimation(animation, elapsedMs, activeDurationMs) {
    const state = getCaptionCssAnimationState(animation, elapsedMs, activeDurationMs);
    if (!animation || !state)
        return undefined;
    if (state === "before")
        return samplePhase(animation.enter, 0);
    if (state === "after")
        return samplePhase(animation.exit, 1);
    if (state === "rest")
        return undefined;
    const enterDuration = animation.enter?.durationMs ?? 0;
    const exitDuration = animation.exit?.durationMs ?? 0;
    const totalDuration = enterDuration + exitDuration;
    const scale = totalDuration > activeDurationMs ? activeDurationMs / totalDuration : 1;
    const effectiveEnterDuration = enterDuration * scale;
    const effectiveExitDuration = exitDuration * scale;
    if (state === "enter") {
        return samplePhase(animation.enter, elapsedMs / effectiveEnterDuration);
    }
    if (state === "exit") {
        return samplePhase(animation.exit, (elapsedMs - (activeDurationMs - effectiveExitDuration)) /
            effectiveExitDuration);
    }
    return undefined;
}
export function getCaptionCssAnimationState(animation, elapsedMs, activeDurationMs) {
    if (!animation ||
        !Number.isFinite(elapsedMs) ||
        !Number.isFinite(activeDurationMs) ||
        activeDurationMs <= 0) {
        return undefined;
    }
    if (elapsedMs < 0)
        return animation.enter ? "before" : "rest";
    if (elapsedMs > activeDurationMs)
        return animation.exit ? "after" : "rest";
    const enterDuration = animation.enter?.durationMs ?? 0;
    const exitDuration = animation.exit?.durationMs ?? 0;
    const totalDuration = enterDuration + exitDuration;
    const scale = totalDuration > activeDurationMs ? activeDurationMs / totalDuration : 1;
    const effectiveEnterDuration = enterDuration * scale;
    const effectiveExitDuration = exitDuration * scale;
    if (animation.enter && elapsedMs < effectiveEnterDuration)
        return "enter";
    if (animation.exit && elapsedMs >= activeDurationMs - effectiveExitDuration)
        return "exit";
    return "rest";
}
function samplePhase(phase, progress) {
    const easedProgress = applyEasing(phase.easing ?? "linear", progress);
    const [from, to, segmentProgress] = findKeyframeSegment(phase.keyframes, easedProgress);
    const opacity = interpolate(from.opacity ?? 1, to.opacity ?? 1, segmentProgress);
    const hasOpacity = phase.keyframes.some((keyframe) => keyframe.opacity !== undefined);
    const hasTransform = phase.keyframes.some((keyframe) => keyframe.transform !== undefined);
    const hasClipPath = phase.keyframes.some((keyframe) => keyframe.clipPath !== undefined);
    return {
        ...(hasClipPath
            ? { clipPath: interpolateClipPath(from, to, segmentProgress) }
            : {}),
        ...(hasOpacity ? { opacity } : {}),
        ...(hasTransform
            ? { transform: interpolateTransform(from, to, segmentProgress) }
            : {}),
    };
}
function interpolateClipPath(from, to, progress) {
    const fromInsets = parseClipPath(from.clipPath ?? "inset(0px 0px 0px 0px)");
    const toInsets = parseClipPath(to.clipPath ?? "inset(0px 0px 0px 0px)");
    return `inset(${fromInsets
        .map((value, index) => interpolateLength(value, toInsets[index], progress))
        .join(" ")})`;
}
function parseClipPath(value) {
    const parts = /^inset\(([^()]*)\)$/.exec(value)[1].split(" ");
    return [parts[0], parts[1], parts[2], parts[3]];
}
function findKeyframeSegment(keyframes, progress) {
    for (let index = 1; index < keyframes.length; index += 1) {
        const to = keyframes[index];
        if (progress <= to.offset) {
            const from = keyframes[index - 1];
            return [from, to, (progress - from.offset) / (to.offset - from.offset)];
        }
    }
    if (progress > 1) {
        const from = keyframes.at(-2);
        const to = keyframes.at(-1);
        return [from, to, (progress - from.offset) / (to.offset - from.offset)];
    }
    const last = keyframes.at(-1);
    return [last, last, 0];
}
function interpolateTransform(from, to, progress) {
    const translateX = interpolateLength(from.transform?.translateX, to.transform?.translateX, progress);
    const translateY = interpolateLength(from.transform?.translateY, to.transform?.translateY, progress);
    const scale = interpolate(from.transform?.scale ?? 1, to.transform?.scale ?? 1, progress);
    const rotate = interpolate(from.transform?.rotate ?? 0, to.transform?.rotate ?? 0, progress);
    return `translateX(${translateX}) translateY(${translateY}) scale(${formatNumber(scale)}) rotate(${formatNumber(rotate)}deg)`;
}
function interpolateLength(from, to, progress) {
    const left = from ? parseLength(from) : undefined;
    const right = to ? parseLength(to) : undefined;
    const unit = left?.unit ?? right?.unit ?? "px";
    if (left && right && left.unit !== right.unit) {
        if (progress === 0)
            return from;
        if (progress === 1)
            return to;
        return formatMixedUnitLength(left, right, progress);
    }
    return `${formatNumber(interpolate(left?.value ?? 0, right?.value ?? 0, progress))}${unit}`;
}
function formatMixedUnitLength(from, to, progress) {
    const fromTerm = `${formatNumber(from.value * (1 - progress))}${from.unit}`;
    const toValue = to.value * progress;
    const operator = toValue < 0 ? " - " : " + ";
    return `calc(${fromTerm}${operator}${formatNumber(Math.abs(toValue))}${to.unit})`;
}
function parseLength(value) {
    const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(em|px|%)$/i.exec(value);
    return {
        unit: match[2].toLowerCase(),
        value: Number(match[1]),
    };
}
function applyEasing(easing, progress) {
    if (easing === "linear")
        return progress;
    const points = NAMED_EASINGS[easing] ?? parseCubicBezier(easing);
    if (!points || progress <= 0 || progress >= 1)
        return progress;
    return evaluateCubicBezier(points, progress);
}
function parseCubicBezier(value) {
    const match = /^cubic-bezier\(([^,]+), ([^,]+), ([^,]+), ([^)]+)\)$/.exec(value);
    return match
        ? [
            Number(match[1]),
            Number(match[2]),
            Number(match[3]),
            Number(match[4]),
        ]
        : null;
}
function interpolate(from, to, progress) {
    return from + (to - from) * progress;
}
function formatNumber(value) {
    const rounded = Math.round(value * 1_000_000) / 1_000_000;
    return String(Object.is(rounded, -0) ? 0 : rounded);
}
/** Millisecond clock; visibility never alters the measured word layout. */
export function sampleCaptionWordPresentation(input) {
    const start = input.progressive
        ? Math.max(input.pageStartMs, input.startMs)
        : input.pageStartMs;
    return {
        ...(input.animation ? { display: "inline-block" } : {}),
        ...sampleCaptionCssAnimation(input.animation ?? undefined, input.timeMs - start, input.pageEndMs - start),
        ...(input.progressive && input.timeMs < start
            ? { visibility: "hidden" }
            : {}),
    };
}
export function getCaptionCueAnimationBoundary({ activeTokenIndex, tokens, }) {
    const activeToken = getAttachedCaptionTokenIndex(tokens, activeTokenIndex);
    const substantive = tokens.flatMap((token, index) => token.highlight === false ||
        token.text.trim() === "" ||
        isCaptionPunctuationOnly(token.text)
        ? []
        : [index]);
    return {
        suppressEnterTransform: activeToken === substantive[0],
        suppressExitTransform: activeToken === substantive.at(-1),
    };
}
export function resolveCaptionTokenActiveWindow({ activeTokenIndex, tokens, time, windowEnd, }) {
    const active = tokens[activeTokenIndex];
    if (!active)
        return undefined;
    const attachedIndex = getAttachedCaptionTokenIndex(tokens, activeTokenIndex);
    const tokenIndex = tokens[attachedIndex] ? attachedIndex : activeTokenIndex;
    const token = tokens[tokenIndex];
    let end = token.end;
    for (let index = tokenIndex + 1; index < tokens.length; index++) {
        const candidate = tokens[index];
        if (getAttachedCaptionTokenIndex(tokens, index) === tokenIndex) {
            end = Math.max(end, candidate.end);
            continue;
        }
        if (candidate.hidden !== true &&
            candidate.highlight !== false &&
            candidate.text.trim() !== "" &&
            !isCaptionPunctuationOnly(candidate.text)) {
            end = candidate.start;
            break;
        }
    }
    return {
        activeDurationMs: Math.max(0, Math.min(windowEnd, end) - token.start) / 1000,
        elapsedMs: (time - token.start) / 1000,
    };
}
export function sampleCaptionActiveTokenAnimation({ animation, elapsedMs, activeDurationMs, suppressEnterTransform = false, suppressExitTransform = false, }) {
    const canonical = normalizeLegacyCaptionAnimation(animation);
    const elapsed = Math.max(0, Math.min(elapsedMs, activeDurationMs));
    const sample = sampleCaptionCssAnimation(canonical, elapsed, activeDurationMs);
    const state = getCaptionCssAnimationState(canonical, elapsed, activeDurationMs);
    if (sample?.transform !== undefined &&
        ((state === "enter" && suppressEnterTransform) ||
            (state === "exit" && suppressExitTransform))) {
        const { transform: _transform, ...staticSample } = sample;
        return staticSample;
    }
    return sample;
}
