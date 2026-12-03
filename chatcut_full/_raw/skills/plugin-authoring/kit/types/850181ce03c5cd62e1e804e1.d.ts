import { z } from "zod/v4";
declare const band: z.ZodObject<{
    y: z.ZodNumber;
    u: z.ZodNumber;
    v: z.ZodNumber;
    uu: z.ZodNumber;
    uv: z.ZodNumber;
    vv: z.ZodNumber;
}, z.core.$strict>;
declare const source: z.ZodObject<{
    bands: z.ZodTuple<[z.ZodObject<{
        y: z.ZodNumber;
        u: z.ZodNumber;
        v: z.ZodNumber;
        uu: z.ZodNumber;
        uv: z.ZodNumber;
        vv: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        y: z.ZodNumber;
        u: z.ZodNumber;
        v: z.ZodNumber;
        uu: z.ZodNumber;
        uv: z.ZodNumber;
        vv: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        y: z.ZodNumber;
        u: z.ZodNumber;
        v: z.ZodNumber;
        uu: z.ZodNumber;
        uv: z.ZodNumber;
        vv: z.ZodNumber;
    }, z.core.$strict>], null>;
    estimates: z.ZodObject<{
        brightness: z.ZodNumber;
        contrast: z.ZodNumber;
        highlights: z.ZodNumber;
        shadows: z.ZodNumber;
        saturation: z.ZodNumber;
        tint: z.ZodNumber;
        temperature: z.ZodNumber;
        whites: z.ZodNumber;
        blacks: z.ZodNumber;
    }, z.core.$strict>;
    mean: z.ZodNumber;
    black: z.ZodNumber;
    white: z.ZodNumber;
}, z.core.$strict>;
export declare const automaticColorSchema: z.ZodObject<{
    source: z.ZodObject<{
        bands: z.ZodTuple<[z.ZodObject<{
            y: z.ZodNumber;
            u: z.ZodNumber;
            v: z.ZodNumber;
            uu: z.ZodNumber;
            uv: z.ZodNumber;
            vv: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            y: z.ZodNumber;
            u: z.ZodNumber;
            v: z.ZodNumber;
            uu: z.ZodNumber;
            uv: z.ZodNumber;
            vv: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            y: z.ZodNumber;
            u: z.ZodNumber;
            v: z.ZodNumber;
            uu: z.ZodNumber;
            uv: z.ZodNumber;
            vv: z.ZodNumber;
        }, z.core.$strict>], null>;
        estimates: z.ZodObject<{
            brightness: z.ZodNumber;
            contrast: z.ZodNumber;
            highlights: z.ZodNumber;
            shadows: z.ZodNumber;
            saturation: z.ZodNumber;
            tint: z.ZodNumber;
            temperature: z.ZodNumber;
            whites: z.ZodNumber;
            blacks: z.ZodNumber;
        }, z.core.$strict>;
        mean: z.ZodNumber;
        black: z.ZodNumber;
        white: z.ZodNumber;
    }, z.core.$strict>;
    correction: z.ZodObject<{
        enabled: z.ZodBoolean;
        strength: z.ZodNumber;
    }, z.core.$strict>;
    match: z.ZodObject<{
        enabled: z.ZodBoolean;
        strength: z.ZodNumber;
        reference: z.ZodOptional<z.ZodObject<{
            name: z.ZodString;
            timestamp: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
            bands: z.ZodTuple<[z.ZodObject<{
                y: z.ZodNumber;
                u: z.ZodNumber;
                v: z.ZodNumber;
                uu: z.ZodNumber;
                uv: z.ZodNumber;
                vv: z.ZodNumber;
            }, z.core.$strict>, z.ZodObject<{
                y: z.ZodNumber;
                u: z.ZodNumber;
                v: z.ZodNumber;
                uu: z.ZodNumber;
                uv: z.ZodNumber;
                vv: z.ZodNumber;
            }, z.core.$strict>, z.ZodObject<{
                y: z.ZodNumber;
                u: z.ZodNumber;
                v: z.ZodNumber;
                uu: z.ZodNumber;
                uv: z.ZodNumber;
                vv: z.ZodNumber;
            }, z.core.$strict>], null>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    smart: z.ZodObject<{
        enabled: z.ZodBoolean;
        mode: z.ZodEnum<{
            general: "general";
            degray: "degray";
        }>;
        generalStrength: z.ZodNumber;
        degrayStrength: z.ZodNumber;
    }, z.core.$strict>;
}, z.core.$strict>;
export type ColorBand = z.infer<typeof band>;
export type ColorFrameAnalysis = z.infer<typeof source>;
export type AutomaticColor = z.infer<typeof automaticColorSchema>;
export {};
