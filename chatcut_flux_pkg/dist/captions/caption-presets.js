export const DEFAULT_CAPTION_PRESET = "plain";
export const AUTO_CAPTION_PRESET = "auto";
export const WORD_HIGHLIGHT_FADE_ANIMATION = {
    enter: {
        durationMs: 130,
        easing: "ease-out",
        keyframes: [
            { offset: 0, opacity: 0 },
            { offset: 1, opacity: 1 },
        ],
    },
    exit: {
        durationMs: 100,
        easing: "ease-in",
        keyframes: [
            { offset: 0, opacity: 1 },
            { offset: 1, opacity: 0 },
        ],
    },
};
export const WORD_HIGHLIGHT_POP_ANIMATION = {
    enter: {
        durationMs: 150,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        keyframes: [
            { offset: 0, opacity: 0, transform: { scale: 0.82 } },
            { offset: 0.7, opacity: 1, transform: { scale: 1.06 } },
            { offset: 1, opacity: 1, transform: { scale: 1 } },
        ],
    },
    exit: {
        durationMs: 110,
        easing: "ease-in",
        keyframes: [
            { offset: 0, opacity: 1, transform: { scale: 1 } },
            { offset: 1, opacity: 0, transform: { scale: 0.94 } },
        ],
    },
};
export const WORD_HIGHLIGHT_SLIDE_ANIMATION = {
    enter: {
        durationMs: 140,
        easing: "ease-out",
        keyframes: [
            { offset: 0, transform: { translateX: "-0.25em" } },
            { offset: 1, transform: { translateX: "0em" } },
        ],
    },
    exit: {
        durationMs: 100,
        easing: "ease-in",
        keyframes: [
            { offset: 0, transform: { translateX: "0em" } },
            { offset: 1, transform: { translateX: "0.15em" } },
        ],
    },
};
export const WORD_HIGHLIGHT_WIPE_ANIMATION = {
    enter: {
        durationMs: 140,
        easing: "ease-out",
        keyframes: [
            { clipPath: "inset(0px 100% 0px 0px)", offset: 0 },
            { clipPath: "inset(0px 0px 0px 0px)", offset: 1 },
        ],
    },
    exit: {
        durationMs: 100,
        easing: "ease-in",
        keyframes: [
            { clipPath: "inset(0px 0px 0px 0px)", offset: 0 },
            { clipPath: "inset(0px 0px 0px 100%)", offset: 1 },
        ],
    },
};
const PRESETS = {
    "xin-qingnian": {
        align: "center",
        color: "#FFFFFF",
        fontFamily: "Xinqingnian Ti",
        fontSize: 0.05,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: null,
        highlightColor: "#FFFFFF",
        highlightUnit: "off",
        label: "Xin Qingnian",
        letterSpacing: 0,
        lineHeight: 1.08,
        normalBackground: null,
        strokeColor: "rgba(0, 0, 0, 0.8)",
        strokeWidth: 1.5,
        textShadow: "0 2px 5px rgba(0, 0, 0, 0.72)",
        textTransform: "none",
    },
    "serif-band": {
        align: "center",
        color: "#FFFFFF",
        fontFamily: "Noto Serif SC",
        fontSize: 0.038,
        fontVariant: "normal",
        fontWeight: "500",
        highlightBackground: null,
        highlightColor: "#FFFFFF",
        highlightUnit: "off",
        label: "Serif Band",
        letterSpacing: 0.08,
        lineHeight: 1.12,
        normalBackground: {
            borderRadius: 0,
            color: "rgba(8, 8, 8, 0.5)",
            paddingX: 9,
            paddingY: 3,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "0 1px 2px rgba(0, 0, 0, 0.75)",
        textTransform: "none",
    },
    "golden-band": {
        align: "center",
        color: "#E7C982",
        fontFamily: "Noto Sans SC",
        fontSize: 0.05,
        fontVariant: "normal",
        fontWeight: "300",
        highlightBackground: null,
        highlightColor: "#E7C982",
        highlightUnit: "off",
        label: "Golden Band",
        letterSpacing: 0.04,
        lineHeight: 1.12,
        normalBackground: {
            borderRadius: 0,
            color: "rgba(8, 8, 8, 0.68)",
            paddingX: 10,
            paddingY: 4,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "0 1px 2px rgba(0, 0, 0, 0.52)",
        textTransform: "none",
    },
    "fresh-handwriting": {
        align: "center",
        color: "#FFF9EE",
        fontFamily: "Qingsong Shouxie Ti Yi",
        fontSize: 0.052,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: null,
        highlightColor: "#FFF9EE",
        highlightUnit: "off",
        label: "Sage Script",
        letterSpacing: 0.08,
        lineHeight: 1.08,
        normalBackground: {
            borderRadius: 12,
            color: "rgba(102, 137, 119, 0.76)",
            paddingX: 14,
            paddingY: 5,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "0 1px 4px rgba(31, 55, 45, 0.42)",
        textTransform: "none",
    },
    "orange-echo": {
        align: "center",
        color: "#FFB313",
        fontFamily: "Noto Serif SC",
        fontSize: 0.055,
        fontVariant: "normal",
        fontWeight: "900",
        highlightBackground: null,
        highlightColor: "#FFB313",
        highlightUnit: "off",
        label: "Orange Shadow",
        letterSpacing: 0.02,
        lineHeight: 1.06,
        normalBackground: null,
        strokeColor: "#D94823",
        strokeWidth: 1.5,
        textShadow: "0 2px 2px rgba(151, 31, 20, 0.9), 0 3px 8px rgba(226, 50, 29, 0.66)",
        textTransform: "none",
    },
    "clean-heavy": {
        align: "center",
        color: "#F7F7F7",
        fontFamily: "HarmonyOS Sans",
        fontSize: 0.052,
        fontVariant: "normal",
        fontWeight: "900",
        highlightBackground: null,
        highlightColor: "#F7F7F7",
        highlightUnit: "off",
        label: "Heavy Sans",
        letterSpacing: -0.01,
        lineHeight: 1.08,
        normalBackground: null,
        strokeColor: "rgba(44, 44, 44, 0.55)",
        strokeWidth: 0.8,
        textShadow: "0 2px 2px rgba(0, 0, 0, 0.42)",
        textTransform: "none",
    },
    "yellow-impact": {
        align: "center",
        color: "#FFE20A",
        fontFamily: "Xinqingnian Ti",
        fontSize: 0.075,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: null,
        highlightColor: "#FFE20A",
        highlightUnit: "off",
        label: "Yellow Outline",
        letterSpacing: -0.02,
        lineHeight: 1.02,
        normalBackground: null,
        strokeColor: "#050505",
        strokeWidth: 8.5,
        textShadow: "0 3px 4px rgba(0, 0, 0, 0.78)",
        textTransform: "none",
    },
    "white-impact": {
        align: "center",
        color: "#FFFFFF",
        fontFamily: "Xinqingnian Ti",
        fontSize: 0.06,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: null,
        highlightColor: "#FFFFFF",
        highlightUnit: "off",
        label: "White Outline",
        letterSpacing: -0.015,
        lineHeight: 1.04,
        normalBackground: null,
        strokeColor: "#070707",
        strokeWidth: 4.5,
        textShadow: "0 2px 3px rgba(0, 0, 0, 0.72)",
        textTransform: "none",
    },
    atelier: {
        align: "center",
        color: "#24120A",
        fontFamily: "Fraunces",
        fontFallbacks: ["Qingsong Shouxie Ti San P"],
        fontSize: 0.038,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 5,
            color: "#B64A3B",
            paddingX: 6,
            paddingY: 1,
        },
        highlightColor: "#FFF1DA",
        label: "Atelier Cut",
        letterSpacing: 0.05,
        lineHeight: 1.08,
        normalBackground: {
            borderRadius: 6,
            color: "rgba(249, 226, 188, 0.86)",
            paddingX: 13,
            paddingY: 5,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    bili: {
        align: "center",
        color: "#F8FAFC",
        fontFamily: "Noto Sans SC",
        fontSize: 0.04,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 6,
            color: "#6EE7F9",
            paddingX: 5,
            paddingY: 1,
        },
        highlightColor: "#07121F",
        label: "Bili Clean",
        letterSpacing: 0,
        lineHeight: 1.08,
        normalBackground: {
            borderRadius: 6,
            color: "rgba(7, 14, 28, 0.58)",
            paddingX: 10,
            paddingY: 4,
        },
        strokeColor: "rgba(0, 0, 0, 0.78)",
        strokeWidth: 1,
        textShadow: "none",
        textTransform: "none",
    },
    // Why: Bangers carries the comic-action / TikTok-meme spirit we want here;
    // Luckiest Guy collided visually with other rounded-display presets in the
    // grid. For CJK coverage, Ma Shan Zheng is the closest Chinese spirit-match
    // to Bangers — forward-slanted brush with the same chunky, energetic
    // comic-action feel. wordGlow paints a per-word halo whose color tracks
    // each word's fill (yellow word → yellow halo, white word → white halo on
    // the same page); highlightColors cycles per page.
    "bubble-pop": {
        align: "center",
        color: "#FFFFFF",
        decorationSlot: {
            defaultPosition: "above",
            defaultSizeRatio: 0.07,
            enabled: true,
            tintWithHighlightColor: true,
        },
        fontFamily: "Bangers",
        fontFallbacks: ["Ma Shan Zheng"],
        fontSize: 0.1,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: null,
        highlightColor: "#FFEC1A",
        highlightColors: ["#FFEC1A", "#E72020"],
        highlightUnit: "word",
        label: "Bubble Pop",
        letterSpacing: 0,
        lineHeight: 1,
        normalBackground: null,
        strokeColor: "#0A0A0A",
        // Stroke width is 5 (≈5% of 108px cap). 7 was thicker but cost a separate
        // outline pass per glyph at high blur cost — the comic-book outline still
        // reads at 5 when paired with the per-word glow.
        strokeWidth: 5,
        textShadow: "none",
        textTransform: "uppercase",
        // Glow renders via text-shadow which paints behind the stroke + fill.
        // Blur radii were halved (0.02/0.035 → 0.012/0.020) — text-shadow cost is
        // proportional to blur² and the 38px outer was tanking realtime preview
        // to ~10 fps on bubble-pop. The halo still reads at 22px outer; reference
        // visual is within JND on still frames.
        wordGlow: {
            blurInner: 0.012,
            blurOuter: 0.02,
            enabled: true,
            outerAlpha: 0.22,
        },
        wordsPerPage: 2,
    },
    luxe: {
        align: "center",
        color: "#F8E8C6",
        fontFamily: "Playfair Display",
        fontFallbacks: ["Qingsong Shouxie Ti Yi"],
        fontSize: 0.039,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: null,
        highlightColor: "#F8E8C6",
        highlightUnit: "off",
        label: "Gold Serif",
        letterSpacing: 0.1,
        lineHeight: 1.08,
        normalBackground: {
            borderRadius: 8,
            color: "rgba(16, 10, 6, 0.58)",
            paddingX: 12,
            paddingY: 5,
        },
        strokeColor: "rgba(0, 0, 0, 0.66)",
        strokeWidth: 0.5,
        textShadow: "none",
        textTransform: "none",
    },
    // Why: TikTok meme caption stack. Heavy uppercase display sans on a
    // symmetric black halo, no pill, with the active-word color cycling page-by-page
    // through yellow/green/red. highlightUnit stays "word": the line-level appearance in
    // some frames is emergent from fast adjacent word timing, not a mode.
    // Font: CapCut's "The Bold Font" is commercial and Obelix Pro is not on Google Fonts;
    // Bowlby One (free Google Font) is the closest match — wide black grotesque with blunt
    // terminals, single-weight 400 (already at the chunky black target). Chinese falls
    // through to Ma Shan Zheng for an equally loud brush-display feel.
    "boyz-n-the-hood": {
        align: "center",
        color: "#FFFFFF",
        decorationSlot: {
            defaultPosition: "above",
            defaultSizeRatio: 0.08,
            enabled: true,
            tintWithHighlightColor: false,
        },
        fontFamily: "Bowlby One",
        fontFallbacks: ["Ma Shan Zheng"],
        fontSize: 0.095,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: null,
        highlightColor: "#FFF200",
        highlightColors: ["#FFF200", "#22FF22", "#E01818"],
        highlightUnit: "word",
        label: "Boyz n the Hood",
        letterSpacing: -0.005,
        lineHeight: 1.02,
        normalBackground: null,
        strokeColor: "#000000",
        // 7px stroke + 10px shadow on 102px caps was tanking realtime preview
        // to ~10 fps with 6-12 word spans on screen. Stroke 5 + shadow 6 keeps
        // the inked-outline look at a fraction of the paint cost.
        strokeWidth: 5,
        textShadow: "0 0 6px rgba(0, 0, 0, 0.7)",
        textTransform: "uppercase",
    },
    // Why: Vice/i-D/SSENSE editorial documentary
    // intertitles (Nicole McLaughlin "10 Questions With" reference). Brutally
    // clean ALL CAPS, subtitle-scale, single-line. No pill, no animation, no
    // karaoke. CJK falls through to Noto Sans SC.
    //
    // Font: Archivo Black. Source character signatures all match — Q straight
    // tail outside bowl, W full-height middle peaks, M mid-meeting diagonals,
    // A sharp pointed apex. Rules out Helvetica / Public Sans (dipped W peaks,
    // curved Q tail). Single design weight 400; the heaviness is built into
    // the typeface, like Bangers and Bowlby One.
    //
    // Cinematic texture lives in the textShadow stack — four layered roles:
    //   1. Red R-shift +1px @ 0.20  → chromatic-aberration ghost (visible)
    //   2. Cyan B-shift -1px @ 0.20 → completes the analog RGB split
    //   3. Tight dark drop 0 1 2px  → printed-onto-emulsion drop
    //   4. Soft 14px halo @ 0.34    → atmosphere against busy footage
    // Pure white reads digital; #FCFCFA reads broadcast-burned. Tight
    // letter-spacing (-0.005) compresses the type the way analog kerning did.
    //
    // Named after Dogme '95 (von Trier / Vinterberg) — anti-Hollywood
    // manifesto for handheld, no-lighting, raw authenticity. Spirit-match
    // for the anti-Submagic editorial register.
    dogme: {
        align: "center",
        color: "#FCFCFA",
        fontFamily: "Archivo Black",
        fontFallbacks: ["Noto Sans SC"],
        fontSize: 0.042,
        fontVariant: "normal",
        fontWeight: "900",
        highlightBackground: null,
        highlightColor: "#FCFCFA",
        highlightUnit: "word",
        label: "Dogme",
        letterSpacing: -0.005,
        lineHeight: 1.1,
        normalBackground: null,
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "1px 0 0 rgba(255, 56, 64, 0.2), -1px 0 0 rgba(56, 180, 255, 0.2), 0 1px 2px rgba(0, 0, 0, 0.65), 0 0 14px rgba(0, 0, 0, 0.34)",
        textTransform: "uppercase",
    },
    netflix: {
        align: "center",
        color: "#ffffff",
        fontFamily: "Roboto",
        fontFallbacks: ["Noto Sans SC"],
        fontSize: 0.039,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: null,
        highlightColor: "#ffffff",
        highlightUnit: "word",
        label: "Netflix",
        letterSpacing: 0,
        lineHeight: 1.2,
        normalBackground: null,
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "2px 2px 3px rgba(0, 0, 0, 0.75)",
        textTransform: "none",
    },
    noir: {
        align: "center",
        color: "#F5EFE3",
        fontFamily: "Cormorant Garamond",
        fontFallbacks: ["Qingsong Shouxie Ti San P"],
        fontSize: 0.041,
        fontVariant: "normal",
        fontWeight: "700",
        highlightBackground: {
            borderRadius: 7,
            color: "#8E263B",
            paddingX: 6,
            paddingY: 1,
        },
        highlightColor: "#FFF8EA",
        label: "Noir Glass",
        letterSpacing: 0.15,
        lineHeight: 1.05,
        normalBackground: {
            borderRadius: 7,
            color: "rgba(8, 9, 12, 0.62)",
            paddingX: 13,
            paddingY: 5,
        },
        strokeColor: "rgba(0, 0, 0, 0.55)",
        strokeWidth: 0.5,
        textShadow: "0 3px 12px rgba(0, 0, 0, 0.72)",
        textTransform: "none",
    },
    plain: {
        align: "center",
        color: "#ffffff",
        fontFamily: "Inter",
        fontFallbacks: ["Noto Sans SC"],
        fontSize: 0.052,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: null,
        highlightColor: "#ffffff",
        highlightUnit: "off",
        label: "Plain",
        letterSpacing: 0,
        lineHeight: 1.3,
        normalBackground: null,
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    // Why: neutral off-white single rounded pill with per-word color karaoke. Pill color
    // is near-neutral with a faint cool cast (B ≥ R ≥ G): ~#E3E1E4 (R227 G225 B228).
    persona: {
        align: "center",
        color: "#9C928A",
        fontFamily: "Mulish",
        fontFallbacks: ["HarmonyOS Sans"],
        fontSize: 0.06,
        fontVariant: "normal",
        fontWeight: "900",
        highlightBackground: null,
        highlightColor: "#1F1B17",
        label: "Persona",
        letterSpacing: -0.005,
        lineHeight: 1.15,
        normalBackground: {
            borderRadius: 18,
            color: "#E3E1E4",
            paddingX: 18,
            paddingY: 11,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    product: {
        align: "center",
        color: "#F7FFF9",
        fontFamily: "Sora",
        fontFallbacks: ["OPPO Sans"],
        fontSize: 0.038,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 6,
            color: "#A3FF12",
            paddingX: 5,
            paddingY: 1,
        },
        highlightColor: "#071007",
        label: "Product Beam",
        letterSpacing: 0,
        lineHeight: 1.08,
        normalBackground: {
            borderRadius: 7,
            color: "rgba(4, 12, 10, 0.62)",
            paddingX: 11,
            paddingY: 4,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    // Why: editorial Scotch-Modern serif (Newsreader 500) with a warm
    // amber active-word pill that vertically fills the white page bar. Chinese falls
    // through to ZCOOL QingKe HuangYou instead of an arbitrary system font.
    // Clause pagination runs 2-4 words; wordsPerPage: 3 sits at the median, while
    // horizontal resizing can push the target lower/higher.
    "the-french-dispatch": {
        align: "center",
        color: "#0F0F0F",
        fontFamily: "Newsreader",
        fontFallbacks: ["ZCOOL QingKe HuangYou"],
        fontSize: 0.05,
        fontVariant: "normal",
        fontWeight: "500",
        highlightBackground: {
            borderRadius: 0,
            color: "#F6C239",
            paddingX: 3,
            paddingY: 0,
        },
        highlightColor: "#0F0F0F",
        label: "The French Dispatch",
        letterSpacing: 0,
        lineHeight: 1.05,
        normalBackground: {
            borderRadius: 0,
            color: "#FFFFFF",
            paddingX: 14,
            paddingY: 5,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
        wordsPerPage: 3,
    },
    signal: {
        align: "center",
        color: "#EAFBFF",
        fontFamily: "Unbounded",
        fontFallbacks: ["Xinqingnian Ti"],
        fontSize: 0.034,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 5,
            color: "#4DFFDF",
            paddingX: 5,
            paddingY: 1,
        },
        highlightColor: "#061016",
        label: "Signal Flux",
        letterSpacing: 0,
        lineHeight: 1.04,
        normalBackground: {
            borderRadius: 8,
            color: "rgba(3, 10, 22, 0.64)",
            paddingX: 10,
            paddingY: 4,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "0 0 6px rgba(77, 255, 223, 0.18), 0 3px 10px rgba(0, 0, 0, 0.7)",
        textTransform: "uppercase",
    },
    // Why: black-on-white sharp pills; per-line via clone-break with
    // generous line-height so adjacent pills sit ~10px apart instead of overlapping.
    // Lexend 800 — single-storey g, double-storey a, rounded w matches source (Mulish was wrong).
    // The paper cards are static; timed word and line highlighting stay disabled.
    "off-the-wall": {
        align: "center",
        color: "#000000",
        displayMode: "stacked",
        // Why: Bangers is the comic-action / skate-sports caption font — chunky
        // strokes, slight implied motion, viral on TikTok edits. Single weight 400
        // (the bold is built into the family). Pairs with the paper-card stack to
        // read as trendy sticker captions, not generic display sans.
        fontFamily: "Bangers",
        fontFallbacks: ["Smiley Sans"],
        fontSize: 0.063,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: {
            borderRadius: 0,
            color: "#FFFFFF",
            paddingX: 12,
            paddingY: 9,
            shadow: "0 2px 3px rgba(0, 0, 0, 0.32), 0 6px 12px rgba(0, 0, 0, 0.22)",
        },
        highlightColor: "#000000",
        highlightUnit: "off",
        label: "Paper Stack",
        letterSpacing: 0,
        lineHeight: 1.1,
        normalBackground: {
            borderRadius: 0,
            color: "#FFFFFF",
            paddingX: 12,
            paddingY: 9,
            shadow: "0 2px 3px rgba(0, 0, 0, 0.32), 0 6px 12px rgba(0, 0, 0, 0.22)",
        },
        stackedGap: -0.003,
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    studio: {
        align: "center",
        color: "#F8F7F2",
        fontFamily: "Inter Tight",
        fontFallbacks: ["HarmonyOS Sans"],
        fontSize: 0.038,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 5,
            color: "rgba(255, 255, 255, 0.94)",
            paddingX: 0,
            paddingY: 0,
        },
        highlightColor: "#111111",
        label: "Studio Clean",
        letterSpacing: 0,
        lineHeight: 1.12,
        normalBackground: {
            borderRadius: 8,
            color: "rgba(0, 0, 0, 0.42)",
            paddingX: 10,
            paddingY: 4,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    // From the operating team's caption-style doc: English card style 1.
    // The visual skin owns font/color/background/highlight; font size is the
    // common caption baseline rather than a preset-specific decision.
    "white-card": {
        align: "center",
        color: "#ABABAB",
        fontFamily: "Inter Tight",
        fontFallbacks: ["HarmonyOS Sans"],
        fontSize: 0.042,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: null,
        highlightColor: "#040404",
        highlightUnit: "word",
        label: "White Card",
        letterSpacing: 0,
        lineHeight: 1.12,
        normalBackground: {
            borderRadius: 10,
            color: "#FFFFFF",
            paddingX: 10,
            paddingY: 4,
        },
        strokeColor: "#040404",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    // From the operating team's caption-style doc: English outline style 2.
    // The reference uses a heavy black outline plus shadow and phrase density;
    // size stays on the caption item, not on the template switch.
    "bold-outline": {
        align: "center",
        color: "#FFFFFF",
        fontFamily: "Inter Tight",
        fontFallbacks: ["HarmonyOS Sans"],
        fontSize: 0.042,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: null,
        highlightColor: "#FFFFFF",
        highlightUnit: "off",
        label: "Bold Outline",
        letterSpacing: 0,
        lineHeight: 1.3,
        normalBackground: null,
        strokeColor: "#040404",
        strokeWidth: 11.5,
        textShadow: "0 3.4px 11.4px rgba(0, 0, 0, 0.75)",
        textTransform: "none",
        wordsPerPage: 3,
    },
    // From the operating team's caption-style doc: Chinese 得意黑 style 1.
    // Portrait/landscape examples differ in suggested pixel size, but the
    // template deliberately keeps size common and only carries skin + density.
    "deyi-card": {
        align: "center",
        color: "#FFFFFF",
        fontFamily: "Smiley Sans",
        fontSize: 0.042,
        fontVariant: "normal",
        fontWeight: "400",
        highlightBackground: null,
        highlightColor: "#FFFFFF",
        highlightUnit: "off",
        label: "Deyi Card",
        letterSpacing: 0,
        lineHeight: 1.2,
        normalBackground: {
            borderRadius: 16,
            color: "rgba(4, 4, 4, 0.67)",
            paddingX: 12,
            paddingY: 5,
        },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    story: {
        align: "center",
        color: "#FFFFFF",
        fontFamily: "DM Sans",
        fontFallbacks: ["Douyin Meihao Ti"],
        fontSize: 0.037,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 4,
            color: "rgba(255, 255, 255, 0)",
            paddingX: 0,
            paddingY: 0,
        },
        highlightColor: "#FFD84A",
        label: "Story Yellow",
        letterSpacing: 0,
        lineHeight: 1.12,
        normalBackground: null,
        strokeColor: "#1E1600",
        strokeWidth: 1,
        textShadow: "0 2px 6px rgba(0, 0, 0, 0.82)",
        textTransform: "none",
    },
    // Why: Submagic-style rolling-receipt caption. Each page renders as
    // two stacked pills: a black "history" pill above an acid-green "active" pill.
    // The whole bottom line lights up at once via highlightUnit:"line"; entrance is
    // static.
    //
    // Source proportions to match: rounder corners, heavy padding, a very faint
    // physical shadow, black pill level, green pill tilted about -1°, and slight
    // vertical overlap so the pills read as a compact rolling receipt.
    submagic: {
        align: "center",
        color: "#FFFFFF",
        displayMode: "stacked",
        fontFamily: "Mulish",
        fontFallbacks: ["HarmonyOS Sans"],
        fontSize: 0.07,
        fontVariant: "normal",
        fontWeight: "800",
        highlightBackground: {
            borderRadius: 16,
            color: "#00E83C",
            paddingX: 30,
            paddingY: 18,
            shadow: "0 1px 2px rgba(0, 0, 0, 0.12)",
        },
        highlightColor: "#0A0A0A",
        highlightUnit: "line",
        label: "Submagic",
        letterSpacing: -0.01,
        lineHeight: 1.15,
        normalBackground: {
            borderRadius: 16,
            color: "#0A0A0A",
            paddingX: 30,
            paddingY: 18,
            shadow: "0 1px 2px rgba(0, 0, 0, 0.12)",
        },
        stackedGap: -0.008,
        stackedActiveOnTop: true,
        stackedLineTiltDeg: { active: -0.95, normal: 0 },
        strokeColor: "#000000",
        strokeWidth: 0,
        textShadow: "none",
        textTransform: "none",
    },
    tiktok: {
        align: "center",
        color: "#FFFDF7",
        fontFamily: "Noto Sans SC",
        fontSize: 0.043,
        fontVariant: "normal",
        fontWeight: "900",
        highlightBackground: {
            borderRadius: 8,
            color: "#FF2E63",
            paddingX: 5,
            paddingY: 1,
        },
        highlightColor: "#ffffff",
        label: "TikTok Pop",
        letterSpacing: 0.2,
        lineHeight: 1.05,
        normalBackground: null,
        strokeColor: "#2B2118",
        strokeWidth: 2.5,
        textShadow: "0 3px 7px rgba(0, 0, 0, 0.75)",
        textTransform: "none",
    },
};
export const WORD_HIGHLIGHT_PRESET_ANIMATIONS = {
    atelier: WORD_HIGHLIGHT_FADE_ANIMATION,
    bili: WORD_HIGHLIGHT_SLIDE_ANIMATION,
    "boyz-n-the-hood": WORD_HIGHLIGHT_POP_ANIMATION,
    "bubble-pop": WORD_HIGHLIGHT_POP_ANIMATION,
    dogme: WORD_HIGHLIGHT_FADE_ANIMATION,
    netflix: WORD_HIGHLIGHT_FADE_ANIMATION,
    noir: WORD_HIGHLIGHT_FADE_ANIMATION,
    persona: WORD_HIGHLIGHT_SLIDE_ANIMATION,
    product: WORD_HIGHLIGHT_SLIDE_ANIMATION,
    signal: WORD_HIGHLIGHT_POP_ANIMATION,
    story: WORD_HIGHLIGHT_SLIDE_ANIMATION,
    studio: WORD_HIGHLIGHT_FADE_ANIMATION,
    "the-french-dispatch": WORD_HIGHLIGHT_WIPE_ANIMATION,
    tiktok: WORD_HIGHLIGHT_POP_ANIMATION,
    "white-card": WORD_HIGHLIGHT_SLIDE_ANIMATION,
};
for (const [preset, animation] of Object.entries(WORD_HIGHLIGHT_PRESET_ANIMATIONS)) {
    PRESETS[preset].wordHighlightAnimation =
        animation;
}
export const ALL_PRESET_NAMES = [
    "none",
    "plain",
    "persona",
    "off-the-wall",
    "the-french-dispatch",
    "dogme",
    "boyz-n-the-hood",
    "bubble-pop",
    "submagic",
    "story",
    "bili",
    "luxe",
    "noir",
    "atelier",
    "product",
    "signal",
    "studio",
    "white-card",
    "bold-outline",
    "deyi-card",
    "xin-qingnian",
    "serif-band",
    "golden-band",
    "fresh-handwriting",
    "orange-echo",
    "clean-heavy",
    "yellow-impact",
    "white-impact",
    "tiktok",
    "netflix",
    "custom",
];
export const CHINESE_CAPTION_PRESET_NAMES = [
    "plain",
    "clean-heavy",
    "deyi-card",
    "serif-band",
    "luxe",
    "fresh-handwriting",
    "off-the-wall",
    "white-impact",
    "orange-echo",
    "yellow-impact",
];
export const CHINESE_CAPTION_PRESET_LABELS = {
    plain: "基础",
    "clean-heavy": "粗黑体",
    "deyi-card": "得意黑",
    "serif-band": "衬线底条",
    luxe: "金色衬线",
    "fresh-handwriting": "青绿手写",
    "off-the-wall": "叠层白卡",
    "white-impact": "白字描边",
    "orange-echo": "橙色投影",
    "yellow-impact": "黄字黑描边",
};
const TRADITIONAL_CAPTION_PRESET_LABELS = {
    plain: "基礎",
    "clean-heavy": "粗黑體",
    "deyi-card": "得意黑",
    "serif-band": "襯線底條",
    luxe: "金色襯線",
    "fresh-handwriting": "青綠手寫",
    "off-the-wall": "疊層白卡",
    "white-impact": "白字描邊",
    "orange-echo": "橙色投影",
    "yellow-impact": "黃字黑描邊",
};
export const BUILT_IN_CAPTION_PRESET_NAMES = ALL_PRESET_NAMES.filter((preset) => preset !== "none" && preset !== "custom");
const RETIRED_CAPTION_PRESET_NAMES = new Set([
    "bold-outline",
    "golden-band",
    "xin-qingnian",
]);
// Keep retired presets valid for old projects and explicit legacy requests,
// but do not advertise them in the general/English-facing catalog.
export const GENERAL_CAPTION_PRESET_NAMES = BUILT_IN_CAPTION_PRESET_NAMES.filter((preset) => !RETIRED_CAPTION_PRESET_NAMES.has(preset));
const CHINESE_CAPTION_LANGUAGE_BASES = new Set(["cmn", "yue", "zh", "zho"]);
const CJK_CAPTION_LANGUAGE_BASES = new Set([
    ...CHINESE_CAPTION_LANGUAGE_BASES,
    "ja",
    "jpn",
    "ko",
    "kor",
]);
const UNDETERMINED_CAPTION_LANGUAGE_CODES = new Set(["", "und", "unknown"]);
const CAPTION_HAN_TEXT_RE = /\p{Script=Han}/u;
const CAPTION_JAPANESE_TEXT_RE = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const CAPTION_HANGUL_TEXT_RE = /\p{Script=Hangul}/u;
function normalizeCaptionLanguageCode(languageCode) {
    return (languageCode ?? "").trim().toLowerCase().replaceAll("_", "-");
}
export function isChineseCaptionLanguageCode(languageCode) {
    const normalized = normalizeCaptionLanguageCode(languageCode);
    if (!normalized)
        return false;
    const [base] = normalized.split("-");
    return base !== undefined && CHINESE_CAPTION_LANGUAGE_BASES.has(base);
}
export function isCjkCaptionLanguageCode(languageCode) {
    const normalized = normalizeCaptionLanguageCode(languageCode);
    if (!normalized)
        return false;
    const [base] = normalized.split("-");
    return base !== undefined && CJK_CAPTION_LANGUAGE_BASES.has(base);
}
export function captionPresetCatalogNeedsTextFallback(languageCodes) {
    return languageCodes.every((languageCode) => UNDETERMINED_CAPTION_LANGUAGE_CODES.has(normalizeCaptionLanguageCode(languageCode)));
}
export function resolveCaptionPresetCatalog({ authoredTexts = [], languageCodes = [], }) {
    const determinedLanguageCodes = languageCodes.filter((languageCode) => !UNDETERMINED_CAPTION_LANGUAGE_CODES.has(normalizeCaptionLanguageCode(languageCode)));
    if (determinedLanguageCodes.length > 0) {
        return determinedLanguageCodes.every(isCjkCaptionLanguageCode)
            ? "chinese"
            : "all";
    }
    const authoredText = authoredTexts.join(" ");
    if (!authoredText.trim())
        return "all";
    return CAPTION_HAN_TEXT_RE.test(authoredText) ||
        CAPTION_JAPANESE_TEXT_RE.test(authoredText) ||
        CAPTION_HANGUL_TEXT_RE.test(authoredText)
        ? "chinese"
        : "all";
}
export function getCaptionPresetNamesForCatalog(catalog) {
    return catalog === "chinese"
        ? CHINESE_CAPTION_PRESET_NAMES
        : GENERAL_CAPTION_PRESET_NAMES;
}
/** Picker discovery uses the native menu catalogs; persisted legacy IDs remain readable. */
export function getCaptionPresetConfigForCatalog(preset, catalog = "all") {
    const names = getCaptionPresetNamesForCatalog(catalog);
    return names.some((name) => name === preset)
        ? getPresetConfigOrNull(preset)
        : null;
}
const PRESET_NAME_SET = new Set(ALL_PRESET_NAMES);
export function getPresetConfig(preset) {
    return PRESETS[preset];
}
/**
 * `preset` is persisted as free-form text and may be corrupted by agent writes.
 * Callers that read runtime/editor state should use this helper
 * so invalid preset values degrade safely instead of crashing on `.fontFamily`.
 */
export function getPresetConfigOrNull(preset) {
    if (preset === "none" || preset === "custom" || typeof preset !== "string") {
        return null;
    }
    if (!PRESET_NAME_SET.has(preset)) {
        return null;
    }
    return PRESETS[preset];
}
export function getCaptionPresetChineseLabel(preset, locale = "zh") {
    if (typeof preset !== "string" ||
        !Object.hasOwn(CHINESE_CAPTION_PRESET_LABELS, preset)) {
        return null;
    }
    const labels = locale === "zh-hant"
        ? TRADITIONAL_CAPTION_PRESET_LABELS
        : CHINESE_CAPTION_PRESET_LABELS;
    return labels[preset];
}
export function isCaptionPresetName(value) {
    return typeof value === "string" && PRESET_NAME_SET.has(value);
}
