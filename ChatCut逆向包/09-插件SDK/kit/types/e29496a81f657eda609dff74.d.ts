import { z } from "zod/v4";
export declare const maskAnimationSchema: z.ZodObject<{
    tracks: z.ZodRecord<z.ZodString, z.ZodObject<{
        timing: z.ZodEnum<{
            progress: "progress";
            microseconds: "microseconds";
        }>;
        points: z.ZodArray<z.ZodObject<{
            time: z.ZodNumber;
            value: z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>;
            easing: z.ZodOptional<z.ZodUnion<readonly [z.ZodEnum<{
                linear: "linear";
                "ease-in-sine": "ease-in-sine";
                "ease-in-quad": "ease-in-quad";
                "ease-in-cubic": "ease-in-cubic";
                "ease-in-quart": "ease-in-quart";
                "ease-in-quint": "ease-in-quint";
                "ease-in-expo": "ease-in-expo";
                "ease-in-circ": "ease-in-circ";
                "ease-in-back": "ease-in-back";
                "ease-in-elastic": "ease-in-elastic";
                "ease-in-bounce": "ease-in-bounce";
                "ease-out-sine": "ease-out-sine";
                "ease-out-quad": "ease-out-quad";
                "ease-out-cubic": "ease-out-cubic";
                "ease-out-quart": "ease-out-quart";
                "ease-out-quint": "ease-out-quint";
                "ease-out-expo": "ease-out-expo";
                "ease-out-circ": "ease-out-circ";
                "ease-out-back": "ease-out-back";
                "ease-out-elastic": "ease-out-elastic";
                "ease-out-bounce": "ease-out-bounce";
                "ease-in-out-sine": "ease-in-out-sine";
                "ease-in-out-quad": "ease-in-out-quad";
                "ease-in-out-cubic": "ease-in-out-cubic";
                "ease-in-out-quart": "ease-in-out-quart";
                "ease-in-out-quint": "ease-in-out-quint";
                "ease-in-out-expo": "ease-in-out-expo";
                "ease-in-out-circ": "ease-in-out-circ";
                "ease-in-out-back": "ease-in-out-back";
                "ease-in-out-elastic": "ease-in-out-elastic";
                "ease-in-out-bounce": "ease-in-out-bounce";
                ease: "ease";
                "ease-in": "ease-in";
                "ease-out": "ease-out";
                "ease-in-out": "ease-in-out";
            }>, z.ZodLiteral<"step">, z.ZodObject<{
                type: z.ZodLiteral<"cubic-bezier">;
                x1: z.ZodNumber;
                y1: z.ZodNumber;
                x2: z.ZodNumber;
                y2: z.ZodNumber;
            }, z.core.$strict>]>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const maskStrokeSchema: z.ZodObject<{
    style: z.ZodEnum<{
        none: "none";
        solid: "solid";
        dashed: "dashed";
    }>;
    color: z.ZodString;
    width: z.ZodNumber;
    placement: z.ZodNumber;
    dashLength: z.ZodNumber;
    dashGap: z.ZodNumber;
    dashOffset: z.ZodNumber;
}, z.core.$strict>;
export declare const maskControlSchema: z.ZodObject<{
    enabled: z.ZodBoolean;
    transparency: z.ZodNumber;
    alphaProcessing: z.ZodEnum<{
        none: "none";
        premultiply: "premultiply";
        unpremultiply: "unpremultiply";
    }>;
    stroke: z.ZodObject<{
        style: z.ZodEnum<{
            none: "none";
            solid: "solid";
            dashed: "dashed";
        }>;
        color: z.ZodString;
        width: z.ZodNumber;
        placement: z.ZodNumber;
        dashLength: z.ZodNumber;
        dashGap: z.ZodNumber;
        dashOffset: z.ZodNumber;
    }, z.core.$strict>;
    animation: z.ZodOptional<z.ZodObject<{
        tracks: z.ZodRecord<z.ZodString, z.ZodObject<{
            timing: z.ZodEnum<{
                progress: "progress";
                microseconds: "microseconds";
            }>;
            points: z.ZodArray<z.ZodObject<{
                time: z.ZodNumber;
                value: z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>;
                easing: z.ZodOptional<z.ZodUnion<readonly [z.ZodEnum<{
                    linear: "linear";
                    "ease-in-sine": "ease-in-sine";
                    "ease-in-quad": "ease-in-quad";
                    "ease-in-cubic": "ease-in-cubic";
                    "ease-in-quart": "ease-in-quart";
                    "ease-in-quint": "ease-in-quint";
                    "ease-in-expo": "ease-in-expo";
                    "ease-in-circ": "ease-in-circ";
                    "ease-in-back": "ease-in-back";
                    "ease-in-elastic": "ease-in-elastic";
                    "ease-in-bounce": "ease-in-bounce";
                    "ease-out-sine": "ease-out-sine";
                    "ease-out-quad": "ease-out-quad";
                    "ease-out-cubic": "ease-out-cubic";
                    "ease-out-quart": "ease-out-quart";
                    "ease-out-quint": "ease-out-quint";
                    "ease-out-expo": "ease-out-expo";
                    "ease-out-circ": "ease-out-circ";
                    "ease-out-back": "ease-out-back";
                    "ease-out-elastic": "ease-out-elastic";
                    "ease-out-bounce": "ease-out-bounce";
                    "ease-in-out-sine": "ease-in-out-sine";
                    "ease-in-out-quad": "ease-in-out-quad";
                    "ease-in-out-cubic": "ease-in-out-cubic";
                    "ease-in-out-quart": "ease-in-out-quart";
                    "ease-in-out-quint": "ease-in-out-quint";
                    "ease-in-out-expo": "ease-in-out-expo";
                    "ease-in-out-circ": "ease-in-out-circ";
                    "ease-in-out-back": "ease-in-out-back";
                    "ease-in-out-elastic": "ease-in-out-elastic";
                    "ease-in-out-bounce": "ease-in-out-bounce";
                    ease: "ease";
                    "ease-in": "ease-in";
                    "ease-out": "ease-out";
                    "ease-in-out": "ease-in-out";
                }>, z.ZodLiteral<"step">, z.ZodObject<{
                    type: z.ZodLiteral<"cubic-bezier">;
                    x1: z.ZodNumber;
                    y1: z.ZodNumber;
                    x2: z.ZodNumber;
                    y2: z.ZodNumber;
                }, z.core.$strict>]>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    mode: z.ZodEnum<{
        set: "set";
        coverage: "coverage";
    }>;
    nodes: z.ZodArray<z.ZodType<import("../mask.js").MaskTool, unknown, z.core.$ZodTypeInternals<import("../mask.js").MaskTool, unknown>>>;
    corrections: z.ZodArray<z.ZodType<import("../mask.js").MaskTool, unknown, z.core.$ZodTypeInternals<import("../mask.js").MaskTool, unknown>>>;
}, z.core.$strict>;
