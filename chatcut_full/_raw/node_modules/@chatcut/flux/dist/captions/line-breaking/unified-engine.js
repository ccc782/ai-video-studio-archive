import { lowerBoundBy } from "../../lower-bound.js";
/**
 * Unified line-break engine for CJK + Latin mixed-language subtitles.
 *
 * - Per-word language detection (CJK / Latin / mixed)
 * - CJK punctuation breaks + Netflix V2 English grammar rules
 * - Pixel-based width calculation with 6 char-type width factors
 * - Visual balance: prefer bottom-heavy two-line subtitles
 * - Orphan word prevention for CJK particles and Latin articles
 * - Overlong line fallback splitting
 */
import { buildLineText, computeMixedCharWidth, detectWordLanguages, findCjkWordInternalBoundaries, getTextAwareWordSeparator, hasCJK, isLikelyCjkWordInternalBoundaryInText, } from "./language-detector.js";
import { analyzeNetflixV2Boundary } from "./netflix-rules.js";
import { isCaptionPunctuationOnly } from "../caption-punctuation.js";
import { splitCaptionWordsForDisplayTiming } from "../caption-text-segmentation.js";
const priorityForVoicePauseGap = (gap) => {
    if (gap >= 400_000)
        return 90;
    if (gap >= 250_000)
        return 70;
    return 55;
};
// The width every break/line decision measures against.
function getBreakWidthPixel(config) {
    return config.segmentationWidthPixel ?? config.containerWidthPixel;
}
const captionGraphemeSegmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
function countMeasuredCaptionCharacters(text, config) {
    const measuredText = getMeasuredCaptionText(text, config);
    // These BMP characters each form one grapheme. Combining marks, Jamo,
    // variation selectors, surrogate pairs and CRLF still use Unicode segmentation.
    if (/^[\x20-\x7e\u3400-\u4dbf\u4e00-\u9fff\u3041-\u3096\u30a1-\u30fa\uac00-\ud7a3，。！？；：、（）《》「」『』【】…—]*$/u.test(measuredText))
        return measuredText.length;
    if (!captionGraphemeSegmenter)
        return Array.from(measuredText).length;
    let count = 0;
    for (const _ of captionGraphemeSegmenter.segment(measuredText))
        count++;
    return count;
}
export function getCaptionSemanticGap(previousWord, nextWord) {
    return nextWord.ignorePauseBefore ? 0 : nextWord.start - previousWord.end;
}
// CJK punctuation break priorities: sentence-end=100, clause=80, quote-end=70
const CJK_PUNCTUATION = {
    clauseBreak: ["，", "；", "：", "、", "､"],
    quoteEnd: [
        "\u201D",
        "\u2019",
        "\uFF09",
        "\u3011",
        "\u300B",
        "\u300D",
        "\u300F",
        "\u3009",
    ],
    sentenceEnd: ["。", "！", "？", "…", "．", "｡"],
};
const CJK_SPOKEN_PARTICLE_BREAK_CHARS = [
    "啊",
    "吧",
    "呗",
    "哈",
    "啦",
    "嘛",
    "呢",
    "哦",
    "呀",
];
// CJK chars that should not appear alone at line start/end
const CJK_ORPHAN_CHARS = [
    "的",
    "地",
    "得",
    "了",
    "着",
    "过",
    "是",
    "在",
    "有",
    "和",
    "与",
    "或",
    "及",
    "并",
    "但",
    "而",
    "却",
    "因",
    "为",
    "由",
    "若",
    "如",
    "虽",
    "然",
    "则",
    "即",
    "便",
    "把",
    "被",
    "让",
    "给",
    "对",
    "向",
    "从",
    "到",
    "于",
    "按",
    "依",
    "据",
    "以",
    "吗",
    "呢",
    "吧",
    "啊",
    "呀",
    "哦",
    "哇",
    "嘛",
    "呐",
    "这",
    "那",
    "些",
    "个",
    "位",
    "一",
    "二",
    "三",
    "几",
    "多",
    "少",
    // Japanese particles
    "は",
    "が",
    "を",
    "に",
    "で",
    "と",
    "の",
    "へ",
    "も",
    "や",
    // Korean particles
    "은",
    "는",
    "이",
    "가",
    "을",
    "를",
    "에",
    "의",
    "도",
    "만",
];
const CJK_PAGE_START_ORPHAN_CHARS = [
    "的",
    "地",
    "得",
    "了",
    "着",
    "过",
    "个",
    "些",
    "们",
    "吗",
    "呢",
    "吧",
    "啊",
    "呀",
    "哦",
    "哇",
    "嘛",
    "呐",
    "下",
    "は",
    "が",
    "を",
    "に",
    "で",
    "と",
    "の",
    "へ",
    "も",
    "や",
    "은",
    "는",
    "이",
    "가",
    "을",
    "를",
    "에",
    "의",
    "도",
    "만",
];
// Latin words that should not appear alone on a line
const LATIN_ORPHAN_WORDS = [
    "a",
    "an",
    "the",
    "of",
    "in",
    "on",
    "at",
    "by",
    "to",
    "for",
    "with",
    "and",
    "but",
    "or",
    "if",
    "as",
    "is",
    "are",
    "was",
    "were",
    "be",
    "been",
    "have",
    "has",
    "had",
    "do",
    "does",
    "did",
    "will",
    "would",
    "could",
    "should",
    "might",
    "may",
    "must",
    "can",
    "shall",
];
const LATIN_EDGE_FUNCTION_WORDS = new Set([
    ...LATIN_ORPHAN_WORDS,
    "about",
    "above",
    "across",
    "after",
    "although",
    "among",
    "around",
    "because",
    "before",
    "behind",
    "below",
    "beneath",
    "beside",
    "between",
    "beyond",
    "during",
    "each",
    "every",
    "from",
    "he",
    "her",
    "here",
    "his",
    "how",
    "however",
    "i",
    "inside",
    "it",
    "its",
    "my",
    "nor",
    "out",
    "our",
    "outside",
    "over",
    "she",
    "since",
    "that",
    "their",
    "there",
    "though",
    "through",
    "throughout",
    "these",
    "they",
    "this",
    "those",
    "towards",
    "under",
    "upon",
    "we",
    "whereas",
    "which",
    "while",
    "who",
    "whose",
    "why",
    "within",
    "without",
    "you",
    "your",
    "yet",
]);
const LATIN_WEAK_PAGE_START_WORDS = new Set([
    "and",
    "are",
    "as",
    "at",
    "be",
    "been",
    "but",
    "by",
    "can",
    "could",
    "did",
    "do",
    "does",
    "for",
    "from",
    "had",
    "has",
    "have",
    "in",
    "is",
    "may",
    "might",
    "must",
    "of",
    "on",
    "or",
    "out",
    "shall",
    "should",
    "so",
    "than",
    "that",
    "then",
    "to",
    "was",
    "were",
    "while",
    "will",
    "with",
    "would",
]);
const LATIN_PHRASAL_PARTICLE_PAGE_START_WORDS = new Set([
    "away",
    "back",
    "down",
    "off",
    "out",
    "up",
]);
const LATIN_PREPOSITION_OBJECT_START_WORDS = new Set([
    "a",
    "an",
    "another",
    "any",
    "each",
    "every",
    "her",
    "his",
    "its",
    "my",
    "one",
    "our",
    "some",
    "that",
    "the",
    "their",
    "these",
    "this",
    "those",
    "three",
    "two",
    "your",
]);
const LATIN_QUANTIFIER_WORDS = new Set([
    "bit",
    "bits",
    "bunch",
    "couple",
    "couples",
    "group",
    "groups",
    "kind",
    "kinds",
    "lot",
    "lots",
    "number",
    "numbers",
    "part",
    "parts",
    "piece",
    "pieces",
    "range",
    "ranges",
    "series",
    "set",
    "sets",
    "sort",
    "sorts",
    "type",
    "types",
    "varieties",
    "variety",
]);
const LATIN_CAPITALIZED_HOMOGRAPH_FUNCTION_WORDS = new Set([
    "can",
    "may",
    "will",
]);
const LATIN_DANGLING_PREPOSITION_WORDS = new Set([
    "about",
    "above",
    "across",
    "after",
    "among",
    "around",
    "at",
    "before",
    "behind",
    "below",
    "beneath",
    "beside",
    "between",
    "beyond",
    "by",
    "during",
    "for",
    "from",
    "in",
    "inside",
    "into",
    "near",
    "of",
    "off",
    "on",
    "onto",
    "out",
    "outside",
    "over",
    "through",
    "throughout",
    "towards",
    "under",
    "upon",
    "with",
    "within",
    "without",
]);
const LATIN_SINGLE_LINE_SCORE = {
    basePageCost: 14,
    breakPointReward: 0.18,
    danglingArticlePenalty: 90,
    danglingFunctionPenalty: 52,
    clausePunctuationReward: 20,
    functionStartPenalty: 5,
    functionStartShortFinalPenalty: 12,
    functionStartShortPenalty: 42,
    functionStartThreeWordPenalty: 86,
    missingBreakPointPenalty: 10,
    oneUnitPenalty: 60,
    orphanBreakPenalty: 18,
    quantifierOfBreakPenalty: 60,
    shortNonFinalPagePenalty: 8,
    threeUnitPenalty: 2,
    twoUnitPenalty: 6,
    underfilledPenalty: 22,
    underfilledTargetRatio: 0.72,
};
const LATIN_SHORT_PAGE_REBALANCE = {
    maxJoinGap: 400_000,
    minReadableChars: 8,
    shortDuration: 700_000,
    targetCps: 22,
};
/** Break words into lines, then paginate by maxLinesPerPage. Returns one word array per page. */
export function breakAndPaginateWords(words, config) {
    return breakAndPaginateWordsWithLines(words, config).map((page) => page.lines.flat());
}
// Same logic as breakAndPaginateWords but keeps each page split into its
// constituent visual lines so the caller can derive token→line indices for
// line-level highlight rendering.
//
// Pagination has THREE orthogonal atomic axes — they never merge; precedence
// when combined is deterministic:
//   1. wordsPerPage (DENSITY)  — explicit hard cap of N words per output page.
//      When set it wins even at maxLinesPerPage 1. null = no word cap → fall
//      through to the axes below.
//   2. maxLinesPerPage (HEIGHT) — selects single-line vs multi-line packing.
//   3. segmentationWidthPixel / maxCharactersPerLine (WIDTH) — where lines wrap
//      within the chosen height. The char-count cap and the width budget are the
//      same axis (the pixel budget is the character budget × glyph width).
export function breakAndPaginateWordsWithLines(words, config) {
    if (words.length === 0)
        return [];
    if (shouldApplyWordsPerPage(config)) {
        // wordsPerPage is a hard cap on words per page (e.g. one-word karaoke), so it
        // must win even at maxLinesPerPage 1 — single-line width packing would silently
        // ignore it. paginateByTargetWordsPerPage still honors the line-fit constraint.
        const pages = paginateByTargetWordsPerPage(words, config).map((pageWords) => makeLineBreakPage(breakWordsIntoLines(pageWords, config), config));
        return config.maxLinesPerPage === 1
            ? enforceSingleLinePageLimits(pages, config)
            : pages;
    }
    if (config.maxLinesPerPage === 1) {
        const wordLangs = detectWordLanguages(words);
        const latinSingleLinePages = paginateLatinSingleLineWords(words, wordLangs, collectBreakPoints(words, wordLangs), config);
        if (latinSingleLinePages) {
            const readablePages = rebalanceLatinShortReadablePages(latinSingleLinePages, config);
            return enforceSingleLinePageLimits(rebalanceLatinDanglingPrepositionEdges(readablePages.map((pageWords) => ({
                lines: [pageWords],
            })), config), config);
        }
        const singleLinePages = paginateSingleLineWords(words, config).map((pageWords) => ({
            lines: [pageWords],
        }));
        return enforceSingleLinePageLimits(rebalanceOrphanPages(singleLinePages, config), config);
    }
    const lines = breakWordsIntoLines(words, config);
    const { maxLinesPerPage } = config;
    if (lines.length <= maxLinesPerPage) {
        return [makeLineBreakPage(lines, config)];
    }
    // Gap-aware pagination: prefer cutting pages at line boundaries with the largest voice gaps
    const pages = [];
    let start = 0;
    while (start < lines.length) {
        const remaining = lines.length - start;
        if (remaining <= maxLinesPerPage) {
            pages.push(makeLineBreakPage(lines.slice(start, lines.length), config));
            break;
        }
        // Find the line boundary (within maxLinesPerPage window) with the largest gap
        let bestCut = start + maxLinesPerPage;
        let bestGap = -1;
        for (let i = start + 1; i <= start + maxLinesPerPage && i < lines.length; i++) {
            const prevLine = lines[i - 1];
            const nextLine = lines[i];
            const lastWord = prevLine[prevLine.length - 1];
            const firstWord = nextLine[0];
            const gap = getCaptionSemanticGap(lastWord, firstWord);
            if (gap > bestGap) {
                bestGap = gap;
                bestCut = i;
            }
        }
        pages.push(makeLineBreakPage(lines.slice(start, bestCut), config));
        start = bestCut;
    }
    return rebalanceLatinFunctionWordEdges(rebalanceOrphanPages(pages, config), config);
}
function shouldApplyWordsPerPage(config) {
    return (config.wordsPerPage ?? 0) > 0;
}
// Why: clause-paginated presets (the-french-dispatch, bubble-pop) want a target word
// density, but the user's horizontal resize handle still has to control how much
// text fits. Punctuation-only tokens travel with the preceding word without
// counting as a separate word.
function paginateByTargetWordsPerPage(words, config) {
    const wordsPerPage = config.wordsPerPage ?? 0;
    if (wordsPerPage <= 0 || words.length === 0)
        return words.length === 0 ? [] : [words];
    const pages = [];
    let currentPage = [];
    let wordCount = 0;
    for (const word of words) {
        const canStartNewPageWithWord = !isCaptionPunctuationOnly(word.text);
        if (isCaptionPunctuationOnly(word.text)) {
            if (currentPage.length > 0) {
                currentPage.push(word);
            }
            else if (pages.length > 0) {
                pages[pages.length - 1].push(word);
            }
            else {
                currentPage.push(word);
            }
            continue;
        }
        const nextPage = [...currentPage, word];
        const shouldBreakForDensity = wordCount >= wordsPerPage;
        const shouldBreakForFit = currentPage.length > 0 &&
            canStartNewPageWithWord &&
            !captionWordsFitWithinMaxLines(nextPage, config);
        if (!word.keepWithPrevious &&
            (shouldBreakForDensity || shouldBreakForFit)) {
            pages.push(currentPage);
            currentPage = [];
            wordCount = 0;
        }
        currentPage.push(word);
        wordCount += 1;
    }
    if (currentPage.length > 0) {
        pages.push(currentPage);
    }
    return pages;
}
function enforceSingleLinePageLimits(pages, config) {
    return pages.flatMap((page) => {
        const words = page.lines.flat();
        if (page.lines.length === 1 &&
            captionLineFits(measureCaptionLine(words, config), config)) {
            return page;
        }
        return breakWordsIntoLines(words, config).map((line) => ({
            lines: [line],
        }));
    });
}
function paginateSingleLineWords(words, config) {
    const { maxCharactersPerLine } = config;
    const containerWidthPixel = getBreakWidthPixel(config);
    const wordLangs = detectWordLanguages(words);
    // Reuse the engine's break-point scoring so a page that overflows the box
    // ends at the best SEMANTIC boundary (sentence/clause punctuation, then pause)
    // rather than wherever the pixel width happens to run out. The maximum width
    // decides how much can fit, while language scoring chooses the best boundary
    // inside that limit. Falls back to a width cut only when the page holds no
    // usable break point (a single over-long clause).
    const protectedBreaks = collectCjkWordInternalBreaks(words, wordLangs);
    const breakPoints = collectBreakPoints(words, wordLangs, protectedBreaks);
    const pages = [];
    let currentWords = [];
    let currentLangs = [];
    let currentWidth = 0;
    let currentCharCount = 0;
    let pageStartWordIndex = 0;
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const lang = wordLangs[i];
        const separator = currentWords.length > 0
            ? getTextAwareWordSeparator(currentWords[currentWords.length - 1], word, currentLangs[currentLangs.length - 1], lang)
            : "";
        const addedText = separator + word.text;
        const addedWidth = computeCaptionTextWidth(addedText, config);
        const addedChars = countMeasuredCaptionCharacters(addedText, config);
        const boundaryLetterSpacing = currentCharCount > 0 && addedChars > 0
            ? getLetterSpacingPixel(config)
            : 0;
        const newWidth = currentWidth + addedWidth + boundaryLetterSpacing;
        const newCharCount = currentCharCount + addedChars;
        const wouldExceedWidth = newWidth > containerWidthPixel && currentWords.length > 0;
        const wouldExceedChars = maxCharactersPerLine !== undefined &&
            newCharCount > maxCharactersPerLine &&
            currentWords.length > 0;
        const canStartNewPageWithWord = !isCaptionPunctuationOnly(word.text);
        if (!word.keepWithPrevious &&
            (wouldExceedWidth || wouldExceedChars) &&
            canStartNewPageWithWord) {
            const bestBreak = findBestSingleLineOverflowBreak(breakPoints, pageStartWordIndex, i - 1, words, currentWords, word, config, protectedBreaks);
            if (bestBreak !== null && bestBreak.wordIndex >= pageStartWordIndex) {
                const splitIndex = bestBreak.wordIndex - pageStartWordIndex + 1;
                pages.push(currentWords.slice(0, splitIndex));
                currentWords = [...currentWords.slice(splitIndex), word];
                pageStartWordIndex = bestBreak.wordIndex + 1;
            }
            else if (!protectedBreaks.has(i - 1)) {
                pages.push(currentWords);
                currentWords = [word];
                pageStartWordIndex = i;
            }
            else {
                currentWords.push(word);
            }
            currentLangs = detectWordLanguages(currentWords);
            const pageText = buildLineText(currentWords, currentLangs);
            currentWidth = computeCaptionTextWidth(pageText, config);
            currentCharCount = countMeasuredCaptionCharacters(pageText, config);
            continue;
        }
        currentWords.push(word);
        currentLangs.push(lang);
        currentWidth = newWidth;
        currentCharCount = newCharCount;
    }
    if (currentWords.length > 0) {
        pages.push(currentWords);
    }
    return rebalanceSingleLineCjkQuestionSubjectEdges(rebalanceSingleLineCjkPageStarts(rebalanceSingleLineFinalCjkOrphan(pages, config), config), config);
}
function paginateLatinSingleLineWords(words, wordLangs, breakPoints, config) {
    if (words.length === 0 ||
        wordLangs.some((language) => language === "cjk" || language === "mixed") ||
        words.some((word) => hasCJK(word.text))) {
        return null;
    }
    const wordMetrics = createLatinSingleLineWordMetrics(words, wordLangs, config);
    const scores = new Float64Array(words.length + 1).fill(Infinity);
    const pageStarts = new Int32Array(words.length + 1).fill(-1);
    scores[0] = 0;
    for (let startIndex = 0; startIndex < words.length; startIndex++) {
        const previousScore = scores[startIndex];
        if (!Number.isFinite(previousScore))
            continue;
        let pageText = "";
        let pageCharCount = 0;
        let pageEndsWithUnit = false;
        let pageUnitCount = 0;
        let pageWidth = 0;
        for (let endIndex = startIndex + 1; endIndex <= words.length; endIndex++) {
            const word = words[endIndex - 1];
            const metrics = wordMetrics?.[endIndex - 1];
            let measurement;
            if (metrics) {
                const firstWord = endIndex === startIndex + 1;
                const fragmentMeasurement = firstWord
                    ? metrics.standaloneMeasurement
                    : metrics.appendedMeasurement;
                const fragmentStartsWithUnit = firstWord
                    ? metrics.standaloneStartsWithUnit
                    : metrics.appendedStartsWithUnit;
                const fragmentEndsWithUnit = firstWord
                    ? metrics.standaloneEndsWithUnit
                    : metrics.appendedEndsWithUnit;
                const fragmentUnitCount = firstWord
                    ? metrics.standaloneUnitCount
                    : metrics.appendedUnitCount;
                if (pageCharCount > 0 && fragmentMeasurement.charCount > 0) {
                    pageWidth += getLetterSpacingPixel(config);
                }
                pageWidth += fragmentMeasurement.width;
                pageCharCount += fragmentMeasurement.charCount;
                pageUnitCount +=
                    fragmentUnitCount -
                        (pageEndsWithUnit && fragmentStartsWithUnit ? 1 : 0);
                pageEndsWithUnit = fragmentEndsWithUnit;
                measurement = { charCount: pageCharCount, width: pageWidth };
            }
            else {
                if (endIndex > startIndex + 1) {
                    pageText += getTextAwareWordSeparator(words[endIndex - 2], word, wordLangs[endIndex - 2], wordLangs[endIndex - 1]);
                }
                pageText += word.text;
                const measuredText = measureCaptionText(pageText, config);
                measurement = measuredText;
                pageUnitCount = countCaptionTextUnits(measuredText.text);
            }
            const fits = captionLineFits(measurement, config);
            if (!fits && endIndex > startIndex + 1)
                break;
            if (endIndex < words.length &&
                !canBreakLatinSingleLinePageBefore(words, endIndex)) {
                continue;
            }
            const score = previousScore +
                scoreLatinSingleLinePage({
                    breakPoint: findBreakPointAtWordIndex(breakPoints, endIndex - 1),
                    config,
                    firstWordMetrics: wordMetrics?.[startIndex],
                    startsAtClauseBoundary: startIndex === 0 ||
                        hasLatinClausePunctuation(words[startIndex - 1].text),
                    isFinalPage: endIndex === words.length,
                    lastWordMetrics: wordMetrics?.[endIndex - 1],
                    measurement,
                    penultimateWordMetrics: endIndex - startIndex > 1 ? wordMetrics?.[endIndex - 2] : undefined,
                    unitCount: pageUnitCount,
                    firstWord: words[startIndex],
                    lastWord: word,
                    penultimateWord: endIndex - startIndex > 1 ? words[endIndex - 2] : undefined,
                }) +
                (fits ? 0 : config.fontSizePixel * 4);
            if (score < scores[endIndex]) {
                scores[endIndex] = score;
                pageStarts[endIndex] = startIndex;
            }
        }
    }
    if (pageStarts[words.length] === -1)
        return null;
    const pages = [];
    for (let end = words.length; end > 0;) {
        const start = pageStarts[end];
        pages.push(words.slice(start, end));
        end = start;
    }
    return pages.reverse();
}
function createLatinSingleLineWordMetrics(words, wordLangs, config) {
    if (config.measureTextWidth ||
        config.textTransform === "capitalize" ||
        words.some((word) => !isAsciiText(word.text))) {
        return null;
    }
    return words.map((word, index) => {
        const separator = index === 0
            ? ""
            : getTextAwareWordSeparator(words[index - 1], word, wordLangs[index - 1], wordLangs[index]);
        const appendedText = separator + word.text;
        const appendedUnits = measureAsciiCaptionUnits(appendedText);
        const normalized = normalizeLatinWord(word.text);
        const capitalizedHomograph = LATIN_CAPITALIZED_HOMOGRAPH_FUNCTION_WORDS.has(normalized) &&
            /^[A-Z]/u.test(word.text.trim());
        const standaloneUnits = measureAsciiCaptionUnits(word.text);
        return {
            appendedEndsWithUnit: appendedUnits.endsWithUnit,
            appendedMeasurement: measureCaptionText(appendedText, config),
            appendedStartsWithUnit: appendedUnits.startsWithUnit,
            appendedUnitCount: appendedUnits.count,
            clausePunctuation: hasLatinClausePunctuation(word.text),
            danglingArticle: normalized === "a" || normalized === "an" || normalized === "the",
            functionWord: LATIN_EDGE_FUNCTION_WORDS.has(normalized) && !capitalizedHomograph,
            normalized,
            phrasalParticle: LATIN_PHRASAL_PARTICLE_PAGE_START_WORDS.has(normalized),
            standaloneEndsWithUnit: standaloneUnits.endsWithUnit,
            standaloneMeasurement: measureCaptionText(word.text, config),
            standaloneStartsWithUnit: standaloneUnits.startsWithUnit,
            standaloneUnitCount: standaloneUnits.count,
            terminalPunctuation: hasLatinTerminalPunctuation(word.text),
            weakPageStart: LATIN_WEAK_PAGE_START_WORDS.has(normalized) && !capitalizedHomograph,
        };
    });
}
function isAsciiText(text) {
    for (let index = 0; index < text.length; index++) {
        if (text.charCodeAt(index) > 0x7f)
            return false;
    }
    return true;
}
function measureAsciiCaptionUnits(text) {
    let count = 0;
    let insideUnit = false;
    let startsWithUnit = false;
    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index);
        const isUnit = (code >= 0x30 && code <= 0x39) ||
            (code >= 0x41 && code <= 0x5a) ||
            (code >= 0x61 && code <= 0x7a);
        if (index === 0)
            startsWithUnit = isUnit;
        if (isUnit && !insideUnit)
            count++;
        insideUnit = isUnit;
    }
    return { count, endsWithUnit: insideUnit, startsWithUnit };
}
function canBreakLatinSingleLinePageBefore(words, splitIndex) {
    const firstWord = words[splitIndex];
    if (!firstWord)
        return false;
    return (!firstWord.keepWithPrevious && !isCaptionPunctuationOnly(firstWord.text));
}
function findBreakPointAtWordIndex(breakPoints, wordIndex) {
    let best = null;
    for (let index = findBreakPointStart(breakPoints, wordIndex); index < breakPoints.length; index++) {
        const breakPoint = breakPoints[index];
        if (breakPoint.wordIndex !== wordIndex)
            break;
        if (!best || breakPoint.priority > best.priority)
            best = breakPoint;
    }
    return best;
}
function findBreakPointStart(breakPoints, wordIndex) {
    return lowerBoundBy(breakPoints.length, (index) => breakPoints[index].wordIndex, wordIndex);
}
function scoreLatinSingleLinePage({ breakPoint, config, firstWord, firstWordMetrics, isFinalPage, lastWord, lastWordMetrics, measurement, penultimateWord, penultimateWordMetrics, startsAtClauseBoundary, unitCount, }) {
    const { charCount, width } = measurement;
    const maxChars = config.maxCharactersPerLine ?? Math.max(1, Math.ceil(charCount));
    const fillRatioByChars = Math.min(1, charCount / Math.max(1, maxChars));
    const fillRatioByWidth = Math.min(1, width / Math.max(1, getBreakWidthPixel(config)));
    const fillRatio = Math.max(fillRatioByChars, fillRatioByWidth);
    const startsWithWeakWord = firstWordMetrics?.weakPageStart ?? isLatinWeakPageStartWord(firstWord.text);
    const startsWithPhrasalParticle = firstWordMetrics?.phrasalParticle ??
        isLatinPhrasalParticlePageStartWord(firstWord.text);
    const endsWithFunction = lastWordMetrics?.functionWord ?? isLatinFunctionWord(lastWord.text);
    const endsWithArticle = lastWordMetrics?.danglingArticle ?? isLatinDanglingArticle(lastWord.text);
    const endsWithQuantifierOf = penultimateWord
        ? penultimateWordMetrics && lastWordMetrics
            ? lastWordMetrics.normalized === "of" &&
                LATIN_QUANTIFIER_WORDS.has(penultimateWordMetrics.normalized)
            : isLatinQuantifierOfBoundary(penultimateWord.text, lastWord.text)
        : false;
    const endsWithTerminal = lastWordMetrics?.terminalPunctuation ??
        hasLatinTerminalPunctuation(lastWord.text);
    const endsWithClause = lastWordMetrics?.clausePunctuation ??
        hasLatinClausePunctuation(lastWord.text);
    let score = LATIN_SINGLE_LINE_SCORE.basePageCost +
        Math.pow(Math.max(0, LATIN_SINGLE_LINE_SCORE.underfilledTargetRatio - fillRatio), 2) *
            LATIN_SINGLE_LINE_SCORE.underfilledPenalty;
    if (unitCount <= 1) {
        score += LATIN_SINGLE_LINE_SCORE.oneUnitPenalty;
    }
    else if (!isFinalPage && unitCount === 2) {
        score += LATIN_SINGLE_LINE_SCORE.twoUnitPenalty;
    }
    else if (!isFinalPage && unitCount === 3) {
        score += LATIN_SINGLE_LINE_SCORE.threeUnitPenalty;
    }
    if (startsWithPhrasalParticle && !isFinalPage) {
        score += LATIN_SINGLE_LINE_SCORE.functionStartShortPenalty;
    }
    else if (startsWithWeakWord &&
        !isFinalPage &&
        !endsWithClause &&
        !startsAtClauseBoundary) {
        score +=
            unitCount <= 2
                ? LATIN_SINGLE_LINE_SCORE.functionStartShortPenalty
                : unitCount <= 3
                    ? LATIN_SINGLE_LINE_SCORE.functionStartThreeWordPenalty
                    : LATIN_SINGLE_LINE_SCORE.functionStartPenalty;
    }
    else if (startsWithWeakWord && unitCount <= 2 && !endsWithTerminal) {
        score += LATIN_SINGLE_LINE_SCORE.functionStartShortFinalPenalty;
    }
    if (endsWithFunction) {
        score +=
            unitCount <= 4
                ? LATIN_SINGLE_LINE_SCORE.danglingFunctionPenalty
                : LATIN_SINGLE_LINE_SCORE.missingBreakPointPenalty;
        if (endsWithArticle)
            score += LATIN_SINGLE_LINE_SCORE.danglingArticlePenalty;
        if (endsWithQuantifierOf) {
            score += LATIN_SINGLE_LINE_SCORE.quantifierOfBreakPenalty;
        }
    }
    if (!isFinalPage) {
        if (lastWordMetrics?.clausePunctuation ??
            hasLatinClausePunctuation(lastWord.text)) {
            score -= LATIN_SINGLE_LINE_SCORE.clausePunctuationReward;
        }
        if (breakPoint) {
            score -= breakPoint.priority * LATIN_SINGLE_LINE_SCORE.breakPointReward;
            if (breakPoint.orphanRisk) {
                score +=
                    breakPoint.orphanKind === "latinQuantifierOf"
                        ? LATIN_SINGLE_LINE_SCORE.quantifierOfBreakPenalty
                        : LATIN_SINGLE_LINE_SCORE.orphanBreakPenalty;
            }
        }
        else {
            score += LATIN_SINGLE_LINE_SCORE.missingBreakPointPenalty;
        }
    }
    return score;
}
function hasLatinTerminalPunctuation(text) {
    return /[.!?][\s"'”’）)\]}》」』】]*$/u.test(text.trim());
}
function hasLatinClausePunctuation(text) {
    return /[,;:][\s"'”’）)\]}》」』】]*$/u.test(text.trim());
}
/** Break words into lines using the unified engine. */
export function breakWordsIntoLines(words, config) {
    if (words.length === 0)
        return [];
    const lines = [];
    let start = 0;
    for (let index = 1; index <= words.length; index++) {
        if (index < words.length && !words[index].hardBreakBefore)
            continue;
        const lineWords = words.slice(start, index);
        const wordLangs = detectWordLanguages(lineWords);
        const protectedBreaks = collectCjkWordInternalBreaks(lineWords, wordLangs);
        const breakPoints = collectBreakPoints(lineWords, wordLangs, protectedBreaks);
        lines.push(...splitOverlongLines(computeLines(lineWords, wordLangs, breakPoints, config, protectedBreaks), config));
        start = index;
    }
    return lines;
}
export function breakWordsIntoCappedLines(words, config) {
    // A vertical page cap must never flatten valid lines into an over-limit line.
    return breakWordsIntoLines(words, config);
}
function makeLineBreakPage(lines, config) {
    return {
        lines: rebalanceOrphanLinesWithinPage(optimizeTwoLineBalance(lines, config), config),
    };
}
// Collect break points from 5 sources:
// 1. CJK punctuation  2. Language boundaries  3. Netflix V2 grammar  4. Safe fallback  5. Voice pauses
function collectBreakPoints(words, wordLangs, protectedCjkWordInternalBreaks = collectCjkWordInternalBreaks(words, wordLangs)) {
    const breakPoints = [];
    let previousCjkText = "";
    for (let i = 0; i < words.length - 1; i++) {
        const word = words[i];
        const nextWord = words[i + 1];
        const lang = wordLangs[i];
        const nextLang = wordLangs[i + 1];
        for (const char of word.text) {
            if (hasCJK(char))
                previousCjkText = (previousCjkText + char).slice(-12);
        }
        const boundaryStart = breakPoints.length;
        if (isCaptionPunctuationOnly(nextWord.text)) {
            continue;
        }
        const isProtectedCjkWordBoundary = protectedCjkWordInternalBreaks.has(i);
        // 1. CJK punctuation break. NOT gated on the word's detected language:
        // per-character CJK display splitting emits punctuation (，。？！…) as its own
        // standalone token whose detected language is not "cjk", so a language gate
        // here would silently drop the clause/sentence break that the punctuation
        // should create (the reason CJK captions broke mid-clause instead of at the
        // comma). evaluateCJKPunctuation returns null for non-CJK-punctuation text,
        // so this stays a no-op for Latin.
        const punctBreak = evaluateCJKPunctuation(word.text);
        if (punctBreak) {
            breakPoints.push({
                orphanKind: isCJKOrphanRisk(word.text, nextWord.text)
                    ? "cjk"
                    : undefined,
                orphanRisk: isCJKOrphanRisk(word.text, nextWord.text),
                priority: punctBreak.priority,
                source: "cjk",
                type: "punctuation",
                wordIndex: i,
            });
        }
        else if (isCjkSpokenParticleBreak(word.text, nextWord.text)) {
            breakPoints.push({
                orphanRisk: false,
                priority: 60,
                source: "cjk",
                type: "grammar",
                wordIndex: i,
            });
        }
        else if (isCjkObjectQuestionPhraseBreak(words, i, previousCjkText)) {
            breakPoints.push({
                orphanRisk: false,
                priority: 58,
                source: "cjk",
                type: "grammar",
                wordIndex: i,
            });
        }
        // 2. Language boundary (CJK <-> Latin)
        if (!isProtectedCjkWordBoundary &&
            ((lang === "cjk" && nextLang === "latin") ||
                (lang === "latin" && nextLang === "cjk"))) {
            breakPoints.push({
                orphanRisk: false,
                priority: 50,
                source: lang === "cjk" ? "cjk" : "latin",
                type: "boundary",
                wordIndex: i,
            });
        }
        // 3. Latin grammar (Netflix V2 rules)
        if (!isProtectedCjkWordBoundary &&
            lang === "latin" &&
            nextLang === "latin") {
            const grammarBreak = evaluateLatinGrammar(word.text, nextWord.text, words, i);
            if (grammarBreak) {
                breakPoints.push({
                    orphanKind: grammarBreak.orphanKind,
                    orphanRisk: grammarBreak.orphanRisk,
                    priority: grammarBreak.priority ?? 40,
                    source: "latin",
                    type: grammarBreak.type ?? "safe",
                    wordIndex: i,
                });
            }
        }
        // 5. Voice pause break (150-500 ms gaps between words)
        const gap = getCaptionSemanticGap(word, nextWord);
        if (!isProtectedCjkWordBoundary &&
            gap >= 150_000 &&
            (!isShortLatinFunctionPrefixBoundary(word.text, nextWord.text) ||
                gap >= 400_000)) {
            const pausePriority = priorityForVoicePauseGap(gap);
            const existing = breakPoints[boundaryStart];
            if (!existing || existing.priority < pausePriority) {
                if (existing) {
                    existing.priority = pausePriority;
                }
                else {
                    breakPoints.push({
                        orphanRisk: false,
                        priority: pausePriority,
                        source: "pause",
                        type: "pause",
                        wordIndex: i,
                    });
                }
            }
        }
        let hasPreferredBreak = false;
        for (let index = boundaryStart; index < breakPoints.length; index++) {
            if (breakPoints[index].priority >= 40)
                hasPreferredBreak = true;
        }
        // 4. Safe fallback (any word boundary, low priority)
        if (!isProtectedCjkWordBoundary && !hasPreferredBreak) {
            const latinOrphanKind = getLatinOrphanKind(word.text, nextWord.text);
            const cjkOrphanRisk = isCJKOrphanRisk(word.text, nextWord.text);
            breakPoints.push({
                orphanKind: cjkOrphanRisk ? "cjk" : latinOrphanKind,
                orphanRisk: cjkOrphanRisk || latinOrphanKind !== undefined,
                priority: 30,
                source: lang === "cjk" || lang === "mixed" ? "cjk" : "latin",
                type: "safe",
                wordIndex: i,
            });
        }
    }
    return breakPoints;
}
function collectCjkWordInternalBreaks(words, wordLangs) {
    const boundaryTextIndices = new Map();
    let text = "";
    for (let i = 0; i < words.length; i++) {
        if (i > 0) {
            text += getTextAwareWordSeparator(words[i - 1], words[i], wordLangs[i - 1], wordLangs[i]);
        }
        text += words[i].text;
        if (i < words.length - 1) {
            const nextSeparator = getTextAwareWordSeparator(words[i], words[i + 1], wordLangs[i], wordLangs[i + 1]);
            if (nextSeparator.length === 0) {
                boundaryTextIndices.set(i, text.length);
            }
        }
    }
    const protectedTextIndices = findCjkWordInternalBoundaries(text, [
        ...boundaryTextIndices.values(),
    ]);
    const protectedBreaks = new Set();
    for (const [wordIndex, boundaryIndex] of boundaryTextIndices) {
        if (protectedTextIndices.has(boundaryIndex)) {
            protectedBreaks.add(wordIndex);
        }
    }
    return protectedBreaks;
}
// Core line computation: accumulate pixel width, break at best break point when exceeding container
function computeLines(words, wordLangs, breakPoints, config, protectedBreaks) {
    const { maxCharactersPerLine } = config;
    const containerWidthPixel = getBreakWidthPixel(config);
    const lines = [];
    let currentLineWords = [];
    let currentLineLangs = [];
    let currentWidth = 0;
    let currentCharCount = 0;
    let lineStartWordIndex = 0;
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const lang = wordLangs[i];
        const separator = currentLineWords.length > 0
            ? getTextAwareWordSeparator(currentLineWords[currentLineWords.length - 1], word, currentLineLangs[currentLineLangs.length - 1], lang)
            : "";
        const addedText = separator + word.text;
        const addedWidth = computeCaptionTextWidth(addedText, config);
        const addedChars = countMeasuredCaptionCharacters(addedText, config);
        const boundaryLetterSpacing = currentCharCount > 0 && addedChars > 0
            ? getLetterSpacingPixel(config)
            : 0;
        const newWidth = currentWidth + addedWidth + boundaryLetterSpacing;
        const newCharCount = currentCharCount + addedChars;
        const exceedsWidth = newWidth > containerWidthPixel;
        const exceedsChars = maxCharactersPerLine !== undefined && newCharCount > maxCharactersPerLine;
        const canBreakBeforeWord = !isCaptionPunctuationOnly(word.text) && !word.keepWithPrevious;
        if ((exceedsWidth || exceedsChars) &&
            currentLineWords.length > 0 &&
            canBreakBeforeWord) {
            const bestBreak = findBestBreakInRange(breakPoints, lineStartWordIndex, i - 1, words, protectedBreaks);
            if (bestBreak !== null && bestBreak.wordIndex >= lineStartWordIndex) {
                const splitIndex = bestBreak.wordIndex - lineStartWordIndex + 1;
                lines.push(currentLineWords.slice(0, splitIndex));
                const remainingWords = currentLineWords.slice(splitIndex);
                const remainingLangs = currentLineLangs.slice(splitIndex);
                currentLineWords = [...remainingWords, word];
                currentLineLangs = [...remainingLangs, lang];
                lineStartWordIndex = bestBreak.wordIndex + 1;
                const reLangs = detectWordLanguages(currentLineWords);
                const reText = buildLineText(currentLineWords, reLangs);
                currentWidth = computeCaptionTextWidth(reText, config);
                currentCharCount = countMeasuredCaptionCharacters(reText, config);
            }
            else {
                lines.push(currentLineWords);
                currentLineWords = [word];
                currentLineLangs = [lang];
                lineStartWordIndex = i;
                currentWidth = computeCaptionTextWidth(word.text, config);
                currentCharCount = countMeasuredCaptionCharacters(word.text, config);
            }
        }
        else {
            currentLineWords.push(word);
            currentLineLangs.push(lang);
            currentWidth = newWidth;
            currentCharCount = newCharCount;
        }
    }
    if (currentLineWords.length > 0) {
        lines.push(currentLineWords);
    }
    return lines;
}
function evaluateCJKPunctuation(text) {
    const lastChar = text[text.length - 1];
    if (CJK_PUNCTUATION.sentenceEnd.includes(lastChar))
        return { priority: 100 };
    if (CJK_PUNCTUATION.clauseBreak.includes(lastChar))
        return { priority: 80 };
    if (CJK_PUNCTUATION.quoteEnd.includes(lastChar))
        return { priority: 70 };
    return null;
}
function isCjkSpokenParticleBreak(currentText, nextText) {
    const lastChar = currentText.trim().at(-1);
    const nextChar = nextText.trim().at(0);
    if (!lastChar || !nextChar)
        return false;
    return (CJK_SPOKEN_PARTICLE_BREAK_CHARS.includes(lastChar) &&
        /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/u.test(nextChar));
}
function isCjkObjectQuestionPhraseBreak(words, wordIndex, previousText) {
    const nextText = buildCjkBoundaryContext(words, wordIndex + 1, Math.min(words.length, wordIndex + 5), 6, "start");
    if (!previousText || !nextText)
        return false;
    if (/(?:为|凭)什么$/u.test(previousText))
        return false;
    if (!isCjkObjectQuestionPhraseText(previousText))
        return false;
    return /^(?:我|你|您|他|她|它|这|那|咱|我们|你们|他们|她们|现在|然后|接着|对了)/u.test(nextText);
}
function isCjkObjectQuestionPhraseText(text) {
    return /(?:有|没有|还有|是|是不是|叫|做|干|看到|看见|找到)(?:什么|啥|谁|哪里|哪儿)$/u.test(text);
}
function buildCjkBoundaryContext(words, startIndex, endIndex, maxChars, side = "end") {
    const text = words
        .slice(startIndex, endIndex)
        .map((word) => word.text)
        .join("");
    const cjkOnly = Array.from(text)
        .filter((char) => hasCJK(char))
        .join("");
    return side === "start"
        ? cjkOnly.slice(0, maxChars)
        : cjkOnly.slice(-maxChars);
}
function evaluateLatinGrammar(currentWord, nextWord, allWords, currentIndex) {
    const analysis = analyzeNetflixV2Boundary(currentWord, nextWord, Math.min(2, allWords.length - currentIndex - 1));
    const orphanKind = getLatinOrphanKind(currentWord, nextWord);
    return {
        orphanKind: analysis.isOrphanRisk ? orphanKind : undefined,
        orphanRisk: analysis.isOrphanRisk,
        priority: analysis.score,
        type: analysis.type === "punctuation" ? "punctuation" : "grammar",
    };
}
// Select highest-priority break point in range, with orphan penalty.
// keepWithPrevious suppresses preferred semantic breaks. The hard character cap
// is enforced later if keeping the run together would make a line too long.
function findBestBreakInRange(breakPoints, startIdx, endIdx, words, protectedBreaks) {
    const ORPHAN_PENALTY = 30;
    let best = null;
    let bestScore = -Infinity;
    for (let index = findBreakPointStart(breakPoints, startIdx); index < breakPoints.length; index++) {
        const candidate = breakPoints[index];
        if (candidate.wordIndex > endIdx)
            break;
        if (words[candidate.wordIndex + 1]?.keepWithPrevious ||
            protectedBreaks.has(candidate.wordIndex))
            continue;
        const score = candidate.priority - (candidate.orphanRisk ? ORPHAN_PENALTY : 0);
        if (score > bestScore ||
            (score === bestScore && candidate.wordIndex > best.wordIndex)) {
            best = candidate;
            bestScore = score;
        }
    }
    return best;
}
function findBestSingleLineOverflowBreak(breakPoints, startIdx, endIdx, words, currentWords, nextWord, config, protectedBreaks) {
    const candidates = [];
    for (let index = findBreakPointStart(breakPoints, startIdx); index < breakPoints.length; index++) {
        const breakPoint = breakPoints[index];
        if (breakPoint.wordIndex > endIdx)
            break;
        if (breakPoint.wordIndex < startIdx ||
            breakPoint.wordIndex > endIdx ||
            words[breakPoint.wordIndex + 1]?.keepWithPrevious ||
            protectedBreaks.has(breakPoint.wordIndex)) {
            continue;
        }
        const splitIndex = breakPoint.wordIndex - startIdx + 1;
        const previousPage = currentWords.slice(0, splitIndex);
        const nextPage = [...currentWords.slice(splitIndex), nextWord];
        if (captionWordsFitSingleLine(previousPage, config) &&
            captionWordsFitSingleLine(nextPage, config))
            candidates.push(breakPoint);
    }
    if (candidates.length === 0)
        return null;
    const ORPHAN_PENALTY = 30;
    candidates.sort((a, b) => {
        const aScore = a.priority - (a.orphanRisk ? ORPHAN_PENALTY : 0);
        const bScore = b.priority - (b.orphanRisk ? ORPHAN_PENALTY : 0);
        if (bScore !== aScore)
            return bScore - aScore;
        return b.wordIndex - a.wordIndex;
    });
    return candidates[0];
}
function forceSplitLine(words, config) {
    const { maxCharactersPerLine } = config;
    const containerWidthPixel = getBreakWidthPixel(config);
    const wordLangs = detectWordLanguages(words);
    const lines = [];
    let currentWords = [];
    let currentLangs = [];
    let currentWidth = 0;
    let currentCharCount = 0;
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const lang = wordLangs[i];
        const separator = currentWords.length > 0
            ? getTextAwareWordSeparator(currentWords[currentWords.length - 1], word, currentLangs[currentLangs.length - 1], lang)
            : "";
        const addedText = separator + word.text;
        const addedWidth = computeCaptionTextWidth(addedText, config);
        const addedChars = countMeasuredCaptionCharacters(addedText, config);
        const boundaryLetterSpacing = currentCharCount > 0 && addedChars > 0
            ? getLetterSpacingPixel(config)
            : 0;
        const newWidth = currentWidth + addedWidth + boundaryLetterSpacing;
        const newCharCount = currentCharCount + addedChars;
        const wouldExceedWidth = newWidth > containerWidthPixel && currentWords.length > 0;
        const wouldExceedChars = maxCharactersPerLine !== undefined &&
            newCharCount > maxCharactersPerLine &&
            currentWords.length > 0;
        const mustStayAttached = isCaptionPunctuationOnly(word.text) ||
            isProtectedCjkBoundaryAtWordIndex(words, i);
        const canStartNewLineWithWord = !mustStayAttached && !word.keepWithPrevious;
        if (wouldExceedChars && mustStayAttached) {
            const attachedWord = currentWords.at(-1);
            const attachedWords = attachedWord ? [attachedWord, word] : [word];
            const attachedText = buildLineText(attachedWords, detectWordLanguages(attachedWords));
            if (attachedWord &&
                currentWords.length > 1 &&
                countMeasuredCaptionCharacters(attachedText, config) <=
                    maxCharactersPerLine) {
                lines.push(currentWords.slice(0, -1));
                currentWords = attachedWords;
                currentLangs = detectWordLanguages(attachedWords);
                currentWidth = computeCaptionTextWidth(attachedText, config);
                currentCharCount = countMeasuredCaptionCharacters(attachedText, config);
                continue;
            }
        }
        if (wouldExceedChars || (wouldExceedWidth && canStartNewLineWithWord)) {
            lines.push(currentWords);
            currentWords = [word];
            currentLangs = [lang];
            currentWidth = computeCaptionTextWidth(word.text, config);
            currentCharCount = countMeasuredCaptionCharacters(word.text, config);
        }
        else {
            currentWords.push(word);
            currentLangs.push(lang);
            currentWidth = newWidth;
            currentCharCount = newCharCount;
        }
    }
    if (currentWords.length > 0) {
        lines.push(currentWords);
    }
    return lines;
}
function isCJKOrphanRisk(currentText, nextText) {
    const lastChar = currentText[currentText.length - 1];
    const firstCharNext = nextText[0];
    return (CJK_ORPHAN_CHARS.includes(lastChar) ||
        CJK_ORPHAN_CHARS.includes(firstCharNext));
}
function getLatinOrphanKind(current, next) {
    if (isLatinQuantifierOfBoundary(current, next))
        return "latinQuantifierOf";
    if (LATIN_ORPHAN_WORDS.includes(normalizeLatinWord(current))) {
        return "latinFunction";
    }
    return undefined;
}
function normalizeLatinWord(text) {
    const trimmed = text.trim();
    let start = 0;
    let end = trimmed.length;
    for (let index = 0; index < trimmed.length; index++) {
        if (trimmed.charCodeAt(index) > 0x7f) {
            return trimmed
                .toLocaleLowerCase()
                .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
        }
    }
    while (start < end) {
        const code = trimmed.charCodeAt(start);
        if ((code >= 0x30 && code <= 0x39) ||
            (code >= 0x41 && code <= 0x5a) ||
            (code >= 0x61 && code <= 0x7a)) {
            break;
        }
        start++;
    }
    while (end > start) {
        const code = trimmed.charCodeAt(end - 1);
        if ((code >= 0x30 && code <= 0x39) ||
            (code >= 0x41 && code <= 0x5a) ||
            (code >= 0x61 && code <= 0x7a)) {
            break;
        }
        end--;
    }
    return trimmed.slice(start, end).toLowerCase();
}
function isLatinQuantifierOfBoundary(current, next) {
    if (normalizeLatinWord(next) !== "of")
        return false;
    return LATIN_QUANTIFIER_WORDS.has(normalizeLatinWord(current));
}
function isLatinFunctionWord(text) {
    const trimmed = text.trim();
    const normalized = normalizeLatinWord(text);
    if (normalized.length === 0 || !LATIN_EDGE_FUNCTION_WORDS.has(normalized)) {
        return false;
    }
    if (LATIN_CAPITALIZED_HOMOGRAPH_FUNCTION_WORDS.has(normalized) &&
        /^[A-Z]/u.test(trimmed)) {
        return false;
    }
    return true;
}
function isLatinWeakPageStartWord(text) {
    const trimmed = text.trim();
    const normalized = normalizeLatinWord(text);
    if (normalized.length === 0 || !LATIN_WEAK_PAGE_START_WORDS.has(normalized)) {
        return false;
    }
    if (LATIN_CAPITALIZED_HOMOGRAPH_FUNCTION_WORDS.has(normalized) &&
        /^[A-Z]/u.test(trimmed)) {
        return false;
    }
    return true;
}
function isLatinPhrasalParticlePageStartWord(text) {
    const normalized = normalizeLatinWord(text);
    return (normalized.length > 0 &&
        LATIN_PHRASAL_PARTICLE_PAGE_START_WORDS.has(normalized));
}
function isLatinDanglingArticle(text) {
    return ["a", "an", "the"].includes(normalizeLatinWord(text));
}
function isLatinDanglingPreposition(text) {
    const normalized = normalizeLatinWord(text);
    return (LATIN_DANGLING_PREPOSITION_WORDS.has(normalized) &&
        !LATIN_PHRASAL_PARTICLE_PAGE_START_WORDS.has(normalized));
}
function isRepairableDanglingLatinPreposition(previousLastText, currentFirstText) {
    if (!isLatinDanglingPreposition(previousLastText))
        return false;
    const normalizedFirst = normalizeLatinWord(currentFirstText);
    return (LATIN_PREPOSITION_OBJECT_START_WORDS.has(normalizedFirst) ||
        /^\d/u.test(normalizedFirst));
}
function isLatinQuantifierOfPhrase(words) {
    const lastWord = words[words.length - 1];
    const previousWord = words[words.length - 2];
    if (!lastWord || !previousWord)
        return false;
    return isLatinQuantifierOfBoundary(previousWord.text, lastWord.text);
}
function isShortLatinFunctionPrefixBoundary(current, next) {
    const normalized = normalizeLatinWord(current);
    if (![
        "a",
        "an",
        "and",
        "but",
        "he",
        "i",
        "it",
        "or",
        "she",
        "so",
        "that",
        "the",
        "these",
        "they",
        "this",
        "those",
        "we",
        "you",
    ].includes(normalized)) {
        return false;
    }
    if (!/[,;:][\s"'”’）)\]}》」』】]*$/u.test(current.trim())) {
        return false;
    }
    return normalizeLatinWord(next).length > 0;
}
function optimizeTwoLineBalance(lines, config) {
    if (lines.length !== 2)
        return lines;
    const [line1, line2] = lines;
    if (line2[0]?.hardBreakBefore)
        return lines;
    const allWords = [...line1, ...line2];
    if (allWords.length < 3)
        return lines;
    const currentMetrics = getTwoLineBalanceMetrics(line1, line2, config);
    if (!shouldRebalanceTwoLine(currentMetrics))
        return lines;
    const wordLangs = detectWordLanguages(allWords);
    const breakPoints = collectBreakPoints(allWords, wordLangs);
    const breakPointByWordIndex = new Map(breakPoints.map((breakPoint) => [breakPoint.wordIndex, breakPoint]));
    let bestLines = null;
    let bestScore = getTwoLineBalanceScore(currentMetrics, breakPointByWordIndex.get(line1.length - 1), config);
    for (let splitIndex = 1; splitIndex < allWords.length; splitIndex++) {
        if (isProtectedCjkBoundaryAtWordIndex(allWords, splitIndex))
            continue;
        const firstBottomWord = allWords[splitIndex];
        if (!firstBottomWord || isCaptionPunctuationOnly(firstBottomWord.text)) {
            continue;
        }
        const top = allWords.slice(0, splitIndex);
        const bottom = allWords.slice(splitIndex);
        if (!captionWordsFitSingleLine(top, config) ||
            !captionWordsFitSingleLine(bottom, config)) {
            continue;
        }
        const metrics = getTwoLineBalanceMetrics(top, bottom, config);
        const score = getTwoLineBalanceScore(metrics, breakPointByWordIndex.get(splitIndex - 1), config);
        if (score < bestScore) {
            bestScore = score;
            bestLines = [top, bottom];
        }
    }
    return bestLines ?? lines;
}
function getTwoLineBalanceMetrics(top, bottom, config) {
    const topWidth = getCaptionLineWidth(top, config);
    const bottomWidth = getCaptionLineWidth(bottom, config);
    const topUnits = countCaptionLineUnits(top);
    const bottomUnits = countCaptionLineUnits(bottom);
    return {
        bottomUnits,
        bottomWidth,
        topUnits,
        topWidth,
        totalUnits: topUnits + bottomUnits,
    };
}
function shouldRebalanceTwoLine({ bottomUnits, bottomWidth, topUnits, topWidth, totalUnits, }) {
    if (topWidth <= 0 || bottomWidth <= 0)
        return false;
    if (bottomWidth < topWidth * 0.9)
        return true;
    if (totalUnits >= 5 && bottomUnits <= 2 && topUnits > bottomUnits + 1) {
        return true;
    }
    return false;
}
function getTwoLineBalanceScore(metrics, breakPoint, config) {
    const idealBottomWidth = metrics.topWidth * 1.06;
    let score = Math.abs(metrics.bottomWidth - idealBottomWidth);
    // Netflix-style line treatment prefers a bottom-heavy pyramid when there is
    // a choice. Keep that preference softer than fit/readability, but strong
    // enough to fix "long top line + one-word bottom line" captions.
    if (metrics.bottomWidth < metrics.topWidth) {
        score += (metrics.topWidth - metrics.bottomWidth) * 1.75;
    }
    if (metrics.totalUnits >= 5 && metrics.bottomUnits <= 2) {
        score += config.fontSizePixel * (3 - metrics.bottomUnits) * 2;
    }
    if (metrics.totalUnits >= 5 && metrics.topUnits <= 2) {
        score += config.fontSizePixel * (3 - metrics.topUnits) * 2.5;
    }
    if (breakPoint?.orphanRisk) {
        score += config.fontSizePixel * 1.5;
    }
    if (breakPoint) {
        score -= breakPoint.priority * 0.25;
    }
    return score;
}
// Single source of truth for measuring a finished line — its pixel width and its
// transform-applied character count. Every whole-line fit/width check reads it so
// the measurement can't drift between call sites.
function measureCaptionLine(words, config, languages = detectWordLanguages(words)) {
    const text = buildLineText(words, languages);
    return measureCaptionText(text, config);
}
function measureCaptionText(text, config) {
    return {
        charCount: countMeasuredCaptionCharacters(text, config),
        text,
        width: computeCaptionTextWidth(text, config),
    };
}
function getCaptionLineWidth(words, config) {
    return measureCaptionLine(words, config).width;
}
function countCaptionLineUnits(words) {
    const wordLangs = detectWordLanguages(words);
    const text = buildLineText(words, wordLangs);
    return countCaptionTextUnits(text);
}
function countCaptionTextUnits(text) {
    const cjkChars = text.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/gu)?.length ?? 0;
    const latinWords = text.match(/[\p{Script=Latin}\p{N}]+/gu)?.length ?? 0;
    return cjkChars + latinWords;
}
function getCaptionLineUnitProfile(words) {
    const wordLangs = detectWordLanguages(words);
    const text = buildLineText(words, wordLangs);
    const cjkChars = text.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/gu)?.length ?? 0;
    const latinWords = text.match(/[\p{Script=Latin}\p{N}]+/gu)?.length ?? 0;
    return {
        cjkChars,
        latinWords,
        totalUnits: cjkChars + latinWords,
    };
}
function getMinimumNonOrphanUnits(words) {
    const { cjkChars, latinWords, totalUnits } = getCaptionLineUnitProfile(words);
    if (totalUnits === 0)
        return 0;
    if (cjkChars > 0 && latinWords === 0)
        return 3;
    return 2;
}
function isCaptionLineOrphan(words) {
    const { cjkChars, latinWords, totalUnits } = getCaptionLineUnitProfile(words);
    if (totalUnits === 0)
        return false;
    if (cjkChars > 0 && latinWords === 0)
        return totalUnits <= 2;
    return totalUnits <= 1;
}
function canStartBalancedLine(words) {
    const first = words[0];
    if (!first)
        return false;
    return !first.keepWithPrevious && !isCaptionPunctuationOnly(first.text);
}
function rebalanceAdjacentOrphanLines(previousLine, currentLine, config) {
    if (currentLine[0]?.hardBreakBefore ||
        !isCaptionLineOrphan(currentLine) ||
        previousLine.length < 2 ||
        !canStartBalancedLine(currentLine)) {
        return null;
    }
    const minPreviousUnits = getMinimumNonOrphanUnits(previousLine);
    const minCurrentUnits = getMinimumNonOrphanUnits(currentLine);
    if (minPreviousUnits <= 0 || minCurrentUnits <= 0)
        return null;
    for (let splitIndex = previousLine.length - 1; splitIndex > 0; splitIndex--) {
        if (isProtectedCjkBoundaryAtWordIndex(previousLine, splitIndex))
            continue;
        const movedWords = previousLine.slice(splitIndex);
        if (!canStartBalancedLine(movedWords))
            continue;
        const nextPreviousLine = previousLine.slice(0, splitIndex);
        const nextCurrentLine = [...movedWords, ...currentLine];
        if (countCaptionLineUnits(nextPreviousLine) < minPreviousUnits ||
            countCaptionLineUnits(nextCurrentLine) < minCurrentUnits) {
            continue;
        }
        if (captionWordsFitSingleLine(nextPreviousLine, config) &&
            captionWordsFitSingleLine(nextCurrentLine, config)) {
            return {
                currentLine: nextCurrentLine,
                previousLine: nextPreviousLine,
            };
        }
    }
    return null;
}
function rebalanceOrphanLinesWithinPage(lines, config) {
    if (lines.length < 2)
        return lines;
    const rebalanced = lines.map((line) => [...line]);
    for (let lineIndex = 1; lineIndex < rebalanced.length; lineIndex++) {
        const candidate = rebalanceAdjacentOrphanLines(rebalanced[lineIndex - 1], rebalanced[lineIndex], config);
        if (!candidate)
            continue;
        rebalanced[lineIndex - 1] = candidate.previousLine;
        rebalanced[lineIndex] = candidate.currentLine;
    }
    return rebalanced;
}
function rebalanceOrphanPages(pages, config) {
    if (pages.length < 2)
        return pages;
    const rebalanced = pages.map((page) => ({
        lines: page.lines.map((line) => [...line]),
    }));
    for (let pageIndex = 1; pageIndex < rebalanced.length; pageIndex++) {
        const page = rebalanced[pageIndex];
        const previousPage = rebalanced[pageIndex - 1];
        const currentLine = page.lines[0];
        const previousLineIndex = previousPage.lines.length - 1;
        const previousLine = previousPage.lines[previousLineIndex];
        if (!currentLine || !previousLine || page.lines.length !== 1) {
            continue;
        }
        const candidate = rebalanceAdjacentOrphanLines(previousLine, currentLine, config);
        if (!candidate)
            continue;
        previousPage.lines[previousLineIndex] = candidate.previousLine;
        page.lines[0] = candidate.currentLine;
    }
    return rebalanced;
}
function rebalanceLatinShortReadablePages(pages, config) {
    if (pages.length < 3)
        return pages;
    const rebalanced = pages.map((page) => [...page]);
    for (let pageIndex = 1; pageIndex < rebalanced.length - 1; pageIndex++) {
        const currentPage = rebalanced[pageIndex];
        if (!isShortHighCpsLatinPage(currentPage, config))
            continue;
        const previousCandidate = findLatinShortPagePreviousMove(rebalanced, pageIndex, config);
        const nextCandidate = findLatinShortPageNextMove(rebalanced, pageIndex, config);
        const candidate = pickLatinShortPageCandidate(previousCandidate, nextCandidate);
        if (!candidate)
            continue;
        if (candidate.type === "previous") {
            rebalanced[pageIndex - 1] = candidate.previousPage;
            rebalanced[pageIndex] = candidate.currentPage;
        }
        else {
            rebalanced[pageIndex] = candidate.currentPage;
            rebalanced[pageIndex + 1] = candidate.nextPage;
        }
    }
    return rebalanced;
}
function findLatinShortPagePreviousMove(pages, pageIndex, config) {
    const previousPage = pages[pageIndex - 1];
    const currentPage = pages[pageIndex];
    if (!previousPage || !currentPage || previousPage.length < 3)
        return null;
    if (!isLatinSingleLinePage(previousPage) ||
        !isLatinSingleLinePage(currentPage)) {
        return null;
    }
    const previousLastWord = previousPage[previousPage.length - 1];
    if (!previousLastWord ||
        hasLatinClausePunctuation(previousLastWord.text) ||
        hasLatinTerminalPunctuation(previousLastWord.text)) {
        return null;
    }
    let best = null;
    for (let splitIndex = previousPage.length - 1; splitIndex > 0; splitIndex--) {
        const movedWords = previousPage.slice(splitIndex);
        const nextPreviousPage = previousPage.slice(0, splitIndex);
        const nextCurrentPage = [...movedWords, ...currentPage];
        if ((movedWords.length === 1 &&
            isLatinFunctionWord(movedWords[0]?.text ?? "")) ||
            !canStartLatinRebalancedPage(movedWords) ||
            !areAdjacentWordsReadableTogether(movedWords, currentPage) ||
            !isReadableLatinBoundary(nextPreviousPage, nextCurrentPage) ||
            !isValidLatinRebalancedPage(nextPreviousPage, config) ||
            !isValidLatinRebalancedPage(nextCurrentPage, config)) {
            continue;
        }
        const candidate = {
            currentPage: nextCurrentPage,
            movedCount: movedWords.length,
            previousPage: nextPreviousPage,
            score: getLatinShortReadabilityPenalty(nextPreviousPage, config) +
                getLatinShortReadabilityPenalty(nextCurrentPage, config),
            type: "previous",
        };
        best = pickLatinShortPageCandidate(best, candidate);
    }
    return best;
}
function findLatinShortPageNextMove(pages, pageIndex, config) {
    const currentPage = pages[pageIndex];
    const nextPage = pages[pageIndex + 1];
    if (!currentPage || !nextPage || nextPage.length < 3)
        return null;
    if (!isLatinSingleLinePage(currentPage) || !isLatinSingleLinePage(nextPage)) {
        return null;
    }
    const currentLastWord = currentPage[currentPage.length - 1];
    if (!currentLastWord ||
        hasLatinClausePunctuation(currentLastWord.text) ||
        hasLatinTerminalPunctuation(currentLastWord.text)) {
        return null;
    }
    let best = null;
    for (let takeCount = 1; takeCount < nextPage.length; takeCount++) {
        const movedWords = nextPage.slice(0, takeCount);
        const nextRemainingPage = nextPage.slice(takeCount);
        const nextCurrentPage = [...currentPage, ...movedWords];
        if (!canStartLatinRebalancedPage(nextRemainingPage) ||
            !areAdjacentWordsReadableTogether(currentPage, movedWords) ||
            !isReadableLatinBoundary(nextCurrentPage, nextRemainingPage) ||
            isShortWeakLatinPageStart(nextRemainingPage) ||
            !isValidLatinRebalancedPage(nextCurrentPage, config) ||
            !isValidLatinRebalancedPage(nextRemainingPage, config)) {
            continue;
        }
        const candidate = {
            currentPage: nextCurrentPage,
            movedCount: movedWords.length,
            nextPage: nextRemainingPage,
            score: getLatinShortReadabilityPenalty(nextCurrentPage, config) +
                getLatinShortReadabilityPenalty(nextRemainingPage, config),
            type: "next",
        };
        best = pickLatinShortPageCandidate(best, candidate);
    }
    return best;
}
function pickLatinShortPageCandidate(current, next) {
    if (!current)
        return next;
    if (!next)
        return current;
    if (next.score < current.score)
        return next;
    if (next.score > current.score)
        return current;
    return next.movedCount > current.movedCount ? next : current;
}
function isShortHighCpsLatinPage(words, config) {
    if (!isLatinSingleLinePage(words))
        return false;
    const metrics = getLatinPageReadabilityMetrics(words, config);
    if (metrics.duration >= LATIN_SHORT_PAGE_REBALANCE.shortDuration ||
        metrics.readableChars < LATIN_SHORT_PAGE_REBALANCE.minReadableChars ||
        metrics.cps <= LATIN_SHORT_PAGE_REBALANCE.targetCps) {
        return false;
    }
    const unitCount = countCaptionLineUnits(words);
    return (unitCount <= 2 ||
        isLatinWeakPageStartWord(words[0]?.text ?? "") ||
        metrics.cps >= LATIN_SHORT_PAGE_REBALANCE.targetCps + 6);
}
function getLatinShortReadabilityPenalty(words, config) {
    const metrics = getLatinPageReadabilityMetrics(words, config);
    if (metrics.readableChars < LATIN_SHORT_PAGE_REBALANCE.minReadableChars) {
        return 0;
    }
    const durationPenalty = Math.max(0, LATIN_SHORT_PAGE_REBALANCE.shortDuration - metrics.duration);
    const cpsPenalty = Math.max(0, metrics.cps - LATIN_SHORT_PAGE_REBALANCE.targetCps);
    return durationPenalty / 10_000 + cpsPenalty * cpsPenalty;
}
function getLatinPageReadabilityMetrics(words, config) {
    const firstWord = words[0];
    const lastWord = words[words.length - 1];
    const duration = firstWord && lastWord ? Math.max(0, lastWord.end - firstWord.start) : 0;
    const text = getMeasuredCaptionText(buildLineText(words, detectWordLanguages(words)), config);
    const readableChars = Array.from(text.replace(/\s+/gu, "")).length;
    const cps = duration > 0 && readableChars > 0
        ? readableChars / (duration / 1_000_000)
        : 0;
    return { cps, duration, readableChars };
}
function canStartLatinRebalancedPage(words) {
    const firstWord = words[0];
    return (!!firstWord &&
        !firstWord.keepWithPrevious &&
        !isCaptionPunctuationOnly(firstWord.text));
}
function areAdjacentWordsReadableTogether(previousWords, nextWords) {
    const previousLastWord = previousWords[previousWords.length - 1];
    const nextFirstWord = nextWords[0];
    if (!previousLastWord || !nextFirstWord)
        return false;
    if (nextFirstWord.hardBreakBefore)
        return false;
    return (getCaptionSemanticGap(previousLastWord, nextFirstWord) <=
        LATIN_SHORT_PAGE_REBALANCE.maxJoinGap);
}
function isReadableLatinBoundary(previousWords, nextWords) {
    const previousLastWord = previousWords[previousWords.length - 1];
    const nextFirstWord = nextWords[0];
    if (!previousLastWord || !nextFirstWord)
        return false;
    if (isLatinQuantifierOfBoundary(previousLastWord.text, nextFirstWord.text)) {
        return false;
    }
    return true;
}
function isShortWeakLatinPageStart(words) {
    return (countCaptionLineUnits(words) <= 3 &&
        isLatinWeakPageStartWord(words[0]?.text ?? ""));
}
function isValidLatinRebalancedPage(words, config) {
    if (!isLatinSingleLinePage(words))
        return false;
    if (isCaptionLineOrphan(words))
        return false;
    if (!captionWordsFitSingleLine(words, config))
        return false;
    if (!canKeepWordsTogetherOnOnePage(words))
        return false;
    const lastWord = words[words.length - 1];
    if (!lastWord)
        return false;
    if (isLatinFunctionWord(lastWord.text))
        return false;
    if (isLatinDanglingArticle(lastWord.text))
        return false;
    if (isLatinQuantifierOfPhrase(words))
        return false;
    return true;
}
function canKeepWordsTogetherOnOnePage(words) {
    for (let i = 1; i < words.length; i++) {
        const previousWord = words[i - 1];
        const word = words[i];
        if (!previousWord || !word)
            return false;
        if (word.hardBreakBefore)
            return false;
        if (getCaptionSemanticGap(previousWord, word) >
            LATIN_SHORT_PAGE_REBALANCE.maxJoinGap) {
            return false;
        }
    }
    return true;
}
function rebalanceLatinFunctionWordEdges(pages, config) {
    if (pages.length < 2)
        return pages;
    const rebalanced = pages.map((page) => ({
        lines: page.lines.map((line) => [...line]),
    }));
    for (let pageIndex = 1; pageIndex < rebalanced.length; pageIndex++) {
        const currentPage = rebalanced[pageIndex];
        const previousPage = rebalanced[pageIndex - 1];
        if (currentPage.lines.length !== 1 || previousPage.lines.length === 0) {
            continue;
        }
        const previousLineIndex = previousPage.lines.length - 1;
        const previousLine = previousPage.lines[previousLineIndex];
        const currentLine = currentPage.lines[0];
        if (!previousLine || !currentLine || previousLine.length < 2)
            continue;
        if (!isLatinSingleLinePage(previousLine) ||
            !isLatinSingleLinePage(currentLine)) {
            continue;
        }
        const previousLastWord = previousLine[previousLine.length - 1];
        const currentFirstWord = currentLine[0];
        if (!previousLastWord ||
            !currentFirstWord ||
            previousLastWord.keepWithPrevious ||
            isCaptionPunctuationOnly(previousLastWord.text)) {
            continue;
        }
        const shouldMove = isLatinFunctionWord(previousLastWord.text) ||
            (isLatinFunctionWord(currentFirstWord.text) &&
                countCaptionLineUnits(currentLine) <= 4);
        if (!shouldMove)
            continue;
        if (pageIndex < rebalanced.length - 1 &&
            isLatinFunctionWord(previousLastWord.text) &&
            !isLatinFunctionWord(currentFirstWord.text)) {
            continue;
        }
        const nextPreviousLine = previousLine.slice(0, -1);
        const nextCurrentLine = [previousLastWord, ...currentLine];
        const nextPreviousLastWord = nextPreviousLine[nextPreviousLine.length - 1];
        if (!nextPreviousLastWord ||
            isLatinFunctionWord(nextPreviousLastWord.text) ||
            isCaptionLineOrphan(nextPreviousLine)) {
            continue;
        }
        if (captionWordsFitSingleLine(nextPreviousLine, config) &&
            captionWordsFitSingleLine(nextCurrentLine, config)) {
            previousPage.lines[previousLineIndex] = nextPreviousLine;
            currentPage.lines[0] = nextCurrentLine;
        }
    }
    return rebalanced;
}
function rebalanceLatinDanglingPrepositionEdges(pages, config) {
    if (pages.length < 2)
        return pages;
    const rebalanced = pages.map((page) => ({
        lines: page.lines.map((line) => [...line]),
    }));
    for (let pageIndex = 1; pageIndex < rebalanced.length; pageIndex++) {
        const currentPage = rebalanced[pageIndex];
        const previousPage = rebalanced[pageIndex - 1];
        if (currentPage.lines.length !== 1 || previousPage.lines.length !== 1) {
            continue;
        }
        const previousLine = previousPage.lines[0];
        const currentLine = currentPage.lines[0];
        if (!previousLine || !currentLine || previousLine.length < 3)
            continue;
        if (!isLatinSingleLinePage(previousLine) ||
            !isLatinSingleLinePage(currentLine)) {
            continue;
        }
        const previousLastWord = previousLine[previousLine.length - 1];
        const currentFirstWord = currentLine[0];
        if (!previousLastWord ||
            !currentFirstWord ||
            previousLastWord.keepWithPrevious ||
            !isRepairableDanglingLatinPreposition(previousLastWord.text, currentFirstWord.text)) {
            continue;
        }
        const nextPreviousLine = previousLine.slice(0, -1);
        const nextCurrentLine = [previousLastWord, ...currentLine];
        if (isCaptionLineOrphan(nextPreviousLine) ||
            !captionWordsFitSingleLine(nextPreviousLine, config) ||
            !captionWordsFitSingleLine(nextCurrentLine, config)) {
            continue;
        }
        previousPage.lines[0] = nextPreviousLine;
        currentPage.lines[0] = nextCurrentLine;
    }
    return rebalanced;
}
function isLatinSingleLinePage(words) {
    if (words.length === 0)
        return false;
    return detectWordLanguages(words).every((language) => language !== "cjk" && language !== "mixed");
}
// Fallback: force-split any line that still exceeds container width or character limit
function splitOverlongLines(lines, config) {
    const { maxCharactersPerLine } = config;
    const containerWidthPixel = getBreakWidthPixel(config);
    const result = [];
    for (const originalLineWords of lines) {
        const lineWords = maxCharactersPerLine === undefined
            ? originalLineWords
            : originalLineWords.flatMap((word) => splitOverlongCaptionWord(word, maxCharactersPerLine, config));
        const { charCount, width } = measureCaptionLine(lineWords, config);
        const exceedsWidth = width > containerWidthPixel;
        const exceedsChars = maxCharactersPerLine !== undefined && charCount > maxCharactersPerLine;
        if (!exceedsWidth && !exceedsChars) {
            result.push(lineWords);
        }
        else {
            result.push(...forceSplitLine(lineWords, config));
        }
    }
    return result;
}
function splitOverlongCaptionWord(word, maxCharactersPerLine, config) {
    if (countMeasuredCaptionCharacters(word.text, config) <= maxCharactersPerLine) {
        return [word];
    }
    const semanticWords = splitCaptionWordsForDisplayTiming([word]);
    if (semanticWords.length > 1) {
        return semanticWords.flatMap((semanticWord) => splitOverlongCaptionWord(semanticWord, maxCharactersPerLine, config));
    }
    // A single lexical word is indivisible. It may be the sole line-level
    // exception when the word itself is longer than the configured character cap.
    return [word];
}
function rebalanceSingleLineFinalCjkOrphan(pages, config) {
    if (pages.length < 2)
        return pages;
    const lastPage = pages[pages.length - 1];
    const previousPage = pages[pages.length - 2];
    const lastCjkCount = countCjkChars(lastPage);
    const maxChars = config.maxCharactersPerLine ?? 0;
    const canUseWideBudgetRebalance = maxChars >= 17;
    const maxShortTailCount = canUseWideBudgetRebalance ? 5 : 4;
    if (lastCjkCount === 0 ||
        lastCjkCount > maxShortTailCount ||
        previousPage.length < 2) {
        return pages;
    }
    const combined = [...previousPage, ...lastPage];
    const totalCjkCount = countCjkChars(combined);
    const targetFinalCjkCount = Math.min(canUseWideBudgetRebalance ? 6 : 4, Math.max(canUseWideBudgetRebalance ? 3 : 2, Math.ceil(totalCjkCount * (canUseWideBudgetRebalance ? 0.35 : 0.3))));
    const originalSplit = previousPage.length;
    const semanticSplit = findSemanticCjkShortTailSplit({
        combined,
        config,
        originalSplit,
        targetFinalCjkCount,
    });
    if (semanticSplit != null) {
        return [
            ...pages.slice(0, pages.length - 2),
            combined.slice(0, semanticSplit),
            combined.slice(semanticSplit),
        ];
    }
    if (lastCjkCount >= targetFinalCjkCount) {
        return pages;
    }
    for (let splitIndex = originalSplit - 1; splitIndex > 0; splitIndex--) {
        if (isProtectedCjkBoundaryAtWordIndex(combined, splitIndex))
            continue;
        const nextFirstWord = combined[splitIndex];
        if (!nextFirstWord || isCaptionPunctuationOnly(nextFirstWord.text)) {
            continue;
        }
        const nextPreviousPage = combined.slice(0, splitIndex);
        const nextLastPage = combined.slice(splitIndex);
        if (countCjkChars(nextLastPage) < targetFinalCjkCount ||
            countCjkChars(nextPreviousPage) < targetFinalCjkCount) {
            continue;
        }
        if (!captionWordsFitSingleLine(nextPreviousPage, config) ||
            !captionWordsFitSingleLine(nextLastPage, config)) {
            continue;
        }
        return [
            ...pages.slice(0, pages.length - 2),
            nextPreviousPage,
            nextLastPage,
        ];
    }
    return pages;
}
function findSemanticCjkShortTailSplit({ combined, config, originalSplit, targetFinalCjkCount, }) {
    const wordLangs = detectWordLanguages(combined);
    const breakPoints = collectBreakPoints(combined, wordLangs);
    let best = null;
    for (const breakPoint of breakPoints) {
        // Only use genuinely semantic CJK cuts (punctuation, spoken particles,
        // pauses). Safe fallback cuts are handled by the conservative nudge below.
        if (breakPoint.priority < 55)
            continue;
        const splitIndex = breakPoint.wordIndex + 1;
        if (splitIndex <= 0 || splitIndex >= combined.length)
            continue;
        if (splitIndex === originalSplit)
            continue;
        if (combined[splitIndex]?.keepWithPrevious)
            continue;
        if (isProtectedCjkBoundaryAtWordIndex(combined, splitIndex))
            continue;
        const nextFirstWord = combined[splitIndex];
        if (!nextFirstWord || isCaptionPunctuationOnly(nextFirstWord.text)) {
            continue;
        }
        const previous = combined.slice(0, splitIndex);
        const next = combined.slice(splitIndex);
        const previousCjkCount = countCjkChars(previous);
        const nextCjkCount = countCjkChars(next);
        if (previousCjkCount < targetFinalCjkCount ||
            nextCjkCount < targetFinalCjkCount) {
            continue;
        }
        if (!captionWordsFitSingleLine(previous, config) ||
            !captionWordsFitSingleLine(next, config)) {
            continue;
        }
        const balancePenalty = Math.abs(previousCjkCount - nextCjkCount);
        const distancePenalty = Math.abs(splitIndex - originalSplit) * 0.5;
        const orphanPenalty = breakPoint.orphanRisk ? 8 : 0;
        const score = breakPoint.priority * 10 -
            balancePenalty -
            distancePenalty -
            orphanPenalty;
        if (!best || score > best.score) {
            best = { score, splitIndex };
        }
    }
    return best?.splitIndex ?? null;
}
function rebalanceSingleLineCjkPageStarts(pages, config) {
    if (pages.length < 2)
        return pages;
    const rebalanced = pages.map((page) => [...page]);
    for (let pageIndex = 1; pageIndex < rebalanced.length; pageIndex++) {
        const page = rebalanced[pageIndex];
        const previousPage = rebalanced[pageIndex - 1];
        if (!startsWithCjkPageStartOrphan(page) || previousPage.length < 2) {
            continue;
        }
        for (let splitIndex = previousPage.length - 1; splitIndex > 0; splitIndex--) {
            if (isProtectedCjkBoundaryAtWordIndex(previousPage, splitIndex)) {
                continue;
            }
            const movedWords = previousPage.slice(splitIndex);
            const nextPreviousPage = previousPage.slice(0, splitIndex);
            const nextPage = [...movedWords, ...page];
            if (captionWordsFitSingleLine(nextPreviousPage, config) &&
                captionWordsFitSingleLine(nextPage, config)) {
                rebalanced[pageIndex - 1] = nextPreviousPage;
                rebalanced[pageIndex] = nextPage;
                break;
            }
        }
    }
    return rebalanced;
}
function rebalanceSingleLineCjkQuestionSubjectEdges(pages, config) {
    if (pages.length < 2)
        return pages;
    const rebalanced = pages.map((page) => [...page]);
    for (let pageIndex = 1; pageIndex < rebalanced.length; pageIndex++) {
        const currentPage = rebalanced[pageIndex];
        const previousPage = rebalanced[pageIndex - 1];
        if (!currentPage || !previousPage || previousPage.length < 2)
            continue;
        const previousLastWord = previousPage[previousPage.length - 1];
        const currentFirstWord = currentPage[0];
        if (!previousLastWord ||
            !currentFirstWord ||
            previousLastWord.keepWithPrevious ||
            !isCjkSingleSubjectPronoun(previousLastWord.text) ||
            !isCjkObjectQuestionPhraseText(buildCjkText(currentPage))) {
            continue;
        }
        const gap = getCaptionSemanticGap(previousLastWord, currentFirstWord);
        if (gap > 300_000)
            continue;
        const nextPreviousPage = previousPage.slice(0, -1);
        const nextCurrentPage = [previousLastWord, ...currentPage];
        if (countCjkChars(nextPreviousPage) < 4 ||
            !captionWordsFitSingleLine(nextPreviousPage, config) ||
            !captionWordsFitSingleLine(nextCurrentPage, config)) {
            continue;
        }
        rebalanced[pageIndex - 1] = nextPreviousPage;
        rebalanced[pageIndex] = nextCurrentPage;
    }
    return rebalanced;
}
function captionWordsFitSingleLine(words, config) {
    if (words.length === 0)
        return false;
    return captionLineFits(measureCaptionLine(words, config), config);
}
function captionLineFits({ charCount, width }, config) {
    const exceedsWidth = width > getBreakWidthPixel(config);
    const exceedsChars = config.maxCharactersPerLine !== undefined &&
        charCount > config.maxCharactersPerLine;
    return !exceedsWidth && !exceedsChars;
}
function captionWordsFitWithinMaxLines(words, config) {
    if (words.length === 0)
        return false;
    // Must use the real line breaker, not a width-only check: breakWordsIntoLines
    // also breaks at grammar boundaries (sentence ends), so a page that fits by
    // width can still render as two lines. The pagination fit-check has to agree
    // with the renderer or wordsPerPage pages overflow maxLines.
    return breakWordsIntoLines(words, config).length <= config.maxLinesPerPage;
}
function startsWithCjkPageStartOrphan(words) {
    const firstText = words[0]?.text.trim();
    if (!firstText)
        return false;
    return CJK_PAGE_START_ORPHAN_CHARS.includes(Array.from(firstText)[0] ?? "");
}
function isCjkSingleSubjectPronoun(text) {
    const chars = Array.from(text.trim());
    if (chars.length !== 1)
        return false;
    return ["你", "您", "我", "他", "她", "它", "咱"].includes(chars[0] ?? "");
}
function buildCjkText(words) {
    return Array.from(words.map((word) => word.text).join(""))
        .filter((char) => hasCJK(char))
        .join("");
}
function countCjkChars(words) {
    return words.reduce((count, word) => {
        const matches = word.text.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/gu);
        return count + (matches?.length ?? 0);
    }, 0);
}
function isProtectedCjkBoundaryAtWordIndex(words, splitIndex) {
    if (splitIndex <= 0 || splitIndex >= words.length)
        return false;
    const wordLangs = detectWordLanguages(words);
    let text = "";
    let boundaryIndex = null;
    for (let i = 0; i < words.length; i++) {
        if (i > 0) {
            const separator = getTextAwareWordSeparator(words[i - 1], words[i], wordLangs[i - 1], wordLangs[i]);
            if (i === splitIndex && separator.length > 0)
                return false;
            text += separator;
        }
        if (i === splitIndex)
            boundaryIndex = text.length;
        text += words[i].text;
    }
    return (boundaryIndex !== null &&
        isLikelyCjkWordInternalBoundaryInText(text, boundaryIndex));
}
export function computeCaptionTextWidth(text, config) {
    const measuredText = getMeasuredCaptionText(text, config);
    if (config.measureTextWidth) {
        const measuredWidth = config.measureTextWidth(measuredText);
        if (Number.isFinite(measuredWidth) &&
            (measuredText.length === 0 || measuredWidth > 0)) {
            return measuredWidth;
        }
    }
    const letterSpacingPixel = getLetterSpacingPixel(config);
    const letterSpacingWidth = letterSpacingPixel * Math.max(0, Array.from(measuredText).length - 1);
    return (computeMixedCharWidth(measuredText, config.fontSizePixel) +
        letterSpacingWidth);
}
function getLetterSpacingPixel(config) {
    return Math.max(0, config.letterSpacingPixel ?? 0);
}
function getMeasuredCaptionText(text, config) {
    switch (config.textTransform) {
        case "uppercase":
            return text.toLocaleUpperCase();
        case "lowercase":
            return text.toLocaleLowerCase();
        case "capitalize":
            return text.replace(/\p{L}[\p{L}\p{M}]*/gu, (word) => {
                const [first = "", ...rest] = Array.from(word);
                return `${first.toLocaleUpperCase()}${rest.join("")}`;
            });
        default:
            return text;
    }
}
