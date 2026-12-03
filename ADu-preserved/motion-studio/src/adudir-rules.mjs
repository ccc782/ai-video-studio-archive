// ADuDir EP41 (a4 report P0, 11-08): what may show in a film, as rules any assistant working on a project keeps to.
//
// Three layers, each adding to the one before: ADu Director's own (adudir-rules.default.json beside this package: the
// person's standing requirements), the account's (<app data>/rules.json, else <Studio home>/rules.json; ADUDIR_RULES_FILE
// names another), and the project's (adudir-rules.json beside composition.html). Lists are joined; a later layer's `allow`
// takes a word back (EP25: a paid brief asked for one brand's address). `adu-motion audit` checks a project against them.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_RULES = 'adudir-rules.json';
const DEFAULT_FILE = fileURLToPath(new URL('../adudir-rules.default.json', import.meta.url));

/** Where the account's rules live (the desktop app's data, so every profile keeps its own). */
export function accountRulesFile(env = process.env) {
  if (env.ADUDIR_RULES_FILE) return env.ADUDIR_RULES_FILE;
  if (env.ADUDIR_APP_DATA_DIR) return join(env.ADUDIR_APP_DATA_DIR, 'rules.json');
  /* run without the app's command (npx, a checkout): the app's own data folder on this Mac, when it has rules */
  const app = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'ADuDir', 'rules.json') : null;
  if (app && existsSync(app)) return app;
  return join(env.ADUDIR_MOTION_HOME || join(homedir(), '.adudir-motion'), 'rules.json');
}

const LISTS = ['deny', 'warn', 'allow'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()) : []);

/** One layer on top of another: lists joined (no repeats), anything else replaced; `style` objects merged a key at a time. */
export function mergeRules(base, over) {
  if (!isObject(over)) return base;
  const out = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const was = base[key];
    if (Array.isArray(value)) out[key] = [...new Set([...(Array.isArray(was) ? was : []), ...value])];
    else if (isObject(value) && isObject(was)) out[key] = mergeRules(was, value);
    else out[key] = value;
  }
  return out;
}

/**
 * The rules for a project: `{ rules, from, problems }` (`from`: the files read, in order; `problems`: files that could
 * not be read, said rather than skipped quietly).
 * @param {string | null} root the project, or null for the account's alone
 */
/** The guides that ask for the safe frame (the editor's 安全框 and 竖屏遮挡区). */
const SAFE_GUIDES = new Set(['safe', 'platform']);

/**
 * The title-safe frame a film's words are checked against (a fraction of each side), or null when they are not. 用户
 * 11-09: 「横屏压根没有安全区概念」, then 「安全区是附加功能，只有主动选择才显示，参考剪映」: a landscape film has none;
 * an upright one only when the person chose the safe frame or the platform's cover among the preview's guides
 * (`guides`: the project's settings, projectGuides()), and then the rules' `layout.safe`.
 * @param {any} layout the rules' `layout` @param {{ w: number, h: number }} stage @param {string | null | undefined} guides
 */
export function safeFrameFor(layout, stage, guides) {
  if (!(stage?.h >= stage?.w) || !SAFE_GUIDES.has(String(guides))) return null;
  const safe = layout?.safe;
  return typeof safe === 'number' && safe > 0 && safe < 0.3 ? safe : null;
}

/**
 * The guides the person chose over the preview for this project (.adudir-motion/view.json `guides`, written by the
 * editor through Studio's settings: a way of looking, never part of the project), or null. @param {string | null} root
 */
export function projectGuides(root) {
  if (!root) return null;
  try {
    const guides = JSON.parse(readFileSync(join(root, '.adudir-motion', 'view.json'), 'utf8'))?.guides;
    return typeof guides === 'string' ? guides : null;
  } catch { return null; }
}

export function readRules(root, env = process.env) {
  const files = [DEFAULT_FILE, accountRulesFile(env), ...(root ? [join(root, PROJECT_RULES)] : [])];
  let rules = {};
  const from = [], problems = [];
  for (const file of files) {
    if (!existsSync(file)) continue;
    try {
      const layer = JSON.parse(readFileSync(file, 'utf8'));
      if (!isObject(layer)) throw new Error('not an object');
      rules = mergeRules(rules, layer);
      from.push(file);
    } catch (e) { problems.push(`${file}: ${e.message}`); }
  }
  return { rules, from, problems };
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A word as said in text: whole words for Latin letters (Canva is not canvas), anywhere for CJK. */
function wordPattern(word) {
  const body = escape(word).replace(/\s+/g, '\\s*');
  const latin = /^[\x00-\x7f]+$/.test(word);
  /* a short name in mixed case (LoL) is that name; anything else regardless of case */
  const exact = latin && word.length <= 3 && /[a-z]/.test(word) && /[A-Z]/.test(word);
  return { re: new RegExp(latin ? `(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])` : body, exact ? 'g' : 'gi'), word };
}

/**
 * The rules made ready to search text with: each kind's words as patterns, levels `!` (deny: the person said no) and `~`
 * (warn: likely, look). An `allow` anywhere takes the word back; the account's own names are never a hit.
 */
export function compileRules(rules) {
  const allow = new Set(['brands', 'phrases', 'words'].flatMap((k) => strings(rules[k]?.allow)).map((w) => w.toLowerCase()));
  const kinds = [];
  for (const kind of ['phrases', 'brands', 'words']) {
    for (const level of ['deny', 'warn']) {
      for (const word of strings(rules[kind]?.[level])) if (!allow.has(word.toLowerCase())) kinds.push({ kind, level: level === 'deny' ? '!' : '~', ...wordPattern(word) });
    }
  }
  for (const level of ['deny', 'warn']) {
    for (const source of strings(rules.secrets?.[level])) {
      try { kinds.push({ kind: 'secrets', level: level === 'deny' ? '!' : '~', re: new RegExp(source, 'gi'), word: source }); } catch { /* a pattern that is not one: said by audit */ }
    }
  }
  const own = strings(rules.brands?.allow);
  return { kinds, own };
}

/* an address: with its scheme any host; without one, www. or a common ending (com, cn, net…): code like texel.xyz,
   this.top or a file name (works.json) is not one */
const TLD = 'com|cn|net|org|io|ai|dev|app';
const URL_RE = new RegExp(`(?:https?:\\/\\/((?:[a-z0-9-]+\\.)+[a-z]{2,})|(?:www\\.)((?:[a-z0-9-]+\\.)+[a-z]{2,})|((?:[a-z0-9-]+\\.)+(?:${TLD})))(?![a-z0-9-])(?:\\/[^\\s'"<>)\\]，。；、]*)?`, 'gi');

/**
 * What in `text` breaks the rules: `[{ level, kind, word, at }]` (`at`: the index in text). Words inside the account's
 * own names (MotionGit, 阿杜导演) are not hits. An address is only something to look at (`~`), whatever its host:
 * 总指挥 11-15, 用户「去掉这个规则，这不是我们自己用的软件，你判断我们网址干嘛，只要有网址稍微提醒一句就行了」.
 * @param {string} text @param {ReturnType<typeof compileRules>} compiled
 */
/** `read` (the text was read off a picture) is taken and no longer changes anything: addresses are not judged. */
// eslint-disable-next-line no-unused-vars
export function textHits(text, compiled, { read = false } = {}) {
  if (!text) return [];
  const shielded = compiled.own.reduce((t, name) => t.replace(new RegExp(escape(name), 'gi'), (m) => ' '.repeat(m.length)), text);
  const found = [];
  for (const k of compiled.kinds) {
    k.re.lastIndex = 0;
    for (let m; (m = k.re.exec(shielded));) {
      if (!m[0]) { k.re.lastIndex++; continue; }
      found.push({ level: k.level, kind: k.kind, word: k.kind === 'secrets' ? m[0] : k.word, at: m.index, end: m.index + m[0].length });
    }
  }
  URL_RE.lastIndex = 0;
  for (let m; (m = URL_RE.exec(text));) found.push({ level: '~', kind: 'urls', word: m[0], at: m.index, end: m.index + m[0].length });
  /* one thing said once: a hit inside a longer one (Claude in "Claude Code", OpenAI in "兼容 OpenAI") goes with it */
  const hits = found.filter((h) => !found.some((o) => o !== h && o.at <= h.at && o.end >= h.end && o.end - o.at > h.end - h.at))
    .map(({ end, ...h }) => h);
  return hits.sort((a, b) => a.at - b.at);
}

/** The list of everything the rules hold, for `audit --rules`. */
export function describeRules({ rules, from, problems }) {
  const list = (k, l) => strings(rules[k]?.[l]);
  return [
    `rules from: ${from.join(', ') || '(none)'}`,
    ...problems.map((p) => `! could not read ${p}`),
    `brands not to show (!): ${list('brands', 'deny').join(', ')}`,
    `brands to look at (~): ${list('brands', 'warn').join(', ')}`,
    ...(list('phrases', 'deny').length ? [`phrases not to show (!): ${list('phrases', 'deny').join(', ')}`] : []),
    `words not to show (!): ${list('words', 'deny').join(', ')}${list('words', 'warn').length ? `; to look at (~): ${list('words', 'warn').join(', ')}` : ''}`,
    'addresses: any address on screen is only said, to look at (~); none is against the rules',
    `own names (never a hit): ${list('brands', 'allow').join(', ')}`,
    `music only from: ${strings(rules.music?.folders).join(', ') || '(anywhere)'}`,
    ...(rules.illustrative?.attr ? [`made-up data: elements with ${rules.illustrative.attr} show "${rules.illustrative.label}" on screen`] : []),
    ...(isObject(rules.subtitles?.style) ? [`subtitle style: ${JSON.stringify(rules.subtitles.style)}`] : []),
    `faces in pictures: ${rules.faces ?? 'confirm'}`,
    `videos on the timeline read: ${rules.pictures?.wholeFiles === true ? 'whole files (pictures.wholeFiles)' : 'the parts the film plays (audit --whole-files: all of each)'}`,
    ...strings(rules.notes).map((n) => `note: ${n}`),
  ];
}

export { LISTS };
