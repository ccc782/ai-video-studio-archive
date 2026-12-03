export { EASING_FAMILIES, EASING_PRESETS } from "../contracts/animation.js";
/** A step easing holds the left value until the next keyframe. */
export function isStepEasing(easing) {
    return easing === "step";
}
/** Invert the monotone X curve before sampling Y, including flat endpoint tangents. */
export function evaluateCubicBezier(points, progress) {
    if (progress <= 0 || progress >= 1)
        return Math.max(0, Math.min(1, progress));
    const [x1, y1, x2, y2] = points;
    const sample = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t ** 3;
    let low = 0, high = 1;
    for (let iteration = 0; iteration < 24; iteration++) {
        const parameter = (low + high) / 2;
        if (sample(parameter, x1, x2) < progress)
            low = parameter;
        else
            high = parameter;
    }
    return sample((low + high) / 2, y1, y2);
}
function bounceOut(t) {
    if (t < 1 / 2.75)
        return 7.5625 * t * t;
    if (t < 2 / 2.75) {
        t -= 1.5 / 2.75;
        return 7.5625 * t * t + 0.75;
    }
    if (t < 2.5 / 2.75) {
        t -= 2.25 / 2.75;
        return 7.5625 * t * t + 0.9375;
    }
    t -= 2.625 / 2.75;
    return 7.5625 * t * t + 0.984375;
}
function easeIn(family, t) {
    switch (family) {
        case "quad":
            return t * t;
        case "cubic":
            return t ** 3;
        case "quart":
            return t ** 4;
        case "quint":
            return t ** 5;
        case "sine":
            return 1 - Math.cos((t * Math.PI) / 2);
        case "expo":
            return 2 ** (10 * t - 10);
        case "circ":
            return 1 - Math.sqrt(Math.max(0, 1 - t * t));
        case "back":
            return 2.70158 * t ** 3 - 1.70158 * t * t;
        case "elastic":
            return (-(2 ** (10 * t - 10)) * Math.sin((10 * t - 10.75) * ((2 * Math.PI) / 3)));
        case "bounce":
            return 1 - bounceOut(1 - t);
    }
}
export function evaluateKeyframeEasing(easing, progress) {
    if (progress <= 0)
        return 0;
    if (progress >= 1)
        return 1;
    if (!easing || easing === "linear")
        return progress;
    if (typeof easing === "object")
        return evaluateCubicBezier([easing.x1, easing.y1, easing.x2, easing.y2], progress);
    switch (easing) {
        case "ease":
            return evaluateCubicBezier([0.25, 0.1, 0.25, 1], progress);
        case "ease-in":
            return evaluateCubicBezier([0.42, 0, 1, 1], progress);
        case "ease-out":
            return evaluateCubicBezier([0, 0, 0.58, 1], progress);
        case "ease-in-out":
            return evaluateCubicBezier([0.42, 0, 0.58, 1], progress);
    }
    const family = easing.slice(easing.lastIndexOf("-") + 1);
    if (easing.startsWith("ease-in-out-"))
        return progress < 0.5
            ? easeIn(family, progress * 2) / 2
            : 1 - easeIn(family, (1 - progress) * 2) / 2;
    if (easing.startsWith("ease-out-"))
        return 1 - easeIn(family, 1 - progress);
    return easeIn(family, progress);
}
