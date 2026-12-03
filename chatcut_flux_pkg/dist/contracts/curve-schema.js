import { z } from "zod/v4";
import { finiteNumber } from "./primitives-schema.js";
export const curvePointsSchema = z
    .array(z.object({ x: finiteNumber.min(0).max(1), y: finiteNumber.min(0).max(1) }))
    .min(2)
    .max(256)
    .superRefine((points, context) => {
    for (let index = 0; index < points.length; index++) {
        const point = points[index];
        const previous = points[index - 1];
        if (previous && point.x <= previous.x) {
            context.addIssue({
                code: "custom",
                path: [index, "x"],
                message: "Curve point inputs must increase strictly.",
            });
            continue;
        }
        if ((point.x > 0 && Math.fround(point.x) < 2 ** -126) ||
            (previous &&
                (Math.fround(point.x) <= Math.fround(previous.x) ||
                    Math.fround(point.x) - Math.fround(previous.x) < 2 ** -126)))
            context.addIssue({
                code: "custom",
                path: [index, "x"],
                message: "Curve point inputs must remain distinct in float32.",
            });
    }
});
export const periodicCurvePointsSchema = curvePointsSchema.superRefine((points, context) => {
    if (points[0]?.x !== 0 ||
        points.at(-1)?.x !== 1 ||
        points[0]?.y !== points.at(-1)?.y)
        context.addIssue({
            code: "custom",
            message: "Periodic curves require matching values at x=0 and x=1.",
        });
});
