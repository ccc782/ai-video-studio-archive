function clampColorChannel(value) {
    if (!Number.isFinite(value))
        return 0;
    return Math.max(0, Math.min(255, Math.round(value)));
}
function clampOpacity(value, fallback = 1) {
    if (!Number.isFinite(value))
        return fallback;
    return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}
function toHex(value) {
    return value.toString(16).padStart(2, "0");
}
export function formatRgba(hex, opacity) {
    const parsed = parseCssColor(hex);
    const r = parseInt(parsed.hex.slice(1, 3), 16);
    const g = parseInt(parsed.hex.slice(3, 5), 16);
    const b = parseInt(parsed.hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${clampOpacity(opacity)})`;
}
export function parseCssColor(color) {
    const trimmed = color.trim();
    const shortHexMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
    if (shortHexMatch) {
        const [r, g, b] = shortHexMatch[1].split("");
        return {
            hex: `#${r}${r}${g}${g}${b}${b}`.toLowerCase(),
            opacity: 1,
        };
    }
    const hexMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
    if (hexMatch) {
        return { hex: `#${hexMatch[1].toLowerCase()}`, opacity: 1 };
    }
    const rgbaMatch = /rgba?\(([^)]+)\)/.exec(trimmed);
    if (!rgbaMatch) {
        return { hex: "#000000", opacity: 1 };
    }
    const parts = rgbaMatch[1].split(",").map((part) => part.trim());
    const r = clampColorChannel(Number(parts[0]));
    const g = clampColorChannel(Number(parts[1]));
    const b = clampColorChannel(Number(parts[2]));
    const opacity = parts[3] === undefined ? 1 : clampOpacity(Number(parts[3]));
    return {
        hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
        opacity,
    };
}
