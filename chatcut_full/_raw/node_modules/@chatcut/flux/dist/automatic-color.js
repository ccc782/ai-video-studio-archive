const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const linear = Float64Array.from({ length: 256 }, (_, i) => {
    const x = i / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
});
// Center-aligned bilinear sampling in encoded sRGB. Weight straight RGB by
// coverage so hidden colors in transparent pixels do not bias the analysis.
function sampleGrid(raster, width, height, visit) {
    for (let y = 0; y < height; y++) {
        const sy = clamp(((y + 0.5) * raster.height) / height - 0.5, 0, raster.height - 1);
        const iy = Math.floor(sy);
        const fy = sy - iy;
        for (let x = 0; x < width; x++) {
            const sx = clamp(((x + 0.5) * raster.width) / width - 0.5, 0, raster.width - 1);
            const ix = Math.floor(sx);
            const fx = sx - ix;
            let a = 0, r = 0, g = 0, b = 0;
            for (let dy = 0; dy <= 1; dy++) {
                for (let dx = 0; dx <= 1; dx++) {
                    const i = 4 *
                        (Math.min(iy + dy, raster.height - 1) * raster.width +
                            Math.min(ix + dx, raster.width - 1));
                    const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * raster.data[i + 3];
                    a += w;
                    r += w * raster.data[i];
                    g += w * raster.data[i + 1];
                    b += w * raster.data[i + 2];
                }
            }
            if (a > 0)
                visit(Math.round(r / a), Math.round(g / a), Math.round(b / a), x, y);
        }
    }
}
function percentile(hist, count, fraction) {
    const target = Math.max(1, Math.ceil(count * fraction));
    let sum = 0;
    for (let i = 0; i < 256; i++) {
        sum += hist[i];
        if (sum >= target)
            return i;
    }
    return 255;
}
function topTail(hist, count) {
    let n = 0, sum = 0;
    for (let i = 255; i >= 0; i--) {
        n += hist[i];
        sum += i * hist[i];
        if (n >= count * 0.05)
            return { cutoff: i, mean: sum / n };
    }
    return { cutoff: 0, mean: 0 };
}
function moments(samples) {
    let y = 0, u = 0, v = 0;
    for (const p of samples) {
        y += p.y;
        u += p.u;
        v += p.v;
    }
    const n = samples.length;
    y /= n;
    u /= n;
    v /= n;
    let uu = 0, uv = 0, vv = 0;
    for (const p of samples) {
        uu += (p.u - u) ** 2;
        uv += (p.u - u) * (p.v - v);
        vv += (p.v - v) ** 2;
    }
    const d = Math.max(1, n - 1);
    return { y: y / 255, u, v, uu: uu / d, uv: uv / d, vv: vv / d };
}
function matchBands(raster) {
    const scale = Math.min(1, 680 / Math.max(raster.width, raster.height));
    const width = Math.max(1, Math.round(raster.width * scale));
    const height = Math.max(1, Math.round(raster.height * scale));
    const hist = new Uint32Array(256);
    const samples = [];
    let count = 0;
    let fallback;
    sampleGrid(raster, width, height, (r, g, b, x, y) => {
        const light = luma(r, g, b);
        const code = Math.round(light);
        if ((x + y * width) % 20 === 0) {
            hist[code]++;
            count++;
        }
        if ((x % 20 === 0 && y % 20 === 0) || !fallback) {
            const chroma = (value) => clamp(Math.round(value + 127.5), 0, 255) / 255 - 0.5;
            const p = {
                y: code,
                u: chroma(0.492 * (b - light)),
                v: chroma(0.877 * (r - light)),
            };
            fallback ??= p;
            if (x % 20 === 0 && y % 20 === 0)
                samples.push(p);
        }
    });
    if (!fallback)
        throw new Error("The selected frame is transparent");
    if (!samples.length)
        samples.push(fallback);
    if (!count) {
        hist[fallback.y] = 1;
        count = 1;
    }
    const q = (f) => percentile(hist, count, f);
    const band = (low, high) => {
        const group = samples.filter((p) => p.y >= low && p.y <= high);
        return moments(group.length ? group : samples);
    };
    return [
        band(0, q(7 / 15)),
        band(q(4 / 15), q(11 / 15)),
        band(q(8 / 15), 255),
    ];
}
// Rounded control points in ten-percentile score intervals. These smooth
// empirical response curves are independent of any installed editor or model.
const curves = {
    brightness: [20, 16, 12, 8, 5, 2, 0, -2, -3, -4, -5],
    contrast: [45, 30, 20, 13, 10, 8, 5, 0, -5, -7, -8],
    highlights: [35, 22, 18, 14, 10, 9, 8, 3, 0, -4, -8],
    shadows: [-20, -12, -7, -4, -3, -2, -2, -1, 1, 2, 3],
    saturation: [16, 12, 9, 6, 4, 2, 0, -2, -3, -4, -5],
    whites: [20, 15, 12.5, 10, 7.5, 6, 5, 2, 0, -1, -2],
    blacks: [-12, -8, -6, -4, -2, -1, -0.5, 0, 1, 1.5, 2],
};
function response(key, score) {
    const t = clamp(score / 10, 0, 10);
    const i = Math.min(9, Math.floor(t));
    const values = curves[key];
    return values[i] + (t - i) * (values[i + 1] - values[i]);
}
function balance(q, neutral) {
    return -10 * Math.sin(Math.PI * Math.tanh(1.5 * (q - neutral)));
}
export function analyzeColorFrame(raster) {
    if (!Number.isSafeInteger(raster.width) ||
        !Number.isSafeInteger(raster.height) ||
        raster.width <= 0 ||
        raster.height <= 0 ||
        raster.data.length !== raster.width * raster.height * 4)
        throw new Error("Expected a nonempty RGBA frame");
    const hist = Array.from({ length: 5 }, () => new Uint32Array(256));
    const [lights, reds, greens, blues, ys] = hist;
    const redByLight = new Float64Array(256), blueByLight = new Float64Array(256);
    let count = 0, sum = 0, squared = 0, sumY = 0, saturation = 0, colored = 0;
    const landscape = raster.width > raster.height;
    sampleGrid(raster, landscape ? 240 : 180, landscape ? 180 : 240, (r, g, b) => {
        const y = luma(r, g, b);
        const lum = 0.212671 * linear[r] + 0.71516 * linear[g] + 0.072169 * linear[b];
        const l = clamp(Math.round(2.55 * (lum > 0.00885645 ? 116 * Math.cbrt(lum) - 16 : 903.3 * lum)), 0, 255);
        lights[l]++;
        reds[r]++;
        greens[g]++;
        blues[b]++;
        ys[Math.round(y)]++;
        redByLight[l] += r;
        blueByLight[l] += b;
        count++;
        sum += l;
        squared += l * l;
        sumY += y;
        const peak = Math.max(r, g, b), floor = Math.min(r, g, b);
        if (peak > floor) {
            saturation += (peak - floor) / peak;
            colored++;
        }
    });
    if (!count)
        throw new Error("The selected frame is transparent");
    const fraction = (a, b) => lights.subarray(a, b + 1).reduce((n, v) => n + v, 0) / count;
    const mean = sum / count, brightnessScore = mean / 2.55;
    const contrastScore = mean
        ? (100 * Math.sqrt(Math.max(0, squared / count - mean * mean))) / mean
        : 0;
    const high = 200 * fraction(170, 255);
    const shadow = (200 / count) *
        lights.subarray(0, 70).reduce((n, v, i) => n + (v * 70) / (70 + i), 0);
    const nearBlack = fraction(0, 9), nearWhite = fraction(242, 254);
    let brightness = response("brightness", brightnessScore);
    let contrast = response("contrast", contrastScore);
    let highlights = response("highlights", high);
    let shadows = response("shadows", shadow);
    if (fraction(0, 99) > 0.8 && fraction(0, 40) < 0.5) {
        highlights -= Math.max(0, brightness) / 2;
    }
    else if (fraction(150, 254) < 0.11 && fraction(0, 40) > 0.02) {
        if (brightness > 0)
            brightness = Math.max(0, brightness - 0.05 * Math.max(0, highlights));
    }
    else if (fraction(0, 99) < 0.11 && fraction(220, 254) > 0.02) {
        brightness -= 0.2 * shadows;
    }
    else {
        if (highlights > 7)
            highlights += contrast > 0 ? -contrast : 0.75 * contrast;
        if (contrast > 0 && shadows < -15)
            shadows += 0.55 * contrast;
        if (contrast < 0 && shadows > -3)
            shadows -= 0.75 * contrast;
        brightness = response("brightness", brightnessScore +
            (0.6 * contrast) / (1 + Math.exp(-0.1 * (brightnessScore - 45))));
    }
    const deep = nearBlack > 0.0175 && shadows < -5;
    const bright = nearWhite > 0.014 && highlights > 10;
    if (deep)
        shadows *= 0.5;
    if (bright)
        highlights *= 0.5;
    if (deep || bright)
        contrast *= 0.5;
    const green = topTail(greens, count).mean;
    const whiteBin = Math.max(175, topTail(lights, count).cutoff);
    const blue = blueByLight[whiteBin];
    return {
        bands: matchBands(raster),
        mean: sumY / count / 255,
        black: percentile(ys, count, 0.02) / 255,
        white: percentile(ys, count, 0.98) / 255,
        estimates: {
            brightness: clamp(brightness, -50, 50),
            contrast,
            highlights: clamp(highlights, -50, 50),
            shadows: clamp(shadows, -50, 50),
            saturation: response("saturation", colored ? (saturation * 100) / colored : 0),
            tint: balance(green
                ? (topTail(reds, count).mean + topTail(blues, count).mean) / green
                : 2, 2),
            temperature: balance(blue ? redByLight[whiteBin] / blue : 1, 1),
            whites: response("whites", high / 2 + brightnessScore / 4 + 200 * nearWhite) /
                4,
            blacks: response("blacks", shadow / 2 + brightnessScore / 4 + 200 * nearBlack) /
                2,
        },
    };
}
export function createAutomaticColor(source) {
    return {
        source,
        match: { enabled: false, strength: 80 },
        correction: { enabled: false, strength: 80 },
        smart: {
            enabled: false,
            mode: "general",
            generalStrength: 80,
            degrayStrength: 80,
        },
    };
}
