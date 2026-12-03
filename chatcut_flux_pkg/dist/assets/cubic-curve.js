/*!
 * SPDX-FileCopyrightText: 2005 Casper Boemann <cbr@boemann.dk>
 * SPDX-FileCopyrightText: 2009 Dmitry Kazakov <dimula73@gmail.com>
 * SPDX-FileCopyrightText: 2010 Cyrille Berger <cberger@cberger.net>
 * SPDX-License-Identifier: GPL-3.0-only OR LicenseRef-KDE-Accepted-GPL
 *
 * TypeScript adaptation of Kdenlive's KisCubicSpline/KisTridiagonalSystem and
 * KisCubicCurve::Data::value, pinned at ef79042e8c4ac1622d8316ec21d7fbd0cbd2d412.
 * Source: src/assets/view/widgets/curves/cubic/kis_cubic_curve.cpp
 */
// A 256-wide coefficient texture fits the guaranteed WebGL2/GLES3 3D limit.
export const MAX_CURVE_POINTS = 256;
export const IDENTITY_CURVE_POINTS = Object.freeze([
    Object.freeze({ x: 0, y: 0 }),
    Object.freeze({ x: 1, y: 1 }),
]);
export class CubicCurveError extends Error {
    code = "invalid-point";
    static fromCode(code) {
        const error = new CubicCurveError(`Invalid curve: ${code}`);
        error.code = code;
        error.name = "CubicCurveError";
        return error;
    }
}
export function validateCurvePoints(value, periodic = false) {
    if (!Array.isArray(value) ||
        value.length < 2 ||
        value.length > MAX_CURVE_POINTS)
        return { ok: false, code: "invalid-point-count" };
    let previous = -1;
    for (const point of value) {
        if (!point ||
            typeof point !== "object" ||
            typeof point.x !== "number" ||
            typeof point.y !== "number" ||
            !Number.isFinite(point.x) ||
            !Number.isFinite(point.y) ||
            point.x < 0 ||
            point.x > 1 ||
            point.y < 0 ||
            point.y > 1)
            return { ok: false, code: "invalid-point" };
        if (point.x <= previous)
            return { ok: false, code: "unordered-points" };
        // Reject coordinates that collapse on the GPU, without a spacing grid.
        // Subnormal x can flush to zero in GLES arithmetic.
        if ((point.x > 0 && Math.fround(point.x) < 2 ** -126) ||
            Math.fround(point.x) <= Math.fround(previous) ||
            (previous >= 0 &&
                Math.fround(point.x) - Math.fround(previous) < 2 ** -126))
            return { ok: false, code: "unrepresentable-x" };
        previous = point.x;
    }
    if (periodic &&
        (value[0].x !== 0 || value.at(-1).x !== 1 || value[0].y !== value.at(-1).y))
        return { ok: false, code: "open-periodic-curve" };
    return { ok: true, points: value };
}
/** KDE natural cubic by default; periodic boundary conditions for hue curves. */
export function createCubicCurve(value, periodic = false) {
    const validation = validateCurvePoints(value, periodic);
    if (!validation.ok)
        throw CubicCurveError.fromCode(validation.code);
    const points = Object.freeze(value.map((point) => Object.freeze({ ...point })));
    const intervals = points.length - 1;
    const h = points.slice(1).map((point, i) => point.x - points[i].x);
    const second = new Array(points.length).fill(0);
    // Solve the interior second derivatives with KDE's tridiagonal recurrence.
    const size = intervals - 1;
    if (periodic) {
        const closed = periodicSecondDerivatives(points, h);
        for (let i = 0; i < closed.length; i++)
            second[i] = closed[i];
        second[intervals] = second[0];
    }
    else if (size > 0) {
        const diagonal = h.slice(0, -1).map((width, i) => 2 * (width + h[i + 1]));
        const rhs = h
            .slice(0, -1)
            .map((width, i) => 6 *
            ((points[i + 2].y - points[i + 1].y) / h[i + 1] -
                (points[i + 1].y - points[i].y) / width));
        if (size === 1) {
            second[1] = rhs[0] / diagonal[0];
        }
        else {
            const alpha = new Array(size).fill(0);
            const beta = new Array(size).fill(0);
            alpha[1] = -h[1] / diagonal[0];
            beta[1] = rhs[0] / diagonal[0];
            for (let i = 1; i < size - 1; i++) {
                const denominator = h[i] * alpha[i] + diagonal[i];
                alpha[i + 1] = -h[i + 1] / denominator;
                beta[i + 1] = (rhs[i] - h[i] * beta[i]) / denominator;
            }
            second[size] =
                (rhs[size - 1] - h[size - 1] * beta[size - 1]) /
                    (diagonal[size - 1] + h[size - 1] * alpha[size - 1]);
            for (let i = size - 2; i >= 0; i--)
                second[i + 1] = alpha[i + 1] * second[i + 2] + beta[i + 1];
        }
    }
    const segments = Object.freeze(h.map((width, i) => {
        const d = (second[i + 1] - second[i]) / width;
        const b = -0.5 * second[i] * width -
            (d * width * width) / 6 +
            (points[i + 1].y - points[i].y) / width;
        const coefficients = [
            points[i].y,
            b * width,
            0.5 * second[i] * width * width,
            (d * width * width * width) / 6,
        ];
        if (coefficients.some((coefficient) => !Number.isFinite(Math.fround(coefficient))))
            throw CubicCurveError.fromCode("nonfinite-spline");
        return Object.freeze({
            x: points[i].x,
            endX: points[i + 1].x,
            coefficients: Object.freeze(coefficients),
        });
    }));
    const identity = points[0].x === 0 &&
        points.at(-1).x === 1 &&
        points.every((point) => point.x === point.y);
    return {
        points,
        segments,
        identity,
        value(x) {
            if (!Number.isFinite(x))
                throw new RangeError("Curve input must be finite");
            if (periodic)
                x = ((x % 1) + 1) % 1;
            if (x <= points[0].x)
                return points[0].y;
            if (x >= points.at(-1).x)
                return points.at(-1).y;
            let low = 0;
            let high = intervals - 1;
            while (low < high) {
                const mid = Math.ceil((low + high) / 2);
                if (x < segments[mid].x)
                    high = mid - 1;
                else
                    low = mid;
            }
            const segment = segments[low];
            const t = (x - segment.x) / (segment.endX - segment.x);
            const [a, b, c, d] = segment.coefficients;
            return Math.min(1, Math.max(0, a + b * t + c * t * t + d * t * t * t));
        },
    };
}
// The same spline equations with matching derivatives at the hue seam.
// Sherman–Morrison reduces the cyclic system to two tridiagonal solves.
function periodicSecondDerivatives(points, h) {
    const n = h.length;
    if (n === 1)
        return [0];
    const diagonal = h.map((width, i) => 2 * (h[(i + n - 1) % n] + width));
    const rhs = h.map((width, i) => 6 *
        ((points[i + 1].y - points[i].y) / width -
            (points[i].y - points[(i + n - 1) % n].y) / h[(i + n - 1) % n]));
    if (n === 2) {
        const off = h[0] + h[1];
        const determinant = diagonal[0] * diagonal[1] - off * off;
        return [
            (rhs[0] * diagonal[1] - off * rhs[1]) / determinant,
            (diagonal[0] * rhs[1] - off * rhs[0]) / determinant,
        ];
    }
    const gamma = -diagonal[0];
    const corner = h[n - 1];
    diagonal[0] -= gamma;
    diagonal[n - 1] -= (corner * corner) / gamma;
    const solve = (input) => {
        const d = [...diagonal];
        const r = [...input];
        for (let i = 1; i < n; i++) {
            const factor = h[i - 1] / d[i - 1];
            d[i] -= factor * h[i - 1];
            r[i] -= factor * r[i - 1];
        }
        const result = new Array(n);
        result[n - 1] = r[n - 1] / d[n - 1];
        for (let i = n - 2; i >= 0; i--)
            result[i] = (r[i] - h[i] * result[i + 1]) / d[i];
        return result;
    };
    const solution = solve(rhs);
    const border = new Array(n).fill(0);
    border[0] = gamma;
    border[n - 1] = corner;
    const correction = solve(border);
    const factor = (solution[0] + (corner * solution[n - 1]) / gamma) /
        (1 + correction[0] + (corner * correction[n - 1]) / gamma);
    return solution.map((value, i) => value - factor * correction[i]);
}
