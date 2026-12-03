import { z } from "zod/v4";
export declare const captionCssEasingSchema: z.ZodString;
export declare const captionCssClipPathSchema: z.ZodString;
export declare const captionCssAnimationTransformSchema: z.ZodObject<{
    rotate: z.ZodOptional<z.ZodNumber>;
    scale: z.ZodOptional<z.ZodNumber>;
    translateX: z.ZodOptional<z.ZodString>;
    translateY: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export declare const captionCssAnimationKeyframeSchema: z.ZodObject<{
    clipPath: z.ZodOptional<z.ZodString>;
    offset: z.ZodNumber;
    opacity: z.ZodOptional<z.ZodNumber>;
    transform: z.ZodOptional<z.ZodObject<{
        rotate: z.ZodOptional<z.ZodNumber>;
        scale: z.ZodOptional<z.ZodNumber>;
        translateX: z.ZodOptional<z.ZodString>;
        translateY: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const captionCssAnimationPhaseSchema: z.ZodObject<{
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
}, z.core.$strict>;
export declare const captionHighlightCarryOverSchema: z.ZodObject<{
    durationMs: z.ZodNumber;
    easing: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export declare const captionCssAnimationSchema: z.ZodCodec<z.ZodUnknown, z.ZodObject<{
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
}, z.core.$strict>>;
export declare const captionRevealSchema: z.ZodObject<{
    mode: z.ZodEnum<{
        all: "all";
        progressive: "progressive";
    }>;
    unit: z.ZodLiteral<"word">;
}, z.core.$strict>;
export declare const captionBackgroundSchema: z.ZodObject<{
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
}, z.core.$strip>;
export declare const captionTokenStyleSchema: z.ZodObject<{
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
}, z.core.$strict>;
export declare const captionActiveStyleSchema: z.ZodObject<{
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
}, z.core.$strict>;
export declare const captionStackedActiveStyleSchema: z.ZodObject<{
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
}, z.core.$strict>;
export declare const captionStyleSchema: z.ZodObject<{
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
    align: z.ZodOptional<z.ZodEnum<{
        center: "center";
        left: "left";
        right: "right";
    }>>;
    backgroundColor: z.ZodOptional<z.ZodString>;
    backgroundOpacity: z.ZodOptional<z.ZodNumber>;
    backgroundRadius: z.ZodOptional<z.ZodNumber>;
    color: z.ZodOptional<z.ZodString>;
    decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
    direction: z.ZodOptional<z.ZodEnum<{
        auto: "auto";
        ltr: "ltr";
        rtl: "rtl";
    }>>;
    displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        single: "single";
        stacked: "stacked";
    }>>>;
    fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
    fontFamily: z.ZodOptional<z.ZodString>;
    fontSize: z.ZodOptional<z.ZodNumber>;
    fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
        italic: z.ZodOptional<z.ZodBoolean>;
        variant: z.ZodOptional<z.ZodString>;
        weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
    }, z.core.$strip>]>>;
    fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
    highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
    highlightUnit: z.ZodOptional<z.ZodEnum<{
        off: "off";
        line: "line";
        word: "word";
    }>>;
    letterSpacing: z.ZodOptional<z.ZodNumber>;
    lineHeight: z.ZodOptional<z.ZodNumber>;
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
    opacity: z.ZodOptional<z.ZodNumber>;
    rotation: z.ZodOptional<z.ZodNumber>;
    padding: z.ZodOptional<z.ZodNumber>;
    pacing: z.ZodOptional<z.ZodEnum<{
        auto: "auto";
        word: "word";
        phrase: "phrase";
    }>>;
    punctuationMode: z.ZodOptional<z.ZodEnum<{
        all: "all";
        none: "none";
        default: "default";
    }>>;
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
    wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
    wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
export declare const translationSourceBindingSchema: z.ZodObject<{
    translationAssetId: z.ZodString;
    segmentId: z.ZodString;
    text: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const storedCaptionTokenSchema: z.ZodObject<{
    displayReplacementHead: z.ZodOptional<z.ZodBoolean>;
    displayReplacementTail: z.ZodOptional<z.ZodBoolean>;
    end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
    highlight: z.ZodOptional<z.ZodBoolean>;
    hidden: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
    id: z.ZodString;
    languageCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lineIndex: z.ZodOptional<z.ZodNumber>;
    manualGroupId: z.ZodOptional<z.ZodString>;
    rawText: z.ZodOptional<z.ZodString>;
    sourceOccurrenceId: z.ZodOptional<z.ZodString>;
    sourceTokenIds: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
    start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
    text: z.ZodString;
    timingSource: z.ZodOptional<z.ZodEnum<{
        manual: "manual";
        aligned: "aligned";
        measured: "measured";
    }>>;
    translationSource: z.ZodOptional<z.ZodObject<{
        translationAssetId: z.ZodString;
        segmentId: z.ZodString;
        text: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$loose>;
export declare const storedCaptionCardSchema: z.ZodObject<{
    detached: z.ZodOptional<z.ZodBoolean>;
    locked: z.ZodOptional<z.ZodBoolean>;
    timingEdited: z.ZodOptional<z.ZodBoolean>;
    translationSource: z.ZodOptional<z.ZodObject<{
        translationAssetId: z.ZodString;
        segmentId: z.ZodString;
        text: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
    height: z.ZodOptional<z.ZodNumber>;
    hidden: z.ZodOptional<z.ZodBoolean>;
    id: z.ZodString;
    left: z.ZodOptional<z.ZodNumber>;
    start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
    style: z.ZodOptional<z.ZodObject<{
        reveal: z.ZodOptional<z.ZodObject<{
            mode: z.ZodEnum<{
                all: "all";
                progressive: "progressive";
            }>;
            unit: z.ZodLiteral<"word">;
        }, z.core.$strict>>;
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
        align: z.ZodOptional<z.ZodEnum<{
            center: "center";
            left: "left";
            right: "right";
        }>>;
        backgroundColor: z.ZodOptional<z.ZodString>;
        backgroundOpacity: z.ZodOptional<z.ZodNumber>;
        backgroundRadius: z.ZodOptional<z.ZodNumber>;
        color: z.ZodOptional<z.ZodString>;
        decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
        direction: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            ltr: "ltr";
            rtl: "rtl";
        }>>;
        displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            single: "single";
            stacked: "stacked";
        }>>>;
        fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        fontFamily: z.ZodOptional<z.ZodString>;
        fontSize: z.ZodOptional<z.ZodNumber>;
        fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
            italic: z.ZodOptional<z.ZodBoolean>;
            variant: z.ZodOptional<z.ZodString>;
            weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        }, z.core.$strip>]>>;
        fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        highlightUnit: z.ZodOptional<z.ZodEnum<{
            off: "off";
            line: "line";
            word: "word";
        }>>;
        letterSpacing: z.ZodOptional<z.ZodNumber>;
        lineHeight: z.ZodOptional<z.ZodNumber>;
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
        opacity: z.ZodOptional<z.ZodNumber>;
        rotation: z.ZodOptional<z.ZodNumber>;
        padding: z.ZodOptional<z.ZodNumber>;
        pacing: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            word: "word";
            phrase: "phrase";
        }>>;
        punctuationMode: z.ZodOptional<z.ZodEnum<{
            all: "all";
            none: "none";
            default: "default";
        }>>;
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
        wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
        wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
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
        }, z.core.$loose>>;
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
        }, z.core.$loose>>;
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
        }, z.core.$loose>>;
    }, z.core.$loose>>;
    textStyleRanges: z.ZodOptional<z.ZodArray<z.ZodObject<{
        endOffset: z.ZodNumber;
        id: z.ZodString;
        lineIndex: z.ZodNumber;
        selectedText: z.ZodString;
        emphasis: z.ZodOptional<z.ZodBoolean>;
        startOffset: z.ZodNumber;
        style: z.ZodObject<{
            backgroundColor: z.ZodOptional<z.ZodString>;
            color: z.ZodOptional<z.ZodString>;
            fontFamily: z.ZodOptional<z.ZodString>;
            fontSizeScale: z.ZodOptional<z.ZodNumber>;
            fontStyle: z.ZodOptional<z.ZodEnum<{
                normal: "normal";
                italic: "italic";
            }>>;
            fontWeight: z.ZodOptional<z.ZodString>;
            strokeColor: z.ZodOptional<z.ZodString>;
            strokeWidth: z.ZodOptional<z.ZodNumber>;
            textDecoration: z.ZodOptional<z.ZodEnum<{
                none: "none";
                underline: "underline";
            }>>;
            textShadow: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>;
    }, z.core.$strip>>>;
    tokens: z.ZodArray<z.ZodObject<{
        displayReplacementHead: z.ZodOptional<z.ZodBoolean>;
        displayReplacementTail: z.ZodOptional<z.ZodBoolean>;
        end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
        highlight: z.ZodOptional<z.ZodBoolean>;
        hidden: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
        id: z.ZodString;
        languageCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        lineIndex: z.ZodOptional<z.ZodNumber>;
        manualGroupId: z.ZodOptional<z.ZodString>;
        rawText: z.ZodOptional<z.ZodString>;
        sourceOccurrenceId: z.ZodOptional<z.ZodString>;
        sourceTokenIds: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
        text: z.ZodString;
        timingSource: z.ZodOptional<z.ZodEnum<{
            manual: "manual";
            aligned: "aligned";
            measured: "measured";
        }>>;
        translationSource: z.ZodOptional<z.ZodObject<{
            translationAssetId: z.ZodString;
            segmentId: z.ZodString;
            text: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
    }, z.core.$loose>>;
    top: z.ZodOptional<z.ZodNumber>;
    width: z.ZodOptional<z.ZodNumber>;
}, z.core.$loose>;
export declare const storedCaptionTrackSchema: z.ZodObject<{
    migrationBaseline: z.ZodOptional<z.ZodObject<{
        version: z.ZodLiteral<1>;
        requiresRebase: z.ZodOptional<z.ZodBoolean>;
        inputFingerprint: z.ZodString;
        wordCount: z.ZodNumber;
        assetIds: z.ZodArray<z.ZodString>;
    }, z.core.$strip>>;
    suppressedTokenIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    translationAssetIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    name: z.ZodOptional<z.ZodString>;
    locked: z.ZodOptional<z.ZodBoolean>;
    cards: z.ZodArray<z.ZodObject<{
        detached: z.ZodOptional<z.ZodBoolean>;
        locked: z.ZodOptional<z.ZodBoolean>;
        timingEdited: z.ZodOptional<z.ZodBoolean>;
        translationSource: z.ZodOptional<z.ZodObject<{
            translationAssetId: z.ZodString;
            segmentId: z.ZodString;
            text: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
        height: z.ZodOptional<z.ZodNumber>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        left: z.ZodOptional<z.ZodNumber>;
        start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
        style: z.ZodOptional<z.ZodObject<{
            reveal: z.ZodOptional<z.ZodObject<{
                mode: z.ZodEnum<{
                    all: "all";
                    progressive: "progressive";
                }>;
                unit: z.ZodLiteral<"word">;
            }, z.core.$strict>>;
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
            align: z.ZodOptional<z.ZodEnum<{
                center: "center";
                left: "left";
                right: "right";
            }>>;
            backgroundColor: z.ZodOptional<z.ZodString>;
            backgroundOpacity: z.ZodOptional<z.ZodNumber>;
            backgroundRadius: z.ZodOptional<z.ZodNumber>;
            color: z.ZodOptional<z.ZodString>;
            decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
            direction: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                ltr: "ltr";
                rtl: "rtl";
            }>>;
            displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                single: "single";
                stacked: "stacked";
            }>>>;
            fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
            fontFamily: z.ZodOptional<z.ZodString>;
            fontSize: z.ZodOptional<z.ZodNumber>;
            fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
                italic: z.ZodOptional<z.ZodBoolean>;
                variant: z.ZodOptional<z.ZodString>;
                weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
            }, z.core.$strip>]>>;
            fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
            highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
            highlightUnit: z.ZodOptional<z.ZodEnum<{
                off: "off";
                line: "line";
                word: "word";
            }>>;
            letterSpacing: z.ZodOptional<z.ZodNumber>;
            lineHeight: z.ZodOptional<z.ZodNumber>;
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
            opacity: z.ZodOptional<z.ZodNumber>;
            rotation: z.ZodOptional<z.ZodNumber>;
            padding: z.ZodOptional<z.ZodNumber>;
            pacing: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                word: "word";
                phrase: "phrase";
            }>>;
            punctuationMode: z.ZodOptional<z.ZodEnum<{
                all: "all";
                none: "none";
                default: "default";
            }>>;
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
            wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
            wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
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
            }, z.core.$loose>>;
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
            }, z.core.$loose>>;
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
            }, z.core.$loose>>;
        }, z.core.$loose>>;
        textStyleRanges: z.ZodOptional<z.ZodArray<z.ZodObject<{
            endOffset: z.ZodNumber;
            id: z.ZodString;
            lineIndex: z.ZodNumber;
            selectedText: z.ZodString;
            emphasis: z.ZodOptional<z.ZodBoolean>;
            startOffset: z.ZodNumber;
            style: z.ZodObject<{
                backgroundColor: z.ZodOptional<z.ZodString>;
                color: z.ZodOptional<z.ZodString>;
                fontFamily: z.ZodOptional<z.ZodString>;
                fontSizeScale: z.ZodOptional<z.ZodNumber>;
                fontStyle: z.ZodOptional<z.ZodEnum<{
                    normal: "normal";
                    italic: "italic";
                }>>;
                fontWeight: z.ZodOptional<z.ZodString>;
                strokeColor: z.ZodOptional<z.ZodString>;
                strokeWidth: z.ZodOptional<z.ZodNumber>;
                textDecoration: z.ZodOptional<z.ZodEnum<{
                    none: "none";
                    underline: "underline";
                }>>;
                textShadow: z.ZodOptional<z.ZodString>;
            }, z.core.$strip>;
        }, z.core.$strip>>>;
        tokens: z.ZodArray<z.ZodObject<{
            displayReplacementHead: z.ZodOptional<z.ZodBoolean>;
            displayReplacementTail: z.ZodOptional<z.ZodBoolean>;
            end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
            highlight: z.ZodOptional<z.ZodBoolean>;
            hidden: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
            id: z.ZodString;
            languageCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            lineIndex: z.ZodOptional<z.ZodNumber>;
            manualGroupId: z.ZodOptional<z.ZodString>;
            rawText: z.ZodOptional<z.ZodString>;
            sourceOccurrenceId: z.ZodOptional<z.ZodString>;
            sourceTokenIds: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
            start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
            text: z.ZodString;
            timingSource: z.ZodOptional<z.ZodEnum<{
                manual: "manual";
                aligned: "aligned";
                measured: "measured";
            }>>;
            translationSource: z.ZodOptional<z.ZodObject<{
                translationAssetId: z.ZodString;
                segmentId: z.ZodString;
                text: z.ZodOptional<z.ZodString>;
            }, z.core.$strip>>;
        }, z.core.$loose>>;
        top: z.ZodOptional<z.ZodNumber>;
        width: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>>;
    height: z.ZodOptional<z.ZodNumber>;
    id: z.ZodString;
    languageCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    left: z.ZodOptional<z.ZodNumber>;
    sourceTrackId: z.ZodCodec<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodNullable<z.ZodString>>;
    style: z.ZodOptional<z.ZodObject<{
        reveal: z.ZodOptional<z.ZodObject<{
            mode: z.ZodEnum<{
                all: "all";
                progressive: "progressive";
            }>;
            unit: z.ZodLiteral<"word">;
        }, z.core.$strict>>;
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
        align: z.ZodOptional<z.ZodEnum<{
            center: "center";
            left: "left";
            right: "right";
        }>>;
        backgroundColor: z.ZodOptional<z.ZodString>;
        backgroundOpacity: z.ZodOptional<z.ZodNumber>;
        backgroundRadius: z.ZodOptional<z.ZodNumber>;
        color: z.ZodOptional<z.ZodString>;
        decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
        direction: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            ltr: "ltr";
            rtl: "rtl";
        }>>;
        displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            single: "single";
            stacked: "stacked";
        }>>>;
        fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        fontFamily: z.ZodOptional<z.ZodString>;
        fontSize: z.ZodOptional<z.ZodNumber>;
        fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
            italic: z.ZodOptional<z.ZodBoolean>;
            variant: z.ZodOptional<z.ZodString>;
            weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        }, z.core.$strip>]>>;
        fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
        highlightUnit: z.ZodOptional<z.ZodEnum<{
            off: "off";
            line: "line";
            word: "word";
        }>>;
        letterSpacing: z.ZodOptional<z.ZodNumber>;
        lineHeight: z.ZodOptional<z.ZodNumber>;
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
        opacity: z.ZodOptional<z.ZodNumber>;
        rotation: z.ZodOptional<z.ZodNumber>;
        padding: z.ZodOptional<z.ZodNumber>;
        pacing: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            word: "word";
            phrase: "phrase";
        }>>;
        punctuationMode: z.ZodOptional<z.ZodEnum<{
            all: "all";
            none: "none";
            default: "default";
        }>>;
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
        wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
        wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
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
        }, z.core.$loose>>;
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
        }, z.core.$loose>>;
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
        }, z.core.$loose>>;
        preset: z.ZodOptional<z.ZodString>;
    }, z.core.$loose>>;
    top: z.ZodOptional<z.ZodNumber>;
    visible: z.ZodOptional<z.ZodBoolean>;
    width: z.ZodOptional<z.ZodNumber>;
}, z.core.$loose>;
export declare const storedCaptionModelSchema: z.ZodObject<{
    tracks: z.ZodArray<z.ZodObject<{
        migrationBaseline: z.ZodOptional<z.ZodObject<{
            version: z.ZodLiteral<1>;
            requiresRebase: z.ZodOptional<z.ZodBoolean>;
            inputFingerprint: z.ZodString;
            wordCount: z.ZodNumber;
            assetIds: z.ZodArray<z.ZodString>;
        }, z.core.$strip>>;
        suppressedTokenIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        translationAssetIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        name: z.ZodOptional<z.ZodString>;
        locked: z.ZodOptional<z.ZodBoolean>;
        cards: z.ZodArray<z.ZodObject<{
            detached: z.ZodOptional<z.ZodBoolean>;
            locked: z.ZodOptional<z.ZodBoolean>;
            timingEdited: z.ZodOptional<z.ZodBoolean>;
            translationSource: z.ZodOptional<z.ZodObject<{
                translationAssetId: z.ZodString;
                segmentId: z.ZodString;
                text: z.ZodOptional<z.ZodString>;
            }, z.core.$strip>>;
            end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
            height: z.ZodOptional<z.ZodNumber>;
            hidden: z.ZodOptional<z.ZodBoolean>;
            id: z.ZodString;
            left: z.ZodOptional<z.ZodNumber>;
            start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
            style: z.ZodOptional<z.ZodObject<{
                reveal: z.ZodOptional<z.ZodObject<{
                    mode: z.ZodEnum<{
                        all: "all";
                        progressive: "progressive";
                    }>;
                    unit: z.ZodLiteral<"word">;
                }, z.core.$strict>>;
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
                align: z.ZodOptional<z.ZodEnum<{
                    center: "center";
                    left: "left";
                    right: "right";
                }>>;
                backgroundColor: z.ZodOptional<z.ZodString>;
                backgroundOpacity: z.ZodOptional<z.ZodNumber>;
                backgroundRadius: z.ZodOptional<z.ZodNumber>;
                color: z.ZodOptional<z.ZodString>;
                decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
                direction: z.ZodOptional<z.ZodEnum<{
                    auto: "auto";
                    ltr: "ltr";
                    rtl: "rtl";
                }>>;
                displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                    single: "single";
                    stacked: "stacked";
                }>>>;
                fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
                fontFamily: z.ZodOptional<z.ZodString>;
                fontSize: z.ZodOptional<z.ZodNumber>;
                fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
                    italic: z.ZodOptional<z.ZodBoolean>;
                    variant: z.ZodOptional<z.ZodString>;
                    weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                }, z.core.$strip>]>>;
                fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
                highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
                highlightUnit: z.ZodOptional<z.ZodEnum<{
                    off: "off";
                    line: "line";
                    word: "word";
                }>>;
                letterSpacing: z.ZodOptional<z.ZodNumber>;
                lineHeight: z.ZodOptional<z.ZodNumber>;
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
                opacity: z.ZodOptional<z.ZodNumber>;
                rotation: z.ZodOptional<z.ZodNumber>;
                padding: z.ZodOptional<z.ZodNumber>;
                pacing: z.ZodOptional<z.ZodEnum<{
                    auto: "auto";
                    word: "word";
                    phrase: "phrase";
                }>>;
                punctuationMode: z.ZodOptional<z.ZodEnum<{
                    all: "all";
                    none: "none";
                    default: "default";
                }>>;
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
                wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
                wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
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
                }, z.core.$loose>>;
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
                }, z.core.$loose>>;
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
                }, z.core.$loose>>;
            }, z.core.$loose>>;
            textStyleRanges: z.ZodOptional<z.ZodArray<z.ZodObject<{
                endOffset: z.ZodNumber;
                id: z.ZodString;
                lineIndex: z.ZodNumber;
                selectedText: z.ZodString;
                emphasis: z.ZodOptional<z.ZodBoolean>;
                startOffset: z.ZodNumber;
                style: z.ZodObject<{
                    backgroundColor: z.ZodOptional<z.ZodString>;
                    color: z.ZodOptional<z.ZodString>;
                    fontFamily: z.ZodOptional<z.ZodString>;
                    fontSizeScale: z.ZodOptional<z.ZodNumber>;
                    fontStyle: z.ZodOptional<z.ZodEnum<{
                        normal: "normal";
                        italic: "italic";
                    }>>;
                    fontWeight: z.ZodOptional<z.ZodString>;
                    strokeColor: z.ZodOptional<z.ZodString>;
                    strokeWidth: z.ZodOptional<z.ZodNumber>;
                    textDecoration: z.ZodOptional<z.ZodEnum<{
                        none: "none";
                        underline: "underline";
                    }>>;
                    textShadow: z.ZodOptional<z.ZodString>;
                }, z.core.$strip>;
            }, z.core.$strip>>>;
            tokens: z.ZodArray<z.ZodObject<{
                displayReplacementHead: z.ZodOptional<z.ZodBoolean>;
                displayReplacementTail: z.ZodOptional<z.ZodBoolean>;
                end: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
                highlight: z.ZodOptional<z.ZodBoolean>;
                hidden: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
                id: z.ZodString;
                languageCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                lineIndex: z.ZodOptional<z.ZodNumber>;
                manualGroupId: z.ZodOptional<z.ZodString>;
                rawText: z.ZodOptional<z.ZodString>;
                sourceOccurrenceId: z.ZodOptional<z.ZodString>;
                sourceTokenIds: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
                start: z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>;
                text: z.ZodString;
                timingSource: z.ZodOptional<z.ZodEnum<{
                    manual: "manual";
                    aligned: "aligned";
                    measured: "measured";
                }>>;
                translationSource: z.ZodOptional<z.ZodObject<{
                    translationAssetId: z.ZodString;
                    segmentId: z.ZodString;
                    text: z.ZodOptional<z.ZodString>;
                }, z.core.$strip>>;
            }, z.core.$loose>>;
            top: z.ZodOptional<z.ZodNumber>;
            width: z.ZodOptional<z.ZodNumber>;
        }, z.core.$loose>>;
        height: z.ZodOptional<z.ZodNumber>;
        id: z.ZodString;
        languageCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        left: z.ZodOptional<z.ZodNumber>;
        sourceTrackId: z.ZodCodec<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodNullable<z.ZodString>>;
        style: z.ZodOptional<z.ZodObject<{
            reveal: z.ZodOptional<z.ZodObject<{
                mode: z.ZodEnum<{
                    all: "all";
                    progressive: "progressive";
                }>;
                unit: z.ZodLiteral<"word">;
            }, z.core.$strict>>;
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
            align: z.ZodOptional<z.ZodEnum<{
                center: "center";
                left: "left";
                right: "right";
            }>>;
            backgroundColor: z.ZodOptional<z.ZodString>;
            backgroundOpacity: z.ZodOptional<z.ZodNumber>;
            backgroundRadius: z.ZodOptional<z.ZodNumber>;
            color: z.ZodOptional<z.ZodString>;
            decorationSlot: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
            direction: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                ltr: "ltr";
                rtl: "rtl";
            }>>;
            displayMode: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                single: "single";
                stacked: "stacked";
            }>>>;
            fontFallbacks: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
            fontFamily: z.ZodOptional<z.ZodString>;
            fontSize: z.ZodOptional<z.ZodNumber>;
            fontStyle: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodObject<{
                italic: z.ZodOptional<z.ZodBoolean>;
                variant: z.ZodOptional<z.ZodString>;
                weight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
            }, z.core.$strip>]>>;
            fontWeight: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
            highlightColors: z.ZodOptional<z.ZodNullable<z.ZodArray<z.ZodString>>>;
            highlightUnit: z.ZodOptional<z.ZodEnum<{
                off: "off";
                line: "line";
                word: "word";
            }>>;
            letterSpacing: z.ZodOptional<z.ZodNumber>;
            lineHeight: z.ZodOptional<z.ZodNumber>;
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
            opacity: z.ZodOptional<z.ZodNumber>;
            rotation: z.ZodOptional<z.ZodNumber>;
            padding: z.ZodOptional<z.ZodNumber>;
            pacing: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                word: "word";
                phrase: "phrase";
            }>>;
            punctuationMode: z.ZodOptional<z.ZodEnum<{
                all: "all";
                none: "none";
                default: "default";
            }>>;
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
            wordGlow: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>>>;
            wordsPerPage: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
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
            }, z.core.$loose>>;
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
            }, z.core.$loose>>;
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
            }, z.core.$loose>>;
            preset: z.ZodOptional<z.ZodString>;
        }, z.core.$loose>>;
        top: z.ZodOptional<z.ZodNumber>;
        visible: z.ZodOptional<z.ZodBoolean>;
        width: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>>;
}, z.core.$strip>;
export type StoredCaptionToken = z.infer<typeof storedCaptionTokenSchema>;
export type StoredCaptionCard = z.infer<typeof storedCaptionCardSchema>;
export type StoredCaptionTrack = z.infer<typeof storedCaptionTrackSchema>;
export type StoredCaptionModel = z.infer<typeof storedCaptionModelSchema>;
