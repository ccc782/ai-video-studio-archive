// @ts-check
/**
 * C10: what MotionGit's recognition (mg-asr) is told besides the recording, and what is put right after. One copy for
 * the desktop's AI 字幕生成 (frontend/lib/timeline-subtitle-generation-conversation-action.ts, electron
 * template-glossary.ts re-export these) and the engine's `adu-motion get asr` (c5 11-09: never a second one).
 */

/**
 * The person's own proper nouns (one line: 、 , ; or new lines between them): each 1–40 characters, no repeats, at most
 * 100 — as the template glossary (motiongit.template-glossary/1). @param {string} value @returns {string[]}
 */
export function normalizeAsrTerms(value) {
  /** @type {string[]} */
  const out = [];
  for (const raw of String(value ?? '').split(/[、,，;；\n]+/)) {
    const term = raw.replace(/\s+/g, ' ').trim();
    if (!term || [...term].length > 40 || out.includes(term)) continue;
    out.push(term);
    if (out.length >= 100) break;
  }
  return out;
}

/**
 * A template's glossary (motiongit.template-glossary/1, `glossary` at the top of its public guide.json): `terms` go into
 * the recognition hint (the most important first); `heard`: a term's usual mishearings, put right after recognition.
 * @param {unknown} guide @returns {{ terms: string[], heard: Record<string, string[]> } | null}
 */
export function parseTemplateGlossary(guide) {
  const glossary = guide && typeof guide === 'object' ? /** @type {{ glossary?: any }} */ (guide).glossary : undefined;
  if (!glossary || typeof glossary !== 'object' || glossary.profile !== 'motiongit.template-glossary/1') return null;
  const text = (/** @type {unknown} */ value, max = 40) => (typeof value === 'string' && value.trim() && [...value.trim()].length <= max ? value.trim() : null);
  /** @type {string[]} */
  const terms = [];
  for (const raw of Array.isArray(glossary.terms) ? glossary.terms : []) {
    const term = text(raw);
    if (term && !terms.includes(term) && terms.length < 100) terms.push(term);
  }
  /** @type {Record<string, string[]>} */
  const heard = {};
  if (glossary.heard && typeof glossary.heard === 'object' && !Array.isArray(glossary.heard)) {
    for (const [term, variants] of Object.entries(glossary.heard)) {
      if (!terms.includes(term) || !Array.isArray(variants)) continue;
      const list = variants.map((v) => text(v)).filter((v) => Boolean(v) && v !== term).slice(0, 5);
      if (list.length) heard[term] = [.../** @type {Set<string>} */ (new Set(list))];
    }
  }
  return terms.length ? { terms, heard } : null;
}

/** The hint's limit (C10 §2). */
export const ASR_CONTEXT_LIMIT = 2000;

/**
 * The hint for MotionGit's recognition, at most 2000 characters, in C10's order: the person's own proper nouns → the
 * template glossary → the project's name → other text (the voice-over script, subtitles there already). Too long: the
 * glossary is cut first (its first terms kept), then the other text from the end. Words only: never a local path.
 * @param {string | undefined} projectName @param {readonly string[]} texts @param {{ terms?: readonly string[], glossary?: readonly string[] }} [extra]
 */
export function asrContext(projectName, texts, extra = {}) {
  const LIMIT = ASR_CONTEXT_LIMIT;
  const clean = (/** @type {string} */ raw) => String(raw ?? '').replace(/\s+/g, ' ').trim();
  const local = (/** @type {string} */ text) => /(?:^|\s)(?:\/Users\/|\/Volumes\/|[A-Za-z]:\\)/.test(text);
  const user = [...new Set((extra.terms ?? []).map(clean).filter(Boolean))];
  const userLine = user.join('、').slice(0, LIMIT);
  const name = clean(projectName ?? '');
  /* what the glossary may take: what the person's terms and the name leave */
  const room = LIMIT - userLine.length - (name ? name.length + 1 : 0) - (userLine ? 1 : 0);
  /** @type {string[]} */
  const glossary = [];
  let used = 0;
  for (const term of (extra.glossary ?? []).map(clean)) {
    if (!term || user.includes(term) || glossary.includes(term)) continue;
    const cost = term.length + (glossary.length ? 1 : 0);
    if (used + cost > room - 1) break;
    glossary.push(term); used += cost;
  }
  const vocabulary = [userLine, glossary.join('、')].filter(Boolean).join('、');
  const seen = new Set();
  /** @type {string[]} */
  const lines = [];
  for (const text of [vocabulary, name, ...texts.map(clean)]) {
    if (!text || seen.has(text) || local(text)) continue;
    seen.add(text);
    lines.push(text);
  }
  return lines.join('\n').slice(0, LIMIT);
}

/**
 * After recognition, a template glossary's known mishearings put back to the term: only whole matches, longer ones
 * first (a short one never splits a longer); English as whole words, Chinese as written.
 * @param {string} text @param {Readonly<Record<string, readonly string[]>> | null | undefined} heard
 */
export function correctHeard(text, heard) {
  if (!heard) return text;
  const pairs = Object.entries(heard).flatMap(([term, variants]) => variants.map((variant) => /** @type {const} */ ([variant, term])))
    .filter(([variant]) => variant).sort((a, b) => b[0].length - a[0].length);
  let out = text;
  for (const [variant, term] of pairs) {
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = /^[A-Za-z0-9 ]+$/.test(variant) ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi') : new RegExp(escaped, 'g');
    out = out.replace(pattern, term);
  }
  return out;
}
