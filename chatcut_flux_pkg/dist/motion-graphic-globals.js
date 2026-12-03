// The globals supported in authored motion graphic JSX, and the members of
// namespaced globals.
//
// This is the contract between flux and the hosts that author motion graphics:
// hosts validate generated code against MOTION_GRAPHIC_GLOBALS before storing
// it, and the v8 runtime checks its public scope against the same list.
/**
 * Remotion helper packages injected as globals, by the names their packages
 * export.
 */
export const MOTION_GRAPHIC_TOOLKIT_EXPORTS = {
    "@remotion/animation-utils": ["interpolateStyles", "makeTransform"],
    "@remotion/layout-utils": [
        "fillTextBox",
        "fitText",
        "fitTextOnNLines",
        "measureText",
    ],
    // CameraMotionBlur is available by explicit package import only.
    "@remotion/motion-blur": ["Trail"],
    "@remotion/noise": ["noise2D", "noise3D", "noise4D"],
    "@remotion/paths": [
        "cutPath",
        "evolvePath",
        "extendViewBox",
        "getBoundingBox",
        "getLength",
        "getPointAtLength",
        "getSubpaths",
        "getTangentAtLength",
        "interpolatePath",
        "normalizePath",
        "parsePath",
        "resetPath",
        "reversePath",
        "scalePath",
        "translatePath",
        "warpPath",
    ],
    "@remotion/rounded-text-box": ["createRoundedTextBox"],
    "@remotion/shapes": [
        "Arrow",
        "Callout",
        "Circle",
        "Ellipse",
        "Heart",
        "Pie",
        "Polygon",
        "Rect",
        "Spark",
        "Star",
        "Triangle",
        "makeArrow",
        "makeCallout",
        "makeCircle",
        "makeEllipse",
        "makeHeart",
        "makePie",
        "makePolygon",
        "makeRect",
        "makeSpark",
        "makeStar",
        "makeTriangle",
    ],
};
/**
 * The transform builders of @remotion/animation-utils, grouped because their
 * package names (scale, rotate, translate) are what generated code uses for its
 * own numbers; as bare globals they would hide a missing declaration.
 */
export const MOTION_GRAPHIC_TRANSFORM_MEMBERS = [
    "matrix",
    "matrix3d",
    "perspective",
    "rotate",
    "rotate3d",
    "rotateX",
    "rotateY",
    "rotateZ",
    "scale",
    "scale3d",
    "scaleX",
    "scaleY",
    "scaleZ",
    "skew",
    "skewX",
    "skewY",
    "translate",
    "translate3d",
    "translateX",
    "translateY",
    "translateZ",
];
/** Perceptual colour maths, exposed as `culori.*`. */
export const MOTION_GRAPHIC_CULORI_MEMBERS = [
    "blend",
    "clampChroma",
    "converter",
    "easingSmoothstep",
    "fixupHueLonger",
    "fixupHueShorter",
    "formatCss",
    "formatHex",
    "formatHex8",
    "formatHsl",
    "formatRgb",
    "hsl",
    "interpolate",
    "interpolatorSplineBasis",
    "lab",
    "lch",
    "oklab",
    "oklch",
    "parse",
    "rgb",
    "samples",
    "toGamut",
    "wcagContrast",
    "wcagLuminance",
];
/**
 * Namespaced globals and their members. A host validator rejects any other
 * member, so a model guessing at an API gets told the real surface.
 */
export const MOTION_GRAPHIC_TOOLKIT_NAMESPACES = {
    culori: MOTION_GRAPHIC_CULORI_MEMBERS,
    Transform: MOTION_GRAPHIC_TRANSFORM_MEMBERS,
};
/** Every global supported in authored motion graphic JSX. */
export const MOTION_GRAPHIC_GLOBALS = [
    "React",
    "Math",
    "AbsoluteFill",
    "CaptionText",
    "Easing",
    "Img",
    "Loop",
    "Sequence",
    "Series",
    "Video",
    "interpolate",
    "interpolateColors",
    "random",
    "spring",
    "staticFile",
    "useCallback",
    "useCurrentFrame",
    "useEffect",
    "useLayoutEffect",
    "useMemo",
    "useRef",
    "useState",
    "useSpecialEffects",
    "useVideoConfig",
    ...Object.values(MOTION_GRAPHIC_TOOLKIT_EXPORTS).flat(),
    ...Object.keys(MOTION_GRAPHIC_TOOLKIT_NAMESPACES),
    // @remotion/gsap, with GSAP's DrawSVG, MorphSVG and MotionPath plugins registered.
    "useGsapTimeline",
    "FitText",
    "Icon",
    "d3",
];
