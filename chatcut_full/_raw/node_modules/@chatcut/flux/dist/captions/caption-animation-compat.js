function formatNumber(value) {
    const rounded = Math.round(value * 1_000_000) / 1_000_000;
    return String(Object.is(rounded, -0) ? 0 : rounded);
}
const CUBIC_BEZIER_PATTERN = /^cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^\)]+)\s*\)$/i;
export function normalizeCaptionCssEasing(value) {
    const normalized = value.trim().toLowerCase();
    if (["linear", "ease", "ease-in", "ease-out", "ease-in-out"].includes(normalized)) {
        return normalized;
    }
    const match = CUBIC_BEZIER_PATTERN.exec(normalized);
    if (!match)
        return null;
    const values = match.slice(1).map((part) => Number(part.trim()));
    if (values.length !== 4 ||
        values.some((part) => !Number.isFinite(part)) ||
        values[0] < 0 ||
        values[0] > 1 ||
        values[2] < 0 ||
        values[2] > 1) {
        return null;
    }
    return `cubic-bezier(${values.map(formatNumber).join(", ")})`;
}
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
export function normalizeLegacyCaptionAnimation(value) {
    if (!isRecord(value) || !Object.hasOwn(value, "carryOver"))
        return value;
    const timing = value.carryOver;
    if (!isRecord(timing) ||
        Object.keys(timing).some((key) => key !== "durationMs" && key !== "easing") ||
        typeof timing.durationMs !== "number" ||
        !Number.isInteger(timing.durationMs) ||
        timing.durationMs < 1 ||
        timing.durationMs > 2000 ||
        (timing.easing !== undefined &&
            (typeof timing.easing !== "string" ||
                normalizeCaptionCssEasing(timing.easing) === null)))
        return value;
    const { carryOver: _carryOver, ...canonical } = value;
    if (canonical.enter !== undefined || canonical.exit !== undefined)
        return canonical;
    // Retired moving highlights migrate to the Web preset's canonical wipe.
    return {
        ...canonical,
        enter: {
            durationMs: 140,
            easing: "ease-out",
            keyframes: [
                { offset: 0, clipPath: "inset(0px 100% 0px 0px)" },
                { offset: 1, clipPath: "inset(0px 0px 0px 0px)" },
            ],
        },
        exit: {
            durationMs: 100,
            easing: "ease-in",
            keyframes: [
                { offset: 0, clipPath: "inset(0px 0px 0px 0px)" },
                { offset: 1, clipPath: "inset(0px 0px 0px 100%)" },
            ],
        },
    };
}
