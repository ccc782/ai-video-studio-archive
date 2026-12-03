export const CHAR_WIDTH_FACTOR = {
    CJK: 1.0,
    LATIN: 0.55,
    LATIN_UPPERCASE: 0.68,
    NUMBER: 0.55,
    OTHER: 0.5,
    PUNCTUATION: 0.5,
    SPACE: 0.25,
};
const WORD_SPACING_LETTER_PATTERN = /[\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thai}]/u;
export function detectWordLanguage(text) {
    if (!text || text.length === 0)
        return "punctuation";
    let cjkCount = 0;
    let latinCount = 0;
    let numberCount = 0;
    let punctuationCount = 0;
    const chars = Array.from(text);
    for (const char of chars) {
        // WordLanguage controls spacing independently of character-width classification.
        if (char.charCodeAt(0) > 0x7f &&
            /\p{Letter}/u.test(char) &&
            WORD_SPACING_LETTER_PATTERN.test(char)) {
            latinCount++;
            continue;
        }
        const type = getCharType(char);
        switch (type) {
            case 0 /* CharType.CJK */:
                cjkCount++;
                break;
            case 1 /* CharType.LATIN */:
            case 2 /* CharType.LATIN_UPPERCASE */:
                latinCount++;
                break;
            case 3 /* CharType.NUMBER */:
                numberCount++;
                break;
            case 4 /* CharType.PUNCTUATION */:
                punctuationCount++;
                break;
        }
    }
    const total = cjkCount + latinCount + numberCount + punctuationCount;
    if (total === 0)
        return "punctuation";
    if (punctuationCount === total)
        return "punctuation";
    if (numberCount > 0 && numberCount + punctuationCount === total)
        return "number";
    const effectiveTotal = cjkCount + latinCount;
    if (effectiveTotal > 0) {
        if (cjkCount > effectiveTotal * 0.5)
            return "cjk";
        if (latinCount > effectiveTotal * 0.5)
            return "latin";
    }
    if (cjkCount > 0 && latinCount === 0)
        return "cjk";
    if (latinCount > 0 && cjkCount === 0)
        return "latin";
    return "mixed";
}
export function detectWordLanguages(words) {
    return words.map((w) => detectWordLanguage(w.text));
}
export function hasCJK(text) {
    let ascii = true;
    for (let index = 0; index < text.length; index++) {
        if (text.charCodeAt(index) > 0x7f) {
            ascii = false;
            break;
        }
    }
    if (ascii)
        return false;
    const chars = Array.from(text);
    for (const char of chars) {
        if (getCharType(char) === 0 /* CharType.CJK */)
            return true;
    }
    return false;
}
function hasLatinOrNumber(text) {
    return Array.from(text).some((char) => {
        const type = getCharType(char);
        return (type === 1 /* CharType.LATIN */ ||
            type === 2 /* CharType.LATIN_UPPERCASE */ ||
            type === 3 /* CharType.NUMBER */);
    });
}
export function isLikelyCjkWordInternalBoundary(previousText, nextText) {
    const previous = previousText.trimEnd();
    const next = nextText.trimStart();
    if (!previous || !next || !hasCJK(previous) || !hasCJK(next))
        return false;
    return isLikelyCjkWordInternalBoundaryInText(previous + next, previous.length);
}
export function isLikelyCjkWordInternalBoundaryInText(text, boundaryIndex) {
    return findCjkWordInternalBoundaries(text, [boundaryIndex]).has(boundaryIndex);
}
// Boundaries are ascending UTF-16 offsets. Segment the text once and advance
// through both sequences, rather than re-segmenting it at every word boundary.
export function findCjkWordInternalBoundaries(text, boundaries) {
    const protectedBoundaries = new Set();
    if (typeof Intl.Segmenter !== "function")
        return protectedBoundaries;
    const candidates = [];
    for (const index of boundaries) {
        let before = index - 1;
        let after = index;
        while (before >= 0 && /\s/u.test(text[before]))
            before--;
        while (after < text.length && /\s/u.test(text[after]))
            after++;
        const previousCodeUnit = text.charCodeAt(before);
        const previousChar = previousCodeUnit >= 0xdc00 && previousCodeUnit <= 0xdfff
            ? text.slice(before - 1, before + 1)
            : (text[before] ?? "");
        const nextCodePoint = text.codePointAt(after);
        const nextChar = nextCodePoint === undefined ? "" : String.fromCodePoint(nextCodePoint);
        if (hasCJK(previousChar) && hasCJK(nextChar)) {
            candidates.push({
                index,
                suffix: isLikelyCjkBoundSuffixBoundary(previousChar, nextChar),
            });
        }
    }
    if (!candidates.length)
        return protectedBoundaries;
    let cursor = 0;
    for (const segment of new Intl.Segmenter(undefined, {
        granularity: "word",
    }).segment(text)) {
        const end = segment.index + segment.segment.length;
        while (cursor < candidates.length && candidates[cursor].index <= end) {
            const candidate = candidates[cursor++];
            const inside = candidate.index > segment.index && candidate.index < end;
            if (inside
                ? segment.isWordLike && hasCJK(segment.segment)
                : candidate.suffix) {
                protectedBoundaries.add(candidate.index);
            }
        }
        if (cursor === candidates.length)
            break;
    }
    return protectedBoundaries;
}
const CJK_BOUND_SUFFIX_CHARS = ["们", "化", "性", "者", "度", "流", "栈", "后"];
function isLikelyCjkBoundSuffixBoundary(previousChar, nextChar) {
    return hasCJK(previousChar) && CJK_BOUND_SUFFIX_CHARS.includes(nextChar);
}
// Whether the text is predominantly CJK (≥30% of its letters/numbers are CJK).
// Used to pick the per-line character budget: CJK glyphs are ~full-width and
// carry more meaning per char, so a CJK line wants far fewer characters than a
// Latin one to fill the same width and read comfortably. A low threshold keeps
// mixed CJK + Latin captions (the common bilingual case) on the CJK budget.
export function isCjkDominant(text) {
    let cjk = 0;
    let letters = 0;
    for (const char of text) {
        const type = getCharType(char);
        if (type === 0 /* CharType.CJK */) {
            cjk += 1;
            letters += 1;
        }
        else if (type === 1 /* CharType.LATIN */ ||
            type === 2 /* CharType.LATIN_UPPERCASE */ ||
            type === 3 /* CharType.NUMBER */) {
            letters += 1;
        }
    }
    return letters > 0 && cjk / letters >= 0.3;
}
function getCharType(char) {
    if (!char || char.length === 0)
        return 6 /* CharType.OTHER */;
    const code = char.charCodeAt(0);
    // CJK Unified Ideographs + Extension A
    if (code >= 0x4e00 && code <= 0x9fff)
        return 0 /* CharType.CJK */;
    if (code >= 0x3400 && code <= 0x4dbf)
        return 0 /* CharType.CJK */;
    // Hiragana / Katakana
    if (code >= 0x3040 && code <= 0x309f)
        return 0 /* CharType.CJK */;
    if (code >= 0x30a0 && code <= 0x30ff)
        return 0 /* CharType.CJK */;
    // Hangul
    if (code >= 0xac00 && code <= 0xd7af)
        return 0 /* CharType.CJK */;
    if (code >= 0x1100 && code <= 0x11ff)
        return 0 /* CharType.CJK */;
    if (code >= 0x3130 && code <= 0x318f)
        return 0 /* CharType.CJK */;
    // Katakana Phonetic Extensions
    if (code >= 0x31f0 && code <= 0x31ff)
        return 0 /* CharType.CJK */;
    // Latin basic + extended
    if (code >= 0x41 && code <= 0x5a)
        return 2 /* CharType.LATIN_UPPERCASE */;
    if (code >= 0x61 && code <= 0x7a)
        return 1 /* CharType.LATIN */;
    if (code >= 0x00c0 && code <= 0x00ff) {
        if (code === 0x00d7 || code === 0x00f7)
            return 4 /* CharType.PUNCTUATION */;
        return 1 /* CharType.LATIN */;
    }
    if (code >= 0x0100 && code <= 0x017f)
        return 1 /* CharType.LATIN */;
    if (code >= 0x0180 && code <= 0x024f)
        return 1 /* CharType.LATIN */;
    // Digits
    if (code >= 0x30 && code <= 0x39)
        return 3 /* CharType.NUMBER */;
    if (code >= 0xff10 && code <= 0xff19)
        return 3 /* CharType.NUMBER */;
    if (code === 0x20 || code === 0x00a0 || code === 0x3000) {
        return 5 /* CharType.SPACE */;
    }
    // Keep the overwhelmingly common ASCII path out of the Unicode regular
    // expressions below. Underscore remains OTHER, matching the old character
    // class rather than treating every printable ASCII symbol as punctuation.
    if ((code >= 0x21 && code <= 0x2f) ||
        (code >= 0x3a && code <= 0x40) ||
        (code >= 0x5b && code <= 0x5e) ||
        code === 0x60 ||
        (code >= 0x7b && code <= 0x7e)) {
        return 4 /* CharType.PUNCTUATION */;
    }
    // Punctuation
    if (/[，。！？；：、""''（）【】《》「」『』〈〉〔〕｛｝〖〗…—～·]/.test(char))
        return 4 /* CharType.PUNCTUATION */;
    if (/[。、！？｡､]/.test(char))
        return 4 /* CharType.PUNCTUATION */;
    if (/[.,!?;:'"()[\]{}/\\@#$%^&*\-+=<>|~`]/.test(char))
        return 4 /* CharType.PUNCTUATION */;
    // CJK Extension B-F (surrogate pairs)
    if (char.length === 2) {
        const highSurrogate = char.charCodeAt(0);
        if (highSurrogate >= 0xd800 && highSurrogate <= 0xdbff) {
            const lowSurrogate = char.charCodeAt(1);
            const codePoint = (highSurrogate - 0xd800) * 0x400 + (lowSurrogate - 0xdc00) + 0x10000;
            if ((codePoint >= 0x20000 && codePoint <= 0x2a6df) ||
                (codePoint >= 0x2a700 && codePoint <= 0x2b73f) ||
                (codePoint >= 0x2b740 && codePoint <= 0x2b81f) ||
                (codePoint >= 0x2b820 && codePoint <= 0x2ceaf) ||
                (codePoint >= 0x2ceb0 && codePoint <= 0x2ebef) ||
                (codePoint >= 0x30000 && codePoint <= 0x3134f)) {
                return 0 /* CharType.CJK */;
            }
        }
    }
    return 6 /* CharType.OTHER */;
}
const CHAR_WIDTH_MAP = {
    [0 /* CharType.CJK */]: CHAR_WIDTH_FACTOR.CJK,
    [1 /* CharType.LATIN */]: CHAR_WIDTH_FACTOR.LATIN,
    [2 /* CharType.LATIN_UPPERCASE */]: CHAR_WIDTH_FACTOR.LATIN_UPPERCASE,
    [3 /* CharType.NUMBER */]: CHAR_WIDTH_FACTOR.NUMBER,
    [6 /* CharType.OTHER */]: CHAR_WIDTH_FACTOR.OTHER,
    [4 /* CharType.PUNCTUATION */]: CHAR_WIDTH_FACTOR.PUNCTUATION,
    [5 /* CharType.SPACE */]: CHAR_WIDTH_FACTOR.SPACE,
};
export function buildLineText(words, wordLangs) {
    let text = "";
    for (let i = 0; i < words.length; i++) {
        const separator = i > 0
            ? getTextAwareWordSeparator(words[i - 1], words[i], wordLangs[i - 1], wordLangs[i])
            : "";
        text += separator + words[i].text;
    }
    return text;
}
export function computeMixedCharWidth(text, fontSizePixel) {
    let totalWidth = 0;
    for (const char of text) {
        const type = getCharType(char);
        totalWidth += fontSizePixel * CHAR_WIDTH_MAP[type];
    }
    return totalWidth;
}
/**
 * Smart word separator based on language pair.
 * CJK+CJK: no space, Latin+Latin: space, CJK<->Latin: space, punctuation: no space.
 */
export function getWordSeparator(prevLang, currLang) {
    if (!prevLang)
        return "";
    if (prevLang === "cjk" && currLang === "cjk")
        return "";
    if (prevLang === "latin" && currLang === "latin")
        return " ";
    if ((prevLang === "cjk" && currLang === "latin") ||
        (prevLang === "latin" && currLang === "cjk"))
        return " ";
    if (prevLang === "mixed" || currLang === "mixed") {
        if (prevLang !== "punctuation" && currLang !== "punctuation")
            return " ";
        return "";
    }
    if (prevLang === "number" || currLang === "number") {
        if (prevLang === "latin" ||
            currLang === "latin" ||
            prevLang === "cjk" ||
            currLang === "cjk")
            return " ";
        return "";
    }
    if (prevLang === "punctuation" || currLang === "punctuation")
        return "";
    return " ";
}
export function getTextAwareWordSeparator(previousWord, currentWord, previousLang, currentLang) {
    const hasMixedInlineReplacement = (previousWord.displayReplacementHead &&
        hasCJK(previousWord.text) &&
        hasLatinOrNumber(previousWord.text)) ||
        (currentWord.displayReplacementHead &&
            hasCJK(currentWord.text) &&
            hasLatinOrNumber(currentWord.text));
    if (hasMixedInlineReplacement)
        return "";
    if (/\s$/u.test(previousWord.text) || /^\s/u.test(currentWord.text)) {
        return "";
    }
    return getWordSeparator(previousLang, currentLang);
}
export function joinWordsSmartly(words) {
    if (words.length === 0)
        return "";
    if (words.length === 1)
        return words[0].text;
    const wordLangs = detectWordLanguages(words);
    return buildLineText(words, wordLangs);
}
