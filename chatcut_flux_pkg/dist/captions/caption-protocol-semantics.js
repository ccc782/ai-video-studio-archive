export const captionSequenceKey = (sourceId, id) => JSON.stringify([sourceId, id]);
// Complete-source facts keep an audition starting halfway through a video from becoming a new opening.
export function buildCaptionProtocolSequences(cards, fps) {
    const sources = new Map();
    for (const card of cards) {
        if (card.endFrame <= card.from || !card.text.trim())
            continue;
        const source = sources.get(card.sourceId) ?? [];
        source.push(card);
        sources.set(card.sourceId, source);
    }
    const result = new Map();
    for (const [sourceId, source] of sources) {
        source.sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
        const facts = source.map((card, index) => ({
            index,
            durationSeconds: (card.endFrame - card.from) / fps,
            pauseBeforeSeconds: Math.max(0, card.from - (source[index - 1]?.endFrame ?? card.from)) /
                fps,
            pauseAfterSeconds: Math.max(0, (source[index + 1]?.from ?? card.endFrame) - card.endFrame) / fps,
            characterCount: Array.from(card.text.replace(/\s/gu, "")).length,
            endsSentence: /[.!?。！？]["'”’」』）)]*\s*$/u.test(card.text),
        }));
        source.forEach((card, index) => result.set(captionSequenceKey(sourceId, card.id), {
            index,
            count: source.length,
            neighbors: facts.slice(Math.max(0, index - 3), index + 4),
        }));
    }
    return result;
}
const containsCjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const segmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "word" })
    : null;
/** Half-open token ranges. Only join CJK words; keep authored token boundaries
 * for other languages, and never join across a visual/semantic line boundary. */
export function captionWordTokenRanges(tokens, boundaries = []) {
    const ends = tokens.map((_, index) => index + 1);
    if (!segmenter || !tokens.some((token) => containsCjk.test(token.text))) {
        return ends.map((end, start) => [start, end]);
    }
    for (let start = 0; start < tokens.length;) {
        let end = start + 1;
        while (end < tokens.length && boundaries[end] === boundaries[start])
            end++;
        let offset = 0;
        const spans = tokens.slice(start, end).map((token, index) => {
            const from = offset + token.text.length - token.text.trimStart().length;
            offset += token.text.length;
            return {
                index: start + index,
                from,
                to: offset - token.text.length + token.text.trimEnd().length,
            };
        });
        const text = tokens
            .slice(start, end)
            .map((token) => token.text)
            .join("");
        for (const word of segmenter.segment(text)) {
            if (!word.isWordLike || !containsCjk.test(word.segment))
                continue;
            const members = spans.filter((span) => span.to > span.from &&
                span.from >= word.index &&
                span.to <= word.index + word.segment.length);
            if (members.length > 1)
                ends[members[0].index] = members.at(-1).index + 1;
        }
        start = end;
    }
    const ranges = [];
    for (let start = 0; start < tokens.length; start = ends[start]) {
        ranges.push([start, ends[start]]);
    }
    return ranges;
}
const stopWords = new Set(`a an the and or but if then than as at by for from in into of on to with without about through is am are was were be been being do does did done have has had having can could should would will shall may might must i me my mine we us our ours you your yours he him his she her hers it its they them their theirs this that these those there here who whom which what when where why how so such just very really also too even only still already now well okay ok yeah yes no not never don't doesn't didn't isn't aren't wasn't weren't can't won't wouldn't shouldn't i'm you're we're they're i've we've let's want wants wanted need needs make makes made get gets got go goes going come comes came say says said think mean know see look like something anything everything nothing thing things because since although somebody anybody everybody someone anyone everyone kind couple right that's it's there's here's what's he's she's more most much many some any all each every other another one two first last own same able uh um
cada porque aunque entonces aquí allí todos todas todo toda el la los las un una unos unas y o pero si de del al a en con por para que es son está están ser estar como muy más menos yo tú él ella nosotros vosotros ellos su sus mi mis tu tus se lo le les me te nos os esto esta este eso así ya también hay ha han tener hacer puede podemos
的 了 着 過 过 是 在 有 和 与 與 及 或 而 就 都 也 又 很 更 最 才 还 還 已 已经 已經 正在 把 被 给 給 对 對 从 從 到 向 为 為 因为 因為 所以 如果 但是 不过 不過 然后 然後 就是 还是 還是 可以 可能 需要 应该 應該 能够 能夠 这个 這個 那个 那個 这些 這些 那些 那么 那麼 这样 這樣 这么 這麼 怎么 怎麼 什么 什麼 为什么 為什麼 我 我们 我們 你 你们 你們 他 他们 他們 她 它 自己 一个 一個 一些 所有 每个 每個 以及 的话 的話 回去 之前 之后 之後 以前 以后 以後 马上 馬上 甚至 还要 還要 一点 一點 一套 这种 這種 很多 确实 確實 在于 在於 而是 其实 其實 比较 比較 现在 現在 时候 時候 觉得 覺得 知道 东西 東西 然而 啊 呢 吧 嘛 嗯 哦 不 没 沒 没有 沒有 不是 不要 不会 不會
は が を に へ と の も で から まで より です ます した する いる ある これ それ あれ この その 私 あなた こと もの ため そして でも ので ない なる なっ あり ありませ あります ました ません です だっ だ では という それで ちょっと とても もっと できる でき じゃ ね よ な か うん ええ`.split(/\s+/u));
const negations = new Set([
    "not",
    "never",
    "no",
    "don't",
    "doesn't",
    "didn't",
    "isn't",
    "aren't",
    "can't",
    "won't",
    "不",
    "没",
    "沒",
    "没有",
    "沒有",
    "不是",
    "不要",
    "不会",
    "不會",
    "sin",
    "nunca",
]);
const units = new Set([
    "percent",
    "percentage",
    "dollars",
    "dollar",
    "euros",
    "minutes",
    "minute",
    "seconds",
    "second",
    "hours",
    "days",
    "years",
    "倍",
    "元",
    "天",
    "年",
    "分钟",
    "分鐘",
    "秒",
    "小时",
    "小時",
    "万",
    "萬",
    "亿",
    "億",
]);
const segmenters = new Map();
function segmentWords(text, languageCode) {
    const language = languageCode?.split(/[-_]/u)[0]?.toLowerCase();
    const locale = ["en", "es", "zh", "ja", "ko"].includes(language ?? "")
        ? language
        : "en";
    let segmenter = segmenters.get(locale);
    if (!segmenter) {
        segmenter = new Intl.Segmenter(locale, { granularity: "word" });
        segmenters.set(locale, segmenter);
    }
    return [...segmenter.segment(text)].filter((part) => part.isWordLike);
}
function automaticCandidates(line, lineIndex) {
    const parts = segmentWords(line.text, line.languageCode);
    return parts.flatMap((part, index) => {
        const normalized = part.segment.toLowerCase().replaceAll("’", "'");
        const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(normalized);
        const numeric = /\p{N}/u.test(normalized);
        if (stopWords.has(normalized) ||
            (!numeric &&
                normalized.length < (cjk ? 2 : 3) &&
                !/^[A-Z]{2,}$/u.test(part.segment)))
            return [];
        let startOffset = part.index;
        let endOffset = part.index + part.segment.length;
        const previous = parts[index - 1];
        if (previous &&
            /[a-z]/iu.test(previous.segment) &&
            negations.has(previous.segment.toLowerCase()) &&
            /^\s*$/u.test(line.text.slice(previous.index + previous.segment.length, startOffset)))
            startOffset = previous.index;
        const next = parts[index + 1];
        if (numeric &&
            next &&
            units.has(next.segment.toLowerCase()) &&
            /^\s*$/u.test(line.text.slice(endOffset, next.index)))
            endOffset = next.index + next.segment.length;
        if (numeric && /[%％]/u.test(line.text.charAt(endOffset)))
            endOffset++;
        return [
            {
                lineIndex,
                startOffset,
                endOffset,
                text: line.text.slice(startOffset, endOffset),
                emphasis: true,
                source: "auto",
                score: (numeric ? 5 : 2) +
                    (line.languageCode?.startsWith("ja") &&
                        /^[\p{Script=Han}]+$/u.test(part.segment)
                        ? 0.5
                        : 0) +
                    Math.min(normalized.length, cjk ? 4 : 8) * 0.08 +
                    (index / Math.max(1, parts.length)) * 0.15,
            },
        ];
    });
}
export function resolveProtocolEmphasis(lines, ranges = []) {
    const explicit = lines.flatMap((line, lineIndex) => ranges.flatMap((range) => {
        if (range.lineIndex !== lineIndex ||
            !Number.isInteger(range.startOffset) ||
            !Number.isInteger(range.endOffset) ||
            range.startOffset < 0 ||
            range.endOffset <= range.startOffset ||
            range.endOffset > line.text.length)
            return [];
        return [{ ...range, source: range.emphasis ? "manual" : "suppressed" }];
    }));
    const selected = [];
    const groups = new Map();
    lines.forEach((line, index) => {
        const key = `${line.sourceId ?? ""}:${line.languageCode ?? ""}`;
        groups.set(key, [...(groups.get(key) ?? []), index]);
    });
    for (const indices of groups.values()) {
        if (explicit.some((range) => indices.includes(range.lineIndex)))
            continue;
        const best = indices
            .flatMap((index) => automaticCandidates(lines[index], index))
            .sort((a, b) => b.score - a.score)[0];
        if (best) {
            const { score: _score, text: _text, ...range } = best;
            selected.push(range);
        }
    }
    // Suppression must not move the automatic highlight to a different word.
    return [...selected, ...explicit];
}
