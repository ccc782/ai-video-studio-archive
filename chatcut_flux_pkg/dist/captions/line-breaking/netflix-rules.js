// Netflix V2 English grammar break point analysis.
// Based on Netflix / BBC documentary subtitle standards.
// Prefer breaking after strong punctuation only. Grammar words are guardrails,
// not positive split points: a caption may need to split inside a long sentence,
// but "and / to / of / the" should not become attractive line endings.
const BREAK_AFTER_PATTERNS = [
    { pattern: /[.!?:;,]$/, score: 100, type: "punctuation" },
];
// Avoid breaking between these word pairs (penalty subtracted from score)
const DONT_BREAK_PATTERNS = [
    {
        pattern: /^(a|an|the|i|we|you|he|she|it|they|this|that|these|those|and|but|or|so)[,;:]\s+\w+$/i,
        penalty: 95,
        type: "short-function-prefix",
    },
    {
        pattern: /^(lot|lots|kind|kinds|sort|sorts|type|types|part|parts|number|numbers|couple|couples|bit|bits|piece|pieces|group|groups|bunch|series|set|sets|range|ranges|variety|varieties)\s+of$/i,
        penalty: 95,
        type: "quantifier-of",
    },
    {
        pattern: /^(and|but|or|so|yet|nor|for|however|although|because|since|while|whereas|who|which|that|where|when|why|whose|in|on|at|by|with|from|to|of|about|through|during|before|after|above|below|between|among|under|over|without|within|beyond|across|against|around|behind|beside|beneath|inside|outside|towards|throughout|upon|the|a|an)\s+\w+$/i,
        penalty: 90,
        type: "trailing-function-word",
    },
    {
        pattern: /^(the|a|an|this|that|these|those)\s+\w+$/i,
        penalty: 60,
        type: "article-noun",
    },
    {
        pattern: /\w+(ed|ing|ly|er|est|ful|less|ous|ive|able|ible)\s+\w+$/i,
        penalty: 55,
        type: "adjective-noun",
    },
    { pattern: /^[A-Z][a-z]+\s+[A-Z][a-z]+$/, penalty: 70, type: "proper-name" },
    {
        pattern: /^(Dr|Mr|Mrs|Ms|Prof|President|Director|Professor|Minister|Secretary|Ambassador)\s+[A-Z][a-z]+$/i,
        penalty: 75,
        type: "title-name",
    },
    {
        pattern: /^\w+\s+(up|down|in|out|on|off|over|under|through|around|across|along|away|back|forward|ahead|behind|beside|between|among|above|below|inside|outside|onto|into|upon|within|without|throughout|against|towards|beyond|beneath|underneath|alongside)$/i,
        penalty: 80,
        type: "phrasal-verb",
    },
    {
        pattern: /^(I|you|he|she|it|we|they|this|that)\s+\w+$/i,
        penalty: 65,
        type: "pronoun-verb",
    },
    {
        pattern: /^(can|will|would|could|should|might|may|must|have|has|had|do|does|did|am|is|are|was|were|being|been)\s+\w+$/i,
        penalty: 70,
        type: "auxiliary-verb",
    },
    {
        pattern: /^(not|never|no|nothing|nobody|nowhere|neither|none|hardly|scarcely|barely|seldom|rarely)\s+\w+$/i,
        penalty: 75,
        type: "negation",
    },
    {
        pattern: /^\d+\s+(years?|months?|weeks?|days?|hours?|minutes?|seconds?|miles?|kilometers?|feet|inches?|pounds?|kilograms?|degrees?|percent)$/i,
        penalty: 80,
        type: "measurement",
    },
];
const ORPHAN_WORDS_RE = /^(a|an|the|of|in|on|at|by|to|for|with|and|but|or|if|as|is|are|was|were|be|been|have|has|had|do|does|did|will|would|could|should|might|may|must|can|shall)$/i;
export function analyzeNetflixV2Boundary(currentWord, nextWord, remainingWordCount) {
    let score = 20;
    let type = "natural";
    for (const pattern of BREAK_AFTER_PATTERNS) {
        if (pattern.pattern.test(currentWord)) {
            score = pattern.score;
            type = pattern.type;
            break;
        }
    }
    const contextText = `${currentWord} ${nextWord}`;
    for (const rule of DONT_BREAK_PATTERNS) {
        if (rule.pattern.test(contextText)) {
            score -= rule.penalty;
            break;
        }
    }
    const isOrphanRisk = ORPHAN_WORDS_RE.test(nextWord) && remainingWordCount <= 2;
    if (isOrphanRisk)
        score -= 40;
    if (/[.!?]$/.test(currentWord))
        score += 30;
    return {
        isOrphanRisk,
        score: Math.max(0, score),
        type,
    };
}
export function analyzeNetflixV2BreakPoints(text) {
    const words = text.split(" ");
    const breakPoints = [];
    let position = words[0]?.length ?? 0;
    for (let i = 0; i < words.length - 1; i++) {
        const nextWord = words[i + 1];
        const analysis = analyzeNetflixV2Boundary(words[i], nextWord, words.length - i - 1);
        breakPoints.push({
            ...analysis,
            position,
        });
        position += nextWord.length + 1;
    }
    return breakPoints.sort((a, b) => b.score - a.score);
}
