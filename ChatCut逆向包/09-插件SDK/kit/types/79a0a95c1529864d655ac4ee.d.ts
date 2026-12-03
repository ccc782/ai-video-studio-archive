import { z } from "zod/v4";
export declare const timelineGroupMemberSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodLiteral<"group">;
}, z.core.$strip>, z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodLiteral<"item">;
}, z.core.$strip>], "kind">;
export declare const timelineRelationsSchema: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodLiteral<"group">;
    members: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodLiteral<"group">;
    }, z.core.$strip>, z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodLiteral<"item">;
    }, z.core.$strip>], "kind">>;
}, z.core.$strip>, z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodLiteral<"media-link">;
    itemIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    childItemId: z.ZodString;
    childOffsetFrames: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>;
    id: z.ZodString;
    kind: z.ZodLiteral<"connection">;
    parentItemId: z.ZodString;
    parentOffsetFrames: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>;
}, z.core.$strip>], "kind">>;
export type TimelineGroupMember = z.infer<typeof timelineGroupMemberSchema>;
export type TimelineRelation = z.infer<typeof timelineRelationsSchema>[number];
export type TimelineGroupRecord = Extract<TimelineRelation, {
    kind: "group";
}>;
export type TimelineClipLinkRecord = Extract<TimelineRelation, {
    kind: "media-link";
}>;
export type TimelineConnectionRecord = Extract<TimelineRelation, {
    kind: "connection";
}>;
export declare const baseTimelineAssetSchema: z.ZodObject<{
    compositionHeight: z.ZodNumber;
    compositionWidth: z.ZodNumber;
    id: z.ZodString;
}, z.core.$strip>;
export type BaseTimelineAssetModel = z.infer<typeof baseTimelineAssetSchema>;
export declare const storedCaptionsItemSchema: z.ZodObject<{
    type: z.ZodLiteral<"captions">;
    composite: z.ZodOptional<z.ZodObject<{
        enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
        opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
            normal: "normal";
            color: "color";
            "color-burn": "color-burn";
            "color-dodge": "color-dodge";
            darken: "darken";
            difference: "difference";
            exclusion: "exclusion";
            "hard-light": "hard-light";
            hue: "hue";
            lighten: "lighten";
            luminosity: "luminosity";
            multiply: "multiply";
            overlay: "overlay";
            saturation: "saturation";
            screen: "screen";
            "soft-light": "soft-light";
        }>>, z.ZodEnum<{
            normal: "normal";
            color: "color";
            "color-burn": "color-burn";
            "color-dodge": "color-dodge";
            darken: "darken";
            difference: "difference";
            exclusion: "exclusion";
            "hard-light": "hard-light";
            hue: "hue";
            lighten: "lighten";
            luminosity: "luminosity";
            multiply: "multiply";
            overlay: "overlay";
            saturation: "saturation";
            screen: "screen";
            "soft-light": "soft-light";
        }>>;
        borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
    }, z.core.$strict>>;
    id: z.ZodString;
    height: z.ZodNumber;
    width: z.ZodNumber;
    left: z.ZodNumber;
    top: z.ZodNumber;
    backgroundColor: z.ZodOptional<z.ZodString>;
    color: z.ZodOptional<z.ZodString>;
    direction: z.ZodOptional<z.ZodEnum<{
        auto: "auto";
        ltr: "ltr";
        rtl: "rtl";
    }>>;
    fontFamily: z.ZodOptional<z.ZodString>;
    fontSize: z.ZodOptional<z.ZodNumber>;
    fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
        italic: z.ZodOptional<z.ZodBoolean>;
        variant: z.ZodOptional<z.ZodString>;
        weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
    }, z.core.$strip>]>>;
    fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
    letterSpacing: z.ZodOptional<z.ZodNumber>;
    lineHeight: z.ZodOptional<z.ZodNumber>;
    mask: z.ZodOptional<z.ZodObject<{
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
        nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
    }, z.core.$strict>>;
    opacity: z.ZodOptional<z.ZodNumber>;
    padding: z.ZodOptional<z.ZodNumber>;
    strokeOpacity: z.ZodOptional<z.ZodNumber>;
    strokeWidth: z.ZodOptional<z.ZodNumber>;
    textShadow: z.ZodOptional<z.ZodString>;
    textTransform: z.ZodOptional<z.ZodEnum<{
        none: "none";
        uppercase: "uppercase";
    }>>;
    verticalAlign: z.ZodOptional<z.ZodEnum<{
        center: "center";
        "flex-end": "flex-end";
        "flex-start": "flex-start";
    }>>;
    template: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        path: z.ZodString;
        runtime: z.ZodEnum<{
            html: "html";
            remotion: "remotion";
        }>;
        properties: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>;
        capabilities: z.ZodOptional<z.ZodArray<z.ZodType<{
            id: string;
            type: import("./processing-capabilities.ts").ProcessingCapabilityFor<"motion-graphic">;
            enabled?: boolean | undefined;
            trackId?: string | null | undefined;
            selection?: import("./processing-capabilities.ts").ProcessingSelection;
        }, unknown, z.core.$ZodTypeInternals<{
            id: string;
            type: import("./processing-capabilities.ts").ProcessingCapabilityFor<"motion-graphic">;
            enabled?: boolean | undefined;
            trackId?: string | null | undefined;
            selection?: import("./processing-capabilities.ts").ProcessingSelection;
        }, unknown>>>>;
    }, z.core.$strip>>>;
    rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
    preset: z.ZodOptional<z.ZodString>;
    assetId: z.ZodString;
    token: z.ZodOptional<z.ZodObject<{
        animation: z.ZodOptional<z.ZodNullable<z.ZodCodec<z.ZodUnknown, z.ZodObject<{
            enter: z.ZodOptional<z.ZodObject<{
                durationMs: z.ZodNumber;
                easing: z.ZodOptional<z.ZodString>;
                keyframes: z.ZodArray<z.ZodObject<{
                    clipPath: z.ZodOptional<z.ZodString>;
                    offset: z.ZodNumber;
                    opacity: z.ZodOptional<z.ZodNumber>;
                    transform: z.ZodOptional<z.ZodObject<{
                        rotate: z.ZodOptional<z.ZodNumber>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        translateX: z.ZodOptional<z.ZodString>;
                        translateY: z.ZodOptional<z.ZodString>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            exit: z.ZodOptional<z.ZodObject<{
                durationMs: z.ZodNumber;
                easing: z.ZodOptional<z.ZodString>;
                keyframes: z.ZodArray<z.ZodObject<{
                    clipPath: z.ZodOptional<z.ZodString>;
                    offset: z.ZodNumber;
                    opacity: z.ZodOptional<z.ZodNumber>;
                    transform: z.ZodOptional<z.ZodObject<{
                        rotate: z.ZodOptional<z.ZodNumber>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        translateX: z.ZodOptional<z.ZodString>;
                        translateY: z.ZodOptional<z.ZodString>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>>>;
    }, z.core.$strict>>;
    activeToken: z.ZodOptional<z.ZodObject<{
        animation: z.ZodOptional<z.ZodNullable<z.ZodCodec<z.ZodUnknown, z.ZodObject<{
            enter: z.ZodOptional<z.ZodObject<{
                durationMs: z.ZodNumber;
                easing: z.ZodOptional<z.ZodString>;
                keyframes: z.ZodArray<z.ZodObject<{
                    clipPath: z.ZodOptional<z.ZodString>;
                    offset: z.ZodNumber;
                    opacity: z.ZodOptional<z.ZodNumber>;
                    transform: z.ZodOptional<z.ZodObject<{
                        rotate: z.ZodOptional<z.ZodNumber>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        translateX: z.ZodOptional<z.ZodString>;
                        translateY: z.ZodOptional<z.ZodString>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            exit: z.ZodOptional<z.ZodObject<{
                durationMs: z.ZodNumber;
                easing: z.ZodOptional<z.ZodString>;
                keyframes: z.ZodArray<z.ZodObject<{
                    clipPath: z.ZodOptional<z.ZodString>;
                    offset: z.ZodNumber;
                    opacity: z.ZodOptional<z.ZodNumber>;
                    transform: z.ZodOptional<z.ZodObject<{
                        rotate: z.ZodOptional<z.ZodNumber>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        translateX: z.ZodOptional<z.ZodString>;
                        translateY: z.ZodOptional<z.ZodString>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>>>;
        color: z.ZodOptional<z.ZodString>;
        background: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            animation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                none: "none";
                bounce: "bounce";
                fade: "fade";
                slide: "slide";
            }>>>;
            borderRadius: z.ZodOptional<z.ZodNumber>;
            color: z.ZodString;
            opacity: z.ZodOptional<z.ZodNumber>;
            paddingX: z.ZodOptional<z.ZodNumber>;
            paddingY: z.ZodOptional<z.ZodNumber>;
            radius: z.ZodOptional<z.ZodNumber>;
            shadow: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        }, z.core.$strip>>>;
    }, z.core.$strict>>;
    stackedActiveStyle: z.ZodOptional<z.ZodObject<{
        background: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            animation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                none: "none";
                bounce: "bounce";
                fade: "fade";
                slide: "slide";
            }>>>;
            borderRadius: z.ZodOptional<z.ZodNumber>;
            color: z.ZodString;
            opacity: z.ZodOptional<z.ZodNumber>;
            paddingX: z.ZodOptional<z.ZodNumber>;
            paddingY: z.ZodOptional<z.ZodNumber>;
            radius: z.ZodOptional<z.ZodNumber>;
            shadow: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        }, z.core.$strip>>>;
        color: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    reveal: z.ZodOptional<z.ZodObject<{
        mode: z.ZodEnum<{
            all: "all";
            progressive: "progressive";
        }>;
        unit: z.ZodLiteral<"word">;
    }, z.core.$strict>>;
    align: z.ZodOptional<z.ZodEnum<{
        center: "center";
        left: "left";
        right: "right";
    }>>;
    backgroundOpacity: z.ZodOptional<z.ZodNumber>;
    backgroundRadius: z.ZodOptional<z.ZodNumber>;
    decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
    displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        single: "single";
        stacked: "stacked";
    }>>>;
    fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
    highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
    highlightUnit: z.ZodOptional<z.ZodEnum<{
        off: "off";
        line: "line";
        word: "word";
    }>>;
    maxCharactersPerLine: z.ZodNullable<z.ZodOptional<z.ZodNumber>>;
    maxLines: z.ZodOptional<z.ZodNumber>;
    normalBackground: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        animation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            none: "none";
            bounce: "bounce";
            fade: "fade";
            slide: "slide";
        }>>>;
        borderRadius: z.ZodOptional<z.ZodNumber>;
        color: z.ZodString;
        opacity: z.ZodOptional<z.ZodNumber>;
        paddingX: z.ZodOptional<z.ZodNumber>;
        paddingY: z.ZodOptional<z.ZodNumber>;
        radius: z.ZodOptional<z.ZodNumber>;
        shadow: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
    pacing: z.ZodOptional<z.ZodEnum<{
        auto: "auto";
        word: "word";
        phrase: "phrase";
    }>>;
    punctuationMode: z.ZodEnum<{
        all: "all";
        none: "none";
        default: "default";
    }>;
    chineseScript: z.ZodOptional<z.ZodEnum<{
        original: "original";
        simplified: "simplified";
        traditional: "traditional";
    }>>;
    shadowStrength: z.ZodOptional<z.ZodNumber>;
    stackedActiveOnTop: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
    stackedGap: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    stackedLineTiltDeg: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        active: z.ZodNumber;
        normal: z.ZodNumber;
    }, z.core.$strip>>>;
    strokeColor: z.ZodOptional<z.ZodString>;
    wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
    wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    captionModelPath: z.ZodString;
}, z.core.$strip>;
export declare const storedTimelineSchema: z.ZodObject<{
    compositionHeight: z.ZodNumber;
    compositionWidth: z.ZodNumber;
    id: z.ZodString;
    audioEffectItems: z.ZodArray<z.ZodObject<{
        capabilities: z.ZodOptional<z.ZodType<import("./processing-capabilities.ts").ProcessingCapabilityItem[], unknown, z.core.$ZodTypeInternals<import("./processing-capabilities.ts").ProcessingCapabilityItem[], unknown>>>;
        assetId: z.ZodString;
        enabled: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        propertyOverrides: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
        target: z.ZodDiscriminatedUnion<[z.ZodObject<{
            itemId: z.ZodString;
            kind: z.ZodLiteral<"item">;
        }, z.core.$strip>, z.ZodObject<{
            kind: z.ZodLiteral<"master">;
        }, z.core.$strip>, z.ZodObject<{
            kind: z.ZodLiteral<"track">;
            trackId: z.ZodString;
        }, z.core.$strip>], "kind">;
        type: z.ZodLiteral<"audio-effect">;
    }, z.core.$strip>>;
    audioTransitionItems: z.ZodArray<z.ZodObject<{
        type: z.ZodLiteral<"audio-transition">;
        assetId: z.ZodString;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        enabled: z.ZodBoolean;
        id: z.ZodString;
        incomingItemId: z.ZodString;
        outgoingItemId: z.ZodString;
        propertyOverrides: z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
        trackId: z.ZodCodec<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    audioItems: z.ZodArray<z.ZodObject<{
        enabled: z.ZodOptional<z.ZodBoolean>;
        view: z.ZodOptional<z.ZodObject<{
            beats: z.ZodOptional<z.ZodEnum<{
                all: "all";
                off: "off";
                downbeats: "downbeats";
            }>>;
        }, z.core.$strip>>;
        processing: z.ZodOptional<z.ZodType<import("./items.ts").MediaProcessingConfiguration, unknown, z.core.$ZodTypeInternals<import("./items.ts").MediaProcessingConfiguration, unknown>>>;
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
        direction: z.ZodOptional<z.ZodEnum<{
            reverse: "reverse";
            forward: "forward";
        }>>;
        speed: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            mode: z.ZodLiteral<"constant">;
            rate: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            mode: z.ZodLiteral<"curve">;
            interpolation: z.ZodEnum<{
                linear: "linear";
                smooth: "smooth";
            }>;
            points: z.ZodArray<z.ZodObject<{
                sourceTimestamp: z.ZodNumber;
                rate: z.ZodNumber;
            }, z.core.$strict>>;
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
        }, z.core.$strict>], "mode">>;
        playbackRate: z.ZodOptional<z.ZodNever>;
        speedCurve: z.ZodOptional<z.ZodNever>;
        assetId: z.ZodString;
        audioPitchMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
            changePitch: "changePitch";
            preservePitch: "preservePitch";
        }>>, z.ZodEnum<{
            changePitch: "changePitch";
            preservePitch: "preservePitch";
        }>>;
        volume: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            level: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        sourceIn: z.ZodNumber;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        trackId: z.ZodString;
        type: z.ZodLiteral<"audio">;
    }, z.core.$strip>>;
    captions: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        type: z.ZodLiteral<"captions">;
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        id: z.ZodString;
        height: z.ZodNumber;
        width: z.ZodNumber;
        left: z.ZodNumber;
        top: z.ZodNumber;
        backgroundColor: z.ZodOptional<z.ZodString>;
        color: z.ZodOptional<z.ZodString>;
        direction: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            ltr: "ltr";
            rtl: "rtl";
        }>>;
        fontFamily: z.ZodOptional<z.ZodString>;
        fontSize: z.ZodOptional<z.ZodNumber>;
        fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
            italic: z.ZodOptional<z.ZodBoolean>;
            variant: z.ZodOptional<z.ZodString>;
            weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        }, z.core.$strip>]>>;
        fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        letterSpacing: z.ZodOptional<z.ZodNumber>;
        lineHeight: z.ZodOptional<z.ZodNumber>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
        opacity: z.ZodOptional<z.ZodNumber>;
        padding: z.ZodOptional<z.ZodNumber>;
        strokeOpacity: z.ZodOptional<z.ZodNumber>;
        strokeWidth: z.ZodOptional<z.ZodNumber>;
        textShadow: z.ZodOptional<z.ZodString>;
        textTransform: z.ZodOptional<z.ZodEnum<{
            none: "none";
            uppercase: "uppercase";
        }>>;
        verticalAlign: z.ZodOptional<z.ZodEnum<{
            center: "center";
            "flex-end": "flex-end";
            "flex-start": "flex-start";
        }>>;
        template: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            path: z.ZodString;
            runtime: z.ZodEnum<{
                html: "html";
                remotion: "remotion";
            }>;
            properties: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>;
            capabilities: z.ZodOptional<z.ZodArray<z.ZodType<{
                id: string;
                type: import("./processing-capabilities.ts").ProcessingCapabilityFor<"motion-graphic">;
                enabled?: boolean | undefined;
                trackId?: string | null | undefined;
                selection?: import("./processing-capabilities.ts").ProcessingSelection;
            }, unknown, z.core.$ZodTypeInternals<{
                id: string;
                type: import("./processing-capabilities.ts").ProcessingCapabilityFor<"motion-graphic">;
                enabled?: boolean | undefined;
                trackId?: string | null | undefined;
                selection?: import("./processing-capabilities.ts").ProcessingSelection;
            }, unknown>>>>;
        }, z.core.$strip>>>;
        rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        preset: z.ZodOptional<z.ZodString>;
        assetId: z.ZodString;
        token: z.ZodOptional<z.ZodObject<{
            animation: z.ZodOptional<z.ZodNullable<z.ZodCodec<z.ZodUnknown, z.ZodObject<{
                enter: z.ZodOptional<z.ZodObject<{
                    durationMs: z.ZodNumber;
                    easing: z.ZodOptional<z.ZodString>;
                    keyframes: z.ZodArray<z.ZodObject<{
                        clipPath: z.ZodOptional<z.ZodString>;
                        offset: z.ZodNumber;
                        opacity: z.ZodOptional<z.ZodNumber>;
                        transform: z.ZodOptional<z.ZodObject<{
                            rotate: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            translateX: z.ZodOptional<z.ZodString>;
                            translateY: z.ZodOptional<z.ZodString>;
                        }, z.core.$strict>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
                exit: z.ZodOptional<z.ZodObject<{
                    durationMs: z.ZodNumber;
                    easing: z.ZodOptional<z.ZodString>;
                    keyframes: z.ZodArray<z.ZodObject<{
                        clipPath: z.ZodOptional<z.ZodString>;
                        offset: z.ZodNumber;
                        opacity: z.ZodOptional<z.ZodNumber>;
                        transform: z.ZodOptional<z.ZodObject<{
                            rotate: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            translateX: z.ZodOptional<z.ZodString>;
                            translateY: z.ZodOptional<z.ZodString>;
                        }, z.core.$strict>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>>>;
        }, z.core.$strict>>;
        activeToken: z.ZodOptional<z.ZodObject<{
            animation: z.ZodOptional<z.ZodNullable<z.ZodCodec<z.ZodUnknown, z.ZodObject<{
                enter: z.ZodOptional<z.ZodObject<{
                    durationMs: z.ZodNumber;
                    easing: z.ZodOptional<z.ZodString>;
                    keyframes: z.ZodArray<z.ZodObject<{
                        clipPath: z.ZodOptional<z.ZodString>;
                        offset: z.ZodNumber;
                        opacity: z.ZodOptional<z.ZodNumber>;
                        transform: z.ZodOptional<z.ZodObject<{
                            rotate: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            translateX: z.ZodOptional<z.ZodString>;
                            translateY: z.ZodOptional<z.ZodString>;
                        }, z.core.$strict>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
                exit: z.ZodOptional<z.ZodObject<{
                    durationMs: z.ZodNumber;
                    easing: z.ZodOptional<z.ZodString>;
                    keyframes: z.ZodArray<z.ZodObject<{
                        clipPath: z.ZodOptional<z.ZodString>;
                        offset: z.ZodNumber;
                        opacity: z.ZodOptional<z.ZodNumber>;
                        transform: z.ZodOptional<z.ZodObject<{
                            rotate: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            translateX: z.ZodOptional<z.ZodString>;
                            translateY: z.ZodOptional<z.ZodString>;
                        }, z.core.$strict>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>>>;
            color: z.ZodOptional<z.ZodString>;
            background: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                animation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                    none: "none";
                    bounce: "bounce";
                    fade: "fade";
                    slide: "slide";
                }>>>;
                borderRadius: z.ZodOptional<z.ZodNumber>;
                color: z.ZodString;
                opacity: z.ZodOptional<z.ZodNumber>;
                paddingX: z.ZodOptional<z.ZodNumber>;
                paddingY: z.ZodOptional<z.ZodNumber>;
                radius: z.ZodOptional<z.ZodNumber>;
                shadow: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strict>>;
        stackedActiveStyle: z.ZodOptional<z.ZodObject<{
            background: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                animation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                    none: "none";
                    bounce: "bounce";
                    fade: "fade";
                    slide: "slide";
                }>>>;
                borderRadius: z.ZodOptional<z.ZodNumber>;
                color: z.ZodString;
                opacity: z.ZodOptional<z.ZodNumber>;
                paddingX: z.ZodOptional<z.ZodNumber>;
                paddingY: z.ZodOptional<z.ZodNumber>;
                radius: z.ZodOptional<z.ZodNumber>;
                shadow: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
            color: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        reveal: z.ZodOptional<z.ZodObject<{
            mode: z.ZodEnum<{
                all: "all";
                progressive: "progressive";
            }>;
            unit: z.ZodLiteral<"word">;
        }, z.core.$strict>>;
        align: z.ZodOptional<z.ZodEnum<{
            center: "center";
            left: "left";
            right: "right";
        }>>;
        backgroundOpacity: z.ZodOptional<z.ZodNumber>;
        backgroundRadius: z.ZodOptional<z.ZodNumber>;
        decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
        displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            single: "single";
            stacked: "stacked";
        }>>>;
        fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        highlightUnit: z.ZodOptional<z.ZodEnum<{
            off: "off";
            line: "line";
            word: "word";
        }>>;
        maxCharactersPerLine: z.ZodNullable<z.ZodOptional<z.ZodNumber>>;
        maxLines: z.ZodOptional<z.ZodNumber>;
        normalBackground: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            animation: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                none: "none";
                bounce: "bounce";
                fade: "fade";
                slide: "slide";
            }>>>;
            borderRadius: z.ZodOptional<z.ZodNumber>;
            color: z.ZodString;
            opacity: z.ZodOptional<z.ZodNumber>;
            paddingX: z.ZodOptional<z.ZodNumber>;
            paddingY: z.ZodOptional<z.ZodNumber>;
            radius: z.ZodOptional<z.ZodNumber>;
            shadow: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        }, z.core.$strip>>>;
        pacing: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            word: "word";
            phrase: "phrase";
        }>>;
        punctuationMode: z.ZodEnum<{
            all: "all";
            none: "none";
            default: "default";
        }>;
        chineseScript: z.ZodOptional<z.ZodEnum<{
            original: "original";
            simplified: "simplified";
            traditional: "traditional";
        }>>;
        shadowStrength: z.ZodOptional<z.ZodNumber>;
        stackedActiveOnTop: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
        stackedGap: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        stackedLineTiltDeg: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            active: z.ZodNumber;
            normal: z.ZodNumber;
        }, z.core.$strip>>>;
        strokeColor: z.ZodOptional<z.ZodString>;
        wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
        wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        captionModelPath: z.ZodString;
    }, z.core.$strip>>>;
    captionTracks: z.ZodOptional<z.ZodArray<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
    captionSettings: z.ZodOptional<z.ZodObject<{
        enabled: z.ZodOptional<z.ZodBoolean>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
    }, z.core.$loose>>;
    durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    gifItems: z.ZodArray<z.ZodObject<{
        assetId: z.ZodString;
        sourceIn: z.ZodNumber;
        trackId: z.ZodString;
        type: z.ZodLiteral<"gif">;
        crop: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            top: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            right: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            bottom: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            left: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        keepAspectRatio: z.ZodBoolean;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        stabilization: z.ZodOptional<z.ZodObject<{
            cropPolicy: z.ZodDefault<z.ZodEnum<{
                transparent: "transparent";
                auto: "auto";
            }>>;
            enabled: z.ZodBoolean;
            smoothingDurationSeconds: z.ZodDefault<z.ZodNumber>;
            strength: z.ZodDefault<z.ZodNumber>;
        }, z.core.$strict>>;
        appearance: z.ZodOptional<z.ZodObject<{
            beauty: z.ZodOptional<z.ZodObject<{
                enabled: z.ZodBoolean;
                settings: z.ZodObject<{
                    mode: z.ZodEnum<{
                        individual: "individual";
                        unified: "unified";
                    }>;
                    groups: z.ZodRecord<z.ZodString, z.ZodBoolean>;
                    global: z.ZodRecord<z.ZodString, z.ZodNumber>;
                    people: z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodNumber>>;
                    skinTone: z.ZodObject<{
                        id: z.ZodNullable<z.ZodString>;
                        temperature: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>;
                    makeup: z.ZodRecord<z.ZodString, z.ZodObject<{
                        selected: z.ZodRecord<z.ZodString, z.ZodObject<{
                            id: z.ZodString;
                            amount: z.ZodNumber;
                        }, z.core.$strict>>;
                        disabledParts: z.ZodArray<z.ZodString>;
                    }, z.core.$strict>>;
                    preset: z.ZodNullable<z.ZodObject<{
                        id: z.ZodString;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                    manual: z.ZodObject<{
                        tool: z.ZodEnum<{
                            smooth: "smooth";
                            liquify: "liquify";
                            blemish: "blemish";
                        }>;
                        size: z.ZodNumber;
                        strength: z.ZodNumber;
                        erase: z.ZodBoolean;
                        protectFeatures: z.ZodBoolean;
                        strokes: z.ZodArray<z.ZodObject<{
                            id: z.ZodString;
                            personId: z.ZodString;
                            space: z.ZodDefault<z.ZodEnum<{
                                source: "source";
                                "face-uv": "face-uv";
                            }>>;
                            tool: z.ZodEnum<{
                                smooth: "smooth";
                                liquify: "liquify";
                                blemish: "blemish";
                            }>;
                            points: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                            size: z.ZodNumber;
                            strength: z.ZodNumber;
                            erase: z.ZodBoolean;
                        }, z.core.$strict>>;
                    }, z.core.$strict>;
                    bodyRegions: z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        tool: z.ZodEnum<{
                            scale: "scale";
                            stretch: "stretch";
                            slim: "slim";
                        }>;
                        center: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        size: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        rotation: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>;
            body: z.ZodOptional<z.ZodObject<{
                enabled: z.ZodBoolean;
                settings: z.ZodObject<{
                    mode: z.ZodEnum<{
                        individual: "individual";
                        unified: "unified";
                    }>;
                    groups: z.ZodRecord<z.ZodString, z.ZodBoolean>;
                    global: z.ZodRecord<z.ZodString, z.ZodNumber>;
                    people: z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodNumber>>;
                    skinTone: z.ZodObject<{
                        id: z.ZodNullable<z.ZodString>;
                        temperature: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>;
                    makeup: z.ZodRecord<z.ZodString, z.ZodObject<{
                        selected: z.ZodRecord<z.ZodString, z.ZodObject<{
                            id: z.ZodString;
                            amount: z.ZodNumber;
                        }, z.core.$strict>>;
                        disabledParts: z.ZodArray<z.ZodString>;
                    }, z.core.$strict>>;
                    preset: z.ZodNullable<z.ZodObject<{
                        id: z.ZodString;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                    manual: z.ZodObject<{
                        tool: z.ZodEnum<{
                            smooth: "smooth";
                            liquify: "liquify";
                            blemish: "blemish";
                        }>;
                        size: z.ZodNumber;
                        strength: z.ZodNumber;
                        erase: z.ZodBoolean;
                        protectFeatures: z.ZodBoolean;
                        strokes: z.ZodArray<z.ZodObject<{
                            id: z.ZodString;
                            personId: z.ZodString;
                            space: z.ZodDefault<z.ZodEnum<{
                                source: "source";
                                "face-uv": "face-uv";
                            }>>;
                            tool: z.ZodEnum<{
                                smooth: "smooth";
                                liquify: "liquify";
                                blemish: "blemish";
                            }>;
                            points: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                            size: z.ZodNumber;
                            strength: z.ZodNumber;
                            erase: z.ZodBoolean;
                        }, z.core.$strict>>;
                    }, z.core.$strict>;
                    bodyRegions: z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        tool: z.ZodEnum<{
                            scale: "scale";
                            stretch: "stretch";
                            slim: "slim";
                        }>;
                        center: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        size: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        rotation: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        speed: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            mode: z.ZodLiteral<"constant">;
            rate: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            mode: z.ZodLiteral<"curve">;
            interpolation: z.ZodEnum<{
                linear: "linear";
                smooth: "smooth";
            }>;
            points: z.ZodArray<z.ZodObject<{
                sourceTimestamp: z.ZodNumber;
                rate: z.ZodNumber;
            }, z.core.$strict>>;
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
        }, z.core.$strict>], "mode">>;
        playbackRate: z.ZodOptional<z.ZodNever>;
        speedCurve: z.ZodOptional<z.ZodNever>;
    }, z.core.$strip>>;
    relations: z.ZodOptional<z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodLiteral<"group">;
        members: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
            id: z.ZodString;
            kind: z.ZodLiteral<"group">;
        }, z.core.$strip>, z.ZodObject<{
            id: z.ZodString;
            kind: z.ZodLiteral<"item">;
        }, z.core.$strip>], "kind">>;
    }, z.core.$strip>, z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodLiteral<"media-link">;
        itemIds: z.ZodArray<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        childItemId: z.ZodString;
        childOffsetFrames: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>;
        id: z.ZodString;
        kind: z.ZodLiteral<"connection">;
        parentItemId: z.ZodString;
        parentOffsetFrames: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>;
    }, z.core.$strip>], "kind">>>;
    primaryTrackId: z.ZodOptional<z.ZodString>;
    hidden: z.ZodOptional<z.ZodBoolean>;
    imageItems: z.ZodArray<z.ZodObject<{
        assetId: z.ZodString;
        trackId: z.ZodString;
        type: z.ZodLiteral<"image">;
        crop: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            top: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            right: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            bottom: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            left: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        keepAspectRatio: z.ZodBoolean;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        appearance: z.ZodOptional<z.ZodObject<{
            beauty: z.ZodOptional<z.ZodObject<{
                enabled: z.ZodBoolean;
                settings: z.ZodObject<{
                    mode: z.ZodEnum<{
                        individual: "individual";
                        unified: "unified";
                    }>;
                    groups: z.ZodRecord<z.ZodString, z.ZodBoolean>;
                    global: z.ZodRecord<z.ZodString, z.ZodNumber>;
                    people: z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodNumber>>;
                    skinTone: z.ZodObject<{
                        id: z.ZodNullable<z.ZodString>;
                        temperature: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>;
                    makeup: z.ZodRecord<z.ZodString, z.ZodObject<{
                        selected: z.ZodRecord<z.ZodString, z.ZodObject<{
                            id: z.ZodString;
                            amount: z.ZodNumber;
                        }, z.core.$strict>>;
                        disabledParts: z.ZodArray<z.ZodString>;
                    }, z.core.$strict>>;
                    preset: z.ZodNullable<z.ZodObject<{
                        id: z.ZodString;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                    manual: z.ZodObject<{
                        tool: z.ZodEnum<{
                            smooth: "smooth";
                            liquify: "liquify";
                            blemish: "blemish";
                        }>;
                        size: z.ZodNumber;
                        strength: z.ZodNumber;
                        erase: z.ZodBoolean;
                        protectFeatures: z.ZodBoolean;
                        strokes: z.ZodArray<z.ZodObject<{
                            id: z.ZodString;
                            personId: z.ZodString;
                            space: z.ZodDefault<z.ZodEnum<{
                                source: "source";
                                "face-uv": "face-uv";
                            }>>;
                            tool: z.ZodEnum<{
                                smooth: "smooth";
                                liquify: "liquify";
                                blemish: "blemish";
                            }>;
                            points: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                            size: z.ZodNumber;
                            strength: z.ZodNumber;
                            erase: z.ZodBoolean;
                        }, z.core.$strict>>;
                    }, z.core.$strict>;
                    bodyRegions: z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        tool: z.ZodEnum<{
                            scale: "scale";
                            stretch: "stretch";
                            slim: "slim";
                        }>;
                        center: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        size: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        rotation: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>;
            body: z.ZodOptional<z.ZodObject<{
                enabled: z.ZodBoolean;
                settings: z.ZodObject<{
                    mode: z.ZodEnum<{
                        individual: "individual";
                        unified: "unified";
                    }>;
                    groups: z.ZodRecord<z.ZodString, z.ZodBoolean>;
                    global: z.ZodRecord<z.ZodString, z.ZodNumber>;
                    people: z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodNumber>>;
                    skinTone: z.ZodObject<{
                        id: z.ZodNullable<z.ZodString>;
                        temperature: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>;
                    makeup: z.ZodRecord<z.ZodString, z.ZodObject<{
                        selected: z.ZodRecord<z.ZodString, z.ZodObject<{
                            id: z.ZodString;
                            amount: z.ZodNumber;
                        }, z.core.$strict>>;
                        disabledParts: z.ZodArray<z.ZodString>;
                    }, z.core.$strict>>;
                    preset: z.ZodNullable<z.ZodObject<{
                        id: z.ZodString;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                    manual: z.ZodObject<{
                        tool: z.ZodEnum<{
                            smooth: "smooth";
                            liquify: "liquify";
                            blemish: "blemish";
                        }>;
                        size: z.ZodNumber;
                        strength: z.ZodNumber;
                        erase: z.ZodBoolean;
                        protectFeatures: z.ZodBoolean;
                        strokes: z.ZodArray<z.ZodObject<{
                            id: z.ZodString;
                            personId: z.ZodString;
                            space: z.ZodDefault<z.ZodEnum<{
                                source: "source";
                                "face-uv": "face-uv";
                            }>>;
                            tool: z.ZodEnum<{
                                smooth: "smooth";
                                liquify: "liquify";
                                blemish: "blemish";
                            }>;
                            points: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                            size: z.ZodNumber;
                            strength: z.ZodNumber;
                            erase: z.ZodBoolean;
                        }, z.core.$strict>>;
                    }, z.core.$strict>;
                    bodyRegions: z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        tool: z.ZodEnum<{
                            scale: "scale";
                            stretch: "stretch";
                            slim: "slim";
                        }>;
                        center: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        size: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        rotation: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
    }, z.core.$strip>>;
    markers: z.ZodArray<z.ZodObject<{
        color: z.ZodEnum<{
            red: "red";
            green: "green";
            blue: "blue";
            cyan: "cyan";
            fuchsia: "fuchsia";
            pink: "pink";
            purple: "purple";
            yellow: "yellow";
        }>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        id: z.ZodString;
        name: z.ZodNullable<z.ZodString>;
        note: z.ZodNullable<z.ZodString>;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        target: z.ZodDiscriminatedUnion<[z.ZodObject<{
            assetId: z.ZodString;
            kind: z.ZodLiteral<"asset">;
        }, z.core.$strip>, z.ZodObject<{
            itemId: z.ZodString;
            kind: z.ZodLiteral<"item">;
        }, z.core.$strip>, z.ZodObject<{
            kind: z.ZodLiteral<"timeline">;
        }, z.core.$strip>, z.ZodObject<{
            kind: z.ZodLiteral<"track">;
            trackId: z.ZodString;
        }, z.core.$strip>], "kind">;
    }, z.core.$strip>>;
    motionGraphicItems: z.ZodArray<z.ZodObject<{
        assetId: z.ZodString;
        attributeOverrides: z.ZodNullable<z.ZodObject<{
            sourceVersion: z.ZodString;
            targets: z.ZodRecord<z.ZodString, z.ZodObject<{
                text: z.ZodOptional<z.ZodString>;
                style: z.ZodOptional<z.ZodObject<{
                    backgroundColor: z.ZodOptional<z.ZodString>;
                    color: z.ZodOptional<z.ZodString>;
                    fill: z.ZodOptional<z.ZodString>;
                    fontFamily: z.ZodOptional<z.ZodString>;
                    fontSize: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    letterSpacing: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    lineHeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    opacity: z.ZodOptional<z.ZodNumber>;
                    stroke: z.ZodOptional<z.ZodString>;
                    strokeWidth: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    textAlign: z.ZodOptional<z.ZodString>;
                }, z.core.$strip>>;
                transform: z.ZodOptional<z.ZodObject<{
                    rotate: z.ZodOptional<z.ZodNumber>;
                    scale: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                    translate: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                }, z.core.$strip>>;
                camera: z.ZodOptional<z.ZodObject<{
                    position: z.ZodObject<{
                        x: z.ZodNumber;
                        y: z.ZodNumber;
                        z: z.ZodNumber;
                    }, z.core.$strip>;
                    target: z.ZodObject<{
                        x: z.ZodNumber;
                        y: z.ZodNumber;
                        z: z.ZodNumber;
                    }, z.core.$strip>;
                }, z.core.$strip>>;
                objectTransform: z.ZodOptional<z.ZodObject<{
                    position: z.ZodOptional<z.ZodObject<{
                        x: z.ZodOptional<z.ZodNumber>;
                        y: z.ZodOptional<z.ZodNumber>;
                        z: z.ZodOptional<z.ZodNumber>;
                    }, z.core.$strip>>;
                    rotation: z.ZodOptional<z.ZodObject<{
                        x: z.ZodOptional<z.ZodNumber>;
                        y: z.ZodOptional<z.ZodNumber>;
                        z: z.ZodOptional<z.ZodNumber>;
                    }, z.core.$strip>>;
                    scale: z.ZodOptional<z.ZodObject<{
                        x: z.ZodOptional<z.ZodNumber>;
                        y: z.ZodOptional<z.ZodNumber>;
                        z: z.ZodOptional<z.ZodNumber>;
                    }, z.core.$strip>>;
                }, z.core.$strip>>;
            }, z.core.$strip>>;
        }, z.core.$strip>>;
        playbackRate: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        propertyOverrides: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>;
        trackId: z.ZodString;
        type: z.ZodLiteral<"motion-graphic">;
        crop: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            top: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            right: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            bottom: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            left: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        keepAspectRatio: z.ZodBoolean;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        capabilities: z.ZodOptional<z.ZodType<import("./processing-capabilities.ts").ProcessingCapabilityItem[], unknown, z.core.$ZodTypeInternals<import("./processing-capabilities.ts").ProcessingCapabilityItem[], unknown>>>;
    }, z.core.$strip>>;
    name: z.ZodString;
    originalAspectRatio: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    pixelEffectItems: z.ZodArray<z.ZodObject<{
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
        elementOverrides: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            sourceVersion: z.ZodString;
            targets: z.ZodRecord<z.ZodString, z.ZodObject<{
                text: z.ZodOptional<z.ZodString>;
                style: z.ZodOptional<z.ZodObject<{
                    backgroundColor: z.ZodOptional<z.ZodString>;
                    color: z.ZodOptional<z.ZodString>;
                    fill: z.ZodOptional<z.ZodString>;
                    fontFamily: z.ZodOptional<z.ZodString>;
                    fontSize: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    letterSpacing: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    lineHeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    opacity: z.ZodOptional<z.ZodNumber>;
                    stroke: z.ZodOptional<z.ZodString>;
                    strokeWidth: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                    textAlign: z.ZodOptional<z.ZodString>;
                }, z.core.$strip>>;
                transform: z.ZodOptional<z.ZodObject<{
                    rotate: z.ZodOptional<z.ZodNumber>;
                    scale: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                    translate: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                }, z.core.$strip>>;
            }, z.core.$strip>>;
        }, z.core.$strip>>>;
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
        assetId: z.ZodString;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        enabled: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        processing: z.ZodOptional<z.ZodNever>;
        capabilities: z.ZodOptional<z.ZodType<import("./processing-capabilities.ts").ProcessingCapabilityItem[], unknown, z.core.$ZodTypeInternals<import("./processing-capabilities.ts").ProcessingCapabilityItem[], unknown>>>;
        propertyOverrides: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        target: z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"track">;
            trackId: z.ZodString;
        }, z.core.$strip>, z.ZodObject<{
            kind: z.ZodLiteral<"item">;
            itemId: z.ZodString;
        }, z.core.$strip>], "kind">;
        type: z.ZodLiteral<"pixel-effect">;
    }, z.core.$strip>>;
    pixelTransitionItems: z.ZodArray<z.ZodObject<{
        type: z.ZodLiteral<"pixel-transition">;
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
        assetId: z.ZodString;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        enabled: z.ZodBoolean;
        id: z.ZodString;
        incomingItemId: z.ZodString;
        outgoingItemId: z.ZodString;
        propertyOverrides: z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
        trackId: z.ZodCodec<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    solidItems: z.ZodArray<z.ZodObject<{
        color: z.ZodString;
        keepAspectRatio: z.ZodBoolean;
        type: z.ZodLiteral<"solid">;
        trackId: z.ZodString;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    }, z.core.$strip>>;
    smoothAudioCuts: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
    svgItems: z.ZodArray<z.ZodObject<{
        assetId: z.ZodString;
        trackId: z.ZodString;
        type: z.ZodLiteral<"svg">;
        crop: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            top: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            right: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            bottom: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            left: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        keepAspectRatio: z.ZodBoolean;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    }, z.core.$strip>>;
    textItems: z.ZodArray<z.ZodObject<{
        align: z.ZodEnum<{
            center: "center";
            left: "left";
            right: "right";
        }>;
        background: z.ZodNullable<z.ZodObject<{
            borderRadius: z.ZodNumber;
            color: z.ZodString;
            horizontalPadding: z.ZodNumber;
        }, z.core.$strip>>;
        color: z.ZodString;
        direction: z.ZodEnum<{
            ltr: "ltr";
            rtl: "rtl";
        }>;
        fontFamily: z.ZodString;
        fontSize: z.ZodNumber;
        fontStyle: z.ZodObject<{
            variant: z.ZodString;
            weight: z.ZodString;
        }, z.core.$strip>;
        letterSpacing: z.ZodNumber;
        lineHeight: z.ZodNumber;
        resizeOnEdit: z.ZodBoolean;
        strokeColor: z.ZodString;
        strokeWidth: z.ZodNumber;
        text: z.ZodString;
        type: z.ZodLiteral<"text">;
        trackId: z.ZodString;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    }, z.core.$strip>>;
    timelineItems: z.ZodArray<z.ZodObject<{
        assetId: z.ZodString;
        volume: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            level: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        playbackRate: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        sourceIn: z.ZodNumber;
        trackId: z.ZodString;
        type: z.ZodLiteral<"timeline">;
        crop: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            top: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            right: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            bottom: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            left: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        keepAspectRatio: z.ZodBoolean;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    }, z.core.$strip>>;
    tracks: z.ZodArray<z.ZodObject<{
        autoSelect: z.ZodOptional<z.ZodBoolean>;
        syncLock: z.ZodOptional<z.ZodBoolean>;
        solo: z.ZodOptional<z.ZodBoolean>;
        audioDucking: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodObject<{
            role: z.ZodLiteral<"anchor">;
        }, z.core.$strip>, z.ZodObject<{
            attackMs: z.ZodOptional<z.ZodNumber>;
            duckDepthDb: z.ZodOptional<z.ZodNumber>;
            releaseMs: z.ZodOptional<z.ZodNumber>;
            role: z.ZodLiteral<"follower">;
        }, z.core.$strip>]>>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        locked: z.ZodOptional<z.ZodBoolean>;
        muted: z.ZodOptional<z.ZodBoolean>;
        name: z.ZodNullable<z.ZodString>;
        order: z.ZodNumber;
        type: z.ZodEnum<{
            unknown: "unknown";
            audio: "audio";
            video: "video";
        }>;
    }, z.core.$strip>>;
    videoItems: z.ZodArray<z.ZodObject<{
        assetId: z.ZodString;
        sourceIn: z.ZodNumber;
        trackId: z.ZodString;
        type: z.ZodLiteral<"video">;
        crop: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            top: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            right: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            bottom: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            left: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        keepAspectRatio: z.ZodBoolean;
        enabled: z.ZodOptional<z.ZodBoolean>;
        colorGrade: z.ZodOptional<z.ZodObject<{
            inputProfile: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                none: "none";
                "slog3-sgamut3cine": "slog3-sgamut3cine";
                "slog3-sgamut3": "slog3-sgamut3";
                "slog3-venice-cine": "slog3-venice-cine";
                "slog3-venice": "slog3-venice";
                logc3: "logc3";
                logc4: "logc4";
                clog2: "clog2";
                clog3: "clog3";
                redlog3g10: "redlog3g10";
                applelog: "applelog";
                "dlog-dgamut": "dlog-dgamut";
                "vlog-vgamut": "vlog-vgamut";
                bmdfilm5: "bmdfilm5";
            }>>;
            sourceLut: z.ZodOptional<z.ZodString>;
            enabled: z.ZodBoolean;
            corrections: z.ZodArray<z.ZodObject<{
                saturation: z.ZodOptional<z.ZodNumber>;
                fade: z.ZodOptional<z.ZodNumber>;
                temperature: z.ZodOptional<z.ZodNumber>;
                contrast: z.ZodOptional<z.ZodNumber>;
                highlights: z.ZodOptional<z.ZodNumber>;
                shadows: z.ZodOptional<z.ZodNumber>;
                tint: z.ZodOptional<z.ZodNumber>;
                automaticColor: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
                }, z.core.$strict>>>;
                basicEnabled: z.ZodOptional<z.ZodBoolean>;
                bleachBypass: z.ZodOptional<z.ZodNumber>;
                blueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                clarity: z.ZodOptional<z.ZodNumber>;
                colorBlend: z.ZodOptional<z.ZodNumber>;
                coreLook: z.ZodOptional<z.ZodEnum<{
                    cinematic: "cinematic";
                    neutral: "neutral";
                }>>;
                creativeEnabled: z.ZodOptional<z.ZodBoolean>;
                curvesEnabled: z.ZodOptional<z.ZodBoolean>;
                damageDustCount: z.ZodOptional<z.ZodNumber>;
                damageDustDiameter: z.ZodOptional<z.ZodNumber>;
                damageEnabled: z.ZodOptional<z.ZodBoolean>;
                damageScratchCount: z.ZodOptional<z.ZodNumber>;
                damageScratchDarkening: z.ZodOptional<z.ZodNumber>;
                damageScratchLightening: z.ZodOptional<z.ZodNumber>;
                damageScratchWidth: z.ZodOptional<z.ZodNumber>;
                damageSeed: z.ZodOptional<z.ZodNumber>;
                effectsBlend: z.ZodOptional<z.ZodNumber>;
                exposure: z.ZodOptional<z.ZodNumber>;
                fadeRolloff: z.ZodOptional<z.ZodNumber>;
                filmEffectsEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateCurvature: z.ZodOptional<z.ZodNumber>;
                filmGateCurvatureEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGateEnabled: z.ZodOptional<z.ZodBoolean>;
                filmGatePadding: z.ZodOptional<z.ZodNumber>;
                filmGateRatio: z.ZodOptional<z.ZodNumber>;
                filmGateSoftness: z.ZodOptional<z.ZodNumber>;
                filmLookBlend: z.ZodOptional<z.ZodNumber>;
                flickerDown: z.ZodOptional<z.ZodNumber>;
                flickerEnabled: z.ZodOptional<z.ZodBoolean>;
                flickerFrames: z.ZodOptional<z.ZodNumber>;
                flickerSeed: z.ZodOptional<z.ZodNumber>;
                flickerUp: z.ZodOptional<z.ZodNumber>;
                gain_b: z.ZodOptional<z.ZodNumber>;
                gain_g: z.ZodOptional<z.ZodNumber>;
                gain_r: z.ZodOptional<z.ZodNumber>;
                gamma_b: z.ZodOptional<z.ZodNumber>;
                gamma_g: z.ZodOptional<z.ZodNumber>;
                gamma_r: z.ZodOptional<z.ZodNumber>;
                grainAmount: z.ZodOptional<z.ZodNumber>;
                grainApplyToBlack: z.ZodOptional<z.ZodBoolean>;
                grainEnabled: z.ZodOptional<z.ZodBoolean>;
                grainImageDefocus: z.ZodOptional<z.ZodNumber>;
                grainSaturation: z.ZodOptional<z.ZodNumber>;
                grainSize: z.ZodOptional<z.ZodNumber>;
                grainSoftness: z.ZodOptional<z.ZodNumber>;
                greenCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hslEnabled: z.ZodOptional<z.ZodBoolean>;
                hslHueAqua: z.ZodOptional<z.ZodNumber>;
                hslHueBlue: z.ZodOptional<z.ZodNumber>;
                hslHueGreen: z.ZodOptional<z.ZodNumber>;
                hslHueMagenta: z.ZodOptional<z.ZodNumber>;
                hslHueOrange: z.ZodOptional<z.ZodNumber>;
                hslHuePurple: z.ZodOptional<z.ZodNumber>;
                hslHueRed: z.ZodOptional<z.ZodNumber>;
                hslHueYellow: z.ZodOptional<z.ZodNumber>;
                hslLuminanceAqua: z.ZodOptional<z.ZodNumber>;
                hslLuminanceBlue: z.ZodOptional<z.ZodNumber>;
                hslLuminanceGreen: z.ZodOptional<z.ZodNumber>;
                hslLuminanceMagenta: z.ZodOptional<z.ZodNumber>;
                hslLuminanceOrange: z.ZodOptional<z.ZodNumber>;
                hslLuminancePurple: z.ZodOptional<z.ZodNumber>;
                hslLuminanceRed: z.ZodOptional<z.ZodNumber>;
                hslLuminanceYellow: z.ZodOptional<z.ZodNumber>;
                hslSaturationAqua: z.ZodOptional<z.ZodNumber>;
                hslSaturationBlue: z.ZodOptional<z.ZodNumber>;
                hslSaturationGreen: z.ZodOptional<z.ZodNumber>;
                hslSaturationMagenta: z.ZodOptional<z.ZodNumber>;
                hslSaturationOrange: z.ZodOptional<z.ZodNumber>;
                hslSaturationPurple: z.ZodOptional<z.ZodNumber>;
                hslSaturationRed: z.ZodOptional<z.ZodNumber>;
                hslSaturationYellow: z.ZodOptional<z.ZodNumber>;
                hueVsHueCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsLuminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                hueVsSaturationCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                lift_b: z.ZodOptional<z.ZodNumber>;
                lift_g: z.ZodOptional<z.ZodNumber>;
                lift_r: z.ZodOptional<z.ZodNumber>;
                lookLut: z.ZodOptional<z.ZodString>;
                lookLutIntensity: z.ZodOptional<z.ZodNumber>;
                luminanceCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                redCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                rgbCurve: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                }, z.core.$strip>>>;
                richness: z.ZodOptional<z.ZodNumber>;
                skinBias: z.ZodOptional<z.ZodNumber>;
                splitAmount: z.ZodOptional<z.ZodNumber>;
                splitEnabled: z.ZodOptional<z.ZodBoolean>;
                splitHue: z.ZodOptional<z.ZodNumber>;
                splitMode: z.ZodOptional<z.ZodEnum<{
                    strong: "strong";
                    natural: "natural";
                }>>;
                splitPivot: z.ZodOptional<z.ZodNumber>;
                subtractiveSat: z.ZodOptional<z.ZodNumber>;
                vignetteAmount: z.ZodOptional<z.ZodNumber>;
                vignetteEnabled: z.ZodOptional<z.ZodBoolean>;
                vignetteSize: z.ZodOptional<z.ZodNumber>;
                vignetteSoftness: z.ZodOptional<z.ZodNumber>;
                wheelsEnabled: z.ZodOptional<z.ZodBoolean>;
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                enabled: z.ZodBoolean;
                mask: z.ZodOptional<z.ZodObject<{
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
                    nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                    corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        mask: z.ZodOptional<z.ZodObject<{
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
            nodes: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
            corrections: z.ZodArray<z.ZodType<import("./index.ts").MaskTool, unknown, z.core.$ZodTypeInternals<import("./index.ts").MaskTool, unknown>>>;
        }, z.core.$strict>>;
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
        composite: z.ZodOptional<z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            opacity: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            blendingMode: z.ZodCodec<z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>, z.ZodEnum<{
                normal: "normal";
                color: "color";
                "color-burn": "color-burn";
                "color-dodge": "color-dodge";
                darken: "darken";
                difference: "difference";
                exclusion: "exclusion";
                "hard-light": "hard-light";
                hue: "hue";
                lighten: "lighten";
                luminosity: "luminosity";
                multiply: "multiply";
                overlay: "overlay";
                saturation: "saturation";
                screen: "screen";
                "soft-light": "soft-light";
            }>>;
            borderRadius: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
        }, z.core.$strict>>;
        transform: z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            height: z.ZodNumber;
            left: z.ZodNumber;
            rotation: z.ZodCodec<z.ZodOptional<z.ZodNumber>, z.ZodNumber>;
            top: z.ZodNumber;
            width: z.ZodNumber;
        }, z.core.$strict>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        fadeInDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        fadeOutDurationFrames: z.ZodDefault<z.ZodOptional<z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>>>;
        id: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
        stabilization: z.ZodOptional<z.ZodObject<{
            cropPolicy: z.ZodDefault<z.ZodEnum<{
                transparent: "transparent";
                auto: "auto";
            }>>;
            enabled: z.ZodBoolean;
            smoothingDurationSeconds: z.ZodDefault<z.ZodNumber>;
            strength: z.ZodDefault<z.ZodNumber>;
        }, z.core.$strict>>;
        appearance: z.ZodOptional<z.ZodObject<{
            beauty: z.ZodOptional<z.ZodObject<{
                enabled: z.ZodBoolean;
                settings: z.ZodObject<{
                    mode: z.ZodEnum<{
                        individual: "individual";
                        unified: "unified";
                    }>;
                    groups: z.ZodRecord<z.ZodString, z.ZodBoolean>;
                    global: z.ZodRecord<z.ZodString, z.ZodNumber>;
                    people: z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodNumber>>;
                    skinTone: z.ZodObject<{
                        id: z.ZodNullable<z.ZodString>;
                        temperature: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>;
                    makeup: z.ZodRecord<z.ZodString, z.ZodObject<{
                        selected: z.ZodRecord<z.ZodString, z.ZodObject<{
                            id: z.ZodString;
                            amount: z.ZodNumber;
                        }, z.core.$strict>>;
                        disabledParts: z.ZodArray<z.ZodString>;
                    }, z.core.$strict>>;
                    preset: z.ZodNullable<z.ZodObject<{
                        id: z.ZodString;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                    manual: z.ZodObject<{
                        tool: z.ZodEnum<{
                            smooth: "smooth";
                            liquify: "liquify";
                            blemish: "blemish";
                        }>;
                        size: z.ZodNumber;
                        strength: z.ZodNumber;
                        erase: z.ZodBoolean;
                        protectFeatures: z.ZodBoolean;
                        strokes: z.ZodArray<z.ZodObject<{
                            id: z.ZodString;
                            personId: z.ZodString;
                            space: z.ZodDefault<z.ZodEnum<{
                                source: "source";
                                "face-uv": "face-uv";
                            }>>;
                            tool: z.ZodEnum<{
                                smooth: "smooth";
                                liquify: "liquify";
                                blemish: "blemish";
                            }>;
                            points: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                            size: z.ZodNumber;
                            strength: z.ZodNumber;
                            erase: z.ZodBoolean;
                        }, z.core.$strict>>;
                    }, z.core.$strict>;
                    bodyRegions: z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        tool: z.ZodEnum<{
                            scale: "scale";
                            stretch: "stretch";
                            slim: "slim";
                        }>;
                        center: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        size: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        rotation: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>;
            body: z.ZodOptional<z.ZodObject<{
                enabled: z.ZodBoolean;
                settings: z.ZodObject<{
                    mode: z.ZodEnum<{
                        individual: "individual";
                        unified: "unified";
                    }>;
                    groups: z.ZodRecord<z.ZodString, z.ZodBoolean>;
                    global: z.ZodRecord<z.ZodString, z.ZodNumber>;
                    people: z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodNumber>>;
                    skinTone: z.ZodObject<{
                        id: z.ZodNullable<z.ZodString>;
                        temperature: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>;
                    makeup: z.ZodRecord<z.ZodString, z.ZodObject<{
                        selected: z.ZodRecord<z.ZodString, z.ZodObject<{
                            id: z.ZodString;
                            amount: z.ZodNumber;
                        }, z.core.$strict>>;
                        disabledParts: z.ZodArray<z.ZodString>;
                    }, z.core.$strict>>;
                    preset: z.ZodNullable<z.ZodObject<{
                        id: z.ZodString;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                    manual: z.ZodObject<{
                        tool: z.ZodEnum<{
                            smooth: "smooth";
                            liquify: "liquify";
                            blemish: "blemish";
                        }>;
                        size: z.ZodNumber;
                        strength: z.ZodNumber;
                        erase: z.ZodBoolean;
                        protectFeatures: z.ZodBoolean;
                        strokes: z.ZodArray<z.ZodObject<{
                            id: z.ZodString;
                            personId: z.ZodString;
                            space: z.ZodDefault<z.ZodEnum<{
                                source: "source";
                                "face-uv": "face-uv";
                            }>>;
                            tool: z.ZodEnum<{
                                smooth: "smooth";
                                liquify: "liquify";
                                blemish: "blemish";
                            }>;
                            points: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                            size: z.ZodNumber;
                            strength: z.ZodNumber;
                            erase: z.ZodBoolean;
                        }, z.core.$strict>>;
                    }, z.core.$strict>;
                    bodyRegions: z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        tool: z.ZodEnum<{
                            scale: "scale";
                            stretch: "stretch";
                            slim: "slim";
                        }>;
                        center: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        size: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
                        rotation: z.ZodNumber;
                        amount: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        processing: z.ZodOptional<z.ZodType<import("./items.ts").MediaProcessingConfiguration, unknown, z.core.$ZodTypeInternals<import("./items.ts").MediaProcessingConfiguration, unknown>>>;
        direction: z.ZodOptional<z.ZodEnum<{
            reverse: "reverse";
            forward: "forward";
        }>>;
        speed: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
            mode: z.ZodLiteral<"constant">;
            rate: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            mode: z.ZodLiteral<"curve">;
            interpolation: z.ZodEnum<{
                linear: "linear";
                smooth: "smooth";
            }>;
            points: z.ZodArray<z.ZodObject<{
                sourceTimestamp: z.ZodNumber;
                rate: z.ZodNumber;
            }, z.core.$strict>>;
            enabled: z.ZodCodec<z.ZodOptional<z.ZodBoolean>, z.ZodBoolean>;
        }, z.core.$strict>], "mode">>;
        playbackRate: z.ZodOptional<z.ZodNever>;
        speedCurve: z.ZodOptional<z.ZodNever>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare function decodeStoredTimelineItem(property: string, value: unknown): Record<string, unknown>;
