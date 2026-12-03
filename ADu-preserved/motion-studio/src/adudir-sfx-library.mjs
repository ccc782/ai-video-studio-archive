// @ts-check
/**
 * ADuDir: `adu-motion get sfx --library`: the sound effects that ship with ADu Director (resources/sfx-library, the
 * "basic" pack) and, when the person installed it, the full download pack, searched and copied here in the CLI:
 * free, offline, no Studio and no provider.
 *
 * Each entry of catalog.json was measured when the library was built: its length, where its hit is (`sync.at`, else
 * `timing.peak`), its true peak and loudness, and what it is for. Search ranks entries by the words asked for;
 * pick copies one into assets/audio/sfx/ and says what landed. (The catalog's sha256 is the original recording's, from
 * before it was converted to FLAC: it identifies the sound, it is not the file's checksum.)
 *
 * The same interface as the music library (adudir-music-library.mjs): search({ query, mood, limit, root }) and
 * pick({ id, root, out, say }).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOLDER = 'assets/audio/sfx';
const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A usage mistake: the CLI exits 2. @param {string} message */
const usage = (message) => Object.assign(new Error(message), { code: 2 });

/** Where the person's ADu Director data lives (Electron's userData), where the full pack is installed. */
function userData() {
  if (process.env.ADUDIR_USER_DATA) return process.env.ADUDIR_USER_DATA;
  /* ADuDir (02 走查 11-12): the app gives its commands its data folder as ADUDIR_APP_DATA_DIR (studio-service.ts); 阿杜's
     tools run with their own HOME and without ADUDIR_USER_DATA, so the library under the home folder was never theirs */
  if (process.env.ADUDIR_APP_DATA_DIR) return process.env.ADUDIR_APP_DATA_DIR;
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'ADuDir');
  if (process.platform === 'win32') return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'ADuDir');
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'ADuDir');
}

/**
 * The library folders, each holding catalog.json and the audio it names: the bundled one (ADUDIR_SFX_BUNDLE_DIR, else
 * beside this package: Resources/resources/sfx-library in the app, resources/sfx-library in the repo), then the full
 * pack when installed (sfx-library/packs/full/<sha256>/ under the person's data, as the app installs it).
 * @returns {{ dir: string, pack: string }[]}
 */
/** the folders the bundled library may be in, in order (ADUDIR_SFX_BUNDLE_DIR first: the app gives it to every process that
 *  runs the engine — a hot update's engine runs from the person's data, not beside Resources) */
export function bundledCandidates() {
  return [process.env.ADUDIR_SFX_BUNDLE_DIR, join(PACKAGE, '..', 'resources', 'sfx-library'),
    join(PACKAGE, '..', 'sfx-library'), join(PACKAGE, '..', '..', 'resources', 'sfx-library')]
    .filter((d) => typeof d === 'string' && d.trim()).map((d) => resolve(/** @type {string} */ (d)));
}

/** where the app installs the full pack (backend sfx_pack_installer) */
const packsDir = () => join(userData(), 'sfx-library', 'packs', 'full');

/** the backend is downloading the full pack now: its partial file or work folder changed within the last 10 minutes */
export function packDownloading(now = Date.now()) {
  try {
    return readdirSync(packsDir()).some((name) => (name.startsWith('.partial-') || name.startsWith('.work-'))
      && now - statSync(join(packsDir(), name)).mtimeMs < 10 * 60_000);
  } catch { return false; }
}

/**
 * What to say when there is no library (用户反馈 B261120-57). 「正在后台下载」 only while the backend really is downloading
 * the full pack (an install without its bundled library, 3319e6258); otherwise the truth, with where it was looked for —
 * on a Mac with a hot update the library is there, the engine was not told where (e6 11-20), and nothing is downloading.
 */
export function libraryMissing() {
  if (packDownloading()) return 'The built-in sound effects library is not on this computer yet: ADu Director is downloading it in the background (about 150 MB, a few minutes). Go on without sound effects for now, or make the sound in code and save it under assets/; ask again later. '
    + '跟用户说一句：「音效库还在后台下载（约 150MB，几分钟），先不加音效，下好了再补」——不要让用户重新安装。';
  const looked = [...bundledCandidates(), join(packsDir(), '<sha256>')];
  return `The built-in sound effects library was not found (looked in: ${looked.join('; ')}). Go on without sound effects, or make the sound in code and save it under assets/. `
    + '跟用户说一句：「这次没找到阿杜导演的内置音效库，先不加音效」，并建议用户用「报告问题」发一份日志。';
}

/* the folders looked in, said once per process when none had the library (the app's log has the engine's stderr) */
let toldMissing = false;

export function libraryDirs() {
  /** @type {{ dir: string, pack: string }[]} */
  const out = [];
  const bundled = bundledCandidates();
  const basic = bundled.find((d) => existsSync(join(d, 'catalog.json')));
  if (basic) out.push({ dir: basic, pack: 'basic' });
  try {
    const packs = packsDir();
    const sha = String(JSON.parse(readFileSync(join(packs, 'installed.json'), 'utf8'))?.sha256 ?? '');
    if (/^[a-f0-9]{64}$/.test(sha) && existsSync(join(packs, sha, 'catalog.json'))) out.push({ dir: join(packs, sha), pack: 'full' });
  } catch { /* the full pack is not installed */ }
  if (!out.length && !toldMissing) {
    toldMissing = true;
    process.stderr.write(`[sfx-library] no built-in sound effects library: looked in ${[...bundled, join(packsDir(), 'installed.json')].join('; ')}`
      + ` (ADUDIR_SFX_BUNDLE_DIR ${process.env.ADUDIR_SFX_BUNDLE_DIR ? 'set' : 'not set'})\n`);
  }
  return out;
}

/**
 * @typedef {{ id: string, file: string, title?: string, title_en?: string, family?: string, category?: string,
 *   subcategory?: string, description?: string, use_for?: string[], avoid_for?: string[], tags?: string[], mood?: string[],
 *   intensity?: string, sync?: { at?: number, meets?: string, how_en?: string }, timing?: { onset?: number, peak?: number },
 *   level?: { lufs?: number, true_peak_dbtp?: number }, duration_sec?: number, ok_under_speech?: boolean, loopable?: boolean, under_voiceover_db?: number,
 *   pairs_with?: string[], pairs_how_en?: Record<string, string>, quality?: number, license?: string, author?: string, source_url?: string, sha256?: string,
 *   pack?: string }} Entry
 * @typedef {Entry & { dir: string, fromPack: string }} Located
 */

/** @type {Located[] | null} */
let cached = null;
/** Every entry of every library folder; an id in the bundled library wins over the same id in the full pack. */
export function entries() {
  if (cached) return cached;
  /** @type {Map<string, Located>} */
  const byId = new Map();
  for (const { dir, pack } of libraryDirs()) {
    let catalog;
    try { catalog = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')); } catch { continue; }
    for (const e of Array.isArray(catalog?.entries) ? catalog.entries : []) {
      if (!e || typeof e.id !== 'string' || typeof e.file !== 'string' || byId.has(e.id)) continue;
      byId.set(e.id, { ...e, dir, fromPack: e.pack || pack });
    }
  }
  return (cached = [...byId.values()]);
}

/**
 * The file of a library sound by its id (inside its library folder), or null: what a page's declared sound plays
 * (adudir-page-sfx.mjs, served as `__film/sfx/<id>`).
 * @param {string} id
 */
export function libraryFile(id) {
  const e = entries().find((x) => x.id === id);
  if (!e) return null;
  const file = resolve(e.dir, e.file);
  return file.startsWith(resolve(e.dir) + sep) && existsSync(file) ? file : null;
}

/** Lower-case words of a query: split on spaces and punctuation; a run of Chinese stays whole. @param {unknown} q */
const wordsOf = (q) => String(q ?? '').toLowerCase().split(/[\s,，、;；/|]+/).map((w) => w.trim()).filter(Boolean);

/**
 * Words that mean the same sound, any of which finds it: an agent asks for a camera shutter or a screenshot, the
 * catalog says shutter and 快门. A synonym counts a little less than the word itself.
 */
const SYNONYMS = [
  ['camera', 'shutter', '相机', '快门', '拍照', '截图', '截屏', 'screenshot', 'snapshot', 'photo', '快照', '定格'],
  ['stamp', 'rubber stamp', '盖章', '印章', '图章', '公章', '戳'],
  ['click', '点击', '按钮', 'button', 'tap', '轻点'],
  ['whoosh', 'swish', '呼啸', '嗖', '甩'],
  ['impact', 'hit', 'thud', 'thump', '撞击', '重击', '砸', '落地'],
  ['typing', 'keyboard', 'type', '打字', '键盘'],
  ['paper', 'document', 'file', 'dossier', '纸', '纸张', '文件', '档案'],
  ['glitch', 'error', '故障', '花屏', '错误'],
  ['riser', 'build', 'rise', '上升', '铺垫', '起势'],
  ['pop', 'appear', '弹出', '冒出', '出现'],
  ['ding', 'chime', 'notification', 'alert', '叮', '提示音', '通知'],
  ['transition', '转场', '切换'],
  ['money', 'cash', 'coin', 'register', '钱', '金币', '收银'],
  ['tick', 'clock', 'timer', 'countdown', '时钟', '滴答', '倒计时'],
  ['boom', 'bass', 'sub', '低音', '轰'],
  ['swish', 'slide', 'swipe', '滑入', '划入', '滑出', '划出', '飞入', '飞出', '掠过'],
  ['shimmer', 'sparkle', 'glint', '闪光', '闪亮', '发光', '高光', '光芒'],
  ['counter', 'count', 'number', '计数', '数字', '跳数', '滚动'],
  ['reveal', '揭示', '揭晓', '亮相', '登场'],
  ['vanish', 'disappear', '消失', '收起', '隐去'],
];
/** The other words for `w`: whole entries of a group, or a group word that contains it (盖章 → 盖章/印章…). @param {string} w */
const synonymsOf = (w) => [...new Set(SYNONYMS.filter((g) => g.includes(w)).flat())].filter((x) => x !== w);

/** How well an entry answers one word (0: not at all): tags and titles most, what it is for next, its description least. */
function wordScore(/** @type {Record<string, string[] | string>} */ f, /** @type {string} */ w, /** @type {string} */ sub) {
  const tags = /** @type {string[]} */ (f.tags), titles = /** @type {string[]} */ (f.titles), kinds = /** @type {string[]} */ (f.kinds);
  const uses = /** @type {string[]} */ (f.uses), description = /** @type {string} */ (f.description);
  let s = 0;
  if (tags.includes(w)) s = 5;
  else if (titles.some((t) => t.includes(w))) s = 4;
  else if (kinds.some((t) => t.includes(w)) || tags.some((t) => t.includes(w))) s = 3;
  else if (uses.some((t) => t.includes(w))) s = 2;
  else if (description.includes(w)) s = 1;
  /* the plain kind first: "whoosh" is a whoosh before it is a reverse whoosh */
  if (s && (sub === w || sub === `${w}s` || sub === `${w}es`)) s += 2;
  return s;
}

/**
 * The words as concepts: words of one synonym group asked together ("camera shutter", "截图 快门") are one concept.
 * @param {string[]} words @returns {string[][]}
 */
function conceptsOf(words) {
  /** @type {string[][]} */
  const out = [];
  for (const w of words) {
    const group = SYNONYMS.find((g) => g.includes(w));
    const same = group && out.find((c) => c.some((x) => group.includes(x)));
    if (same) same.push(w); else out.push([w]);
  }
  return out;
}

/**
 * How well an entry answers the concepts: how many it matches, then how well. A word asked counts wherever it is
 * found; a synonym only in the tags, titles or kind (not in what a sound is for), and a little less.
 * @param {Located} e @param {string[][]} concepts @returns {{ hits: number, score: number }}
 */
function score(e, concepts) {
  const lower = (/** @type {unknown[]} */ xs) => xs.map((t) => String(t ?? '').toLowerCase());
  const f = {
    tags: lower(e.tags ?? []), titles: lower([e.id, e.title, e.title_en]), kinds: lower([e.category, e.subcategory, e.family]),
    uses: lower([...(e.use_for ?? []), ...(e.mood ?? [])]), description: String(e.description ?? '').toLowerCase(),
  };
  const sub = String(e.subcategory ?? '').toLowerCase();
  let hits = 0, total = 0;
  for (const concept of concepts) {
    const direct = Math.max(0, ...concept.map((w) => wordScore(f, w, sub)));
    const viaSynonym = Math.max(0, ...concept.flatMap(synonymsOf).filter((x) => !concept.includes(x)).map((x) => wordScore(f, x, sub)).filter((v) => v >= 3)) - 1;
    const s = Math.max(direct, viaSynonym);
    if (s > 0) { hits++; total += s; }
  }
  return { hits, score: total };
}

/** Where the hit is, in seconds into the file: the catalog's sync point, else its measured peak. @param {Entry} e */
const attackOf = (e) => (Number.isFinite(e.sync?.at) ? e.sync?.at : Number.isFinite(e.timing?.peak) ? e.timing?.peak : undefined);

/** What the agent reads for one candidate. @param {Located} e */
function row(e) {
  return {
    id: e.id,
    title: e.title, titleEn: e.title_en,
    dur: e.duration_sec, attack: attackOf(e), peakDb: e.level?.true_peak_dbtp, lufs: e.level?.lufs,
    kind: [e.category, e.subcategory].filter(Boolean).join('/'),
    intensity: e.intensity,
    useFor: (e.use_for ?? []).slice(0, 3), avoidFor: (e.avoid_for ?? []).slice(0, 2),
    okUnderSpeech: e.ok_under_speech, loopable: e.loopable || undefined,
    pack: e.fromPack, license: e.license,
  };
}

/**
 * Search the library. `query`: words (any language, synonyms count: camera finds a shutter), `mood`: a mood word,
 * `limit`: how many (default 8, at most 50). Entries matching every word come first; when none does, the three closest,
 * marked `near`. No words: the best-rated entries. Copies nothing and spends nothing.
 * @param {{ query?: unknown, mood?: unknown, intensity?: unknown, limit?: unknown, root?: string }} options
 */
export async function search({ query, mood, intensity, limit, root } = {}) {
  const all = entries();
  if (!all.length) throw new Error(libraryMissing());
  const n = limit === undefined || limit === true ? 8 : Number(limit);
  if (!Number.isInteger(n) || n < 1 || n > 50) throw usage('--limit is a whole number from 1 to 50');
  if (intensity !== undefined && !['soft', 'medium', 'hard'].includes(String(intensity))) throw usage('--intensity is soft, medium or hard');
  const words = [...wordsOf(query), ...wordsOf(mood)];
  const pool = all.filter((e) => intensity === undefined || e.intensity === intensity);
  const concepts = conceptsOf(words);
  const scored = pool.map((e) => ({ e, ...(concepts.length ? score(e, concepts) : { hits: 0, score: 1 }) }))
    .sort((a, b) => b.hits - a.hits || b.score - a.score || (b.e.quality ?? 0) - (a.e.quality ?? 0) || a.e.id.localeCompare(b.e.id));
  /* every word matched (or no words): those; else the closest, said as such, so the agent can still choose */
  const exact = scored.filter((x) => (concepts.length ? x.hits === concepts.length : true));
  const near = exact.length ? [] : scored.filter((x) => x.hits > 0);
  const picked = (exact.length ? exact : near).slice(0, exact.length ? n : Math.min(n, 3));
  /* 总负责 11-10 (第五轮 50): a candidate the project already has (the same bytes) says so, and goes last */
  const audio = root ? await projectAudio(root) : [];
  const sameOf = new Map();
  for (const x of audio.length ? picked : []) {
    const file = resolve(x.e.dir, x.e.file);
    if (file.startsWith(resolve(x.e.dir) + sep) && existsSync(file)) { const same = await sameInProject(/** @type {string} */ (root), file, audio); if (same.length) sameOf.set(x.e.id, same); }
  }
  const rows = [...picked.filter((x) => !sameOf.has(x.e.id)), ...picked.filter((x) => sameOf.has(x.e.id))]
    .map((x) => ({ ...row(x.e), ...(exact.length ? {} : { near: `${x.hits}/${concepts.length} words` }), ...(sameOf.has(x.e.id) ? { sameAsProject: sameOf.get(x.e.id) } : {}) }));
  const head = { library: 'sfx', query: words.join(' ') || null, matched: exact.length, of: all.length, free: true, ...(near.length ? { closest: true } : {}) };
  const pickLine = `Copy one into ${FOLDER}/: adu-motion get sfx --library --pick <id> [--out <name>]. dur and attack are seconds in the file: place the clip so its attack lands on the moment (at = moment − attack).`;
  const lines = [
    JSON.stringify(head),
    ...rows.map((r) => JSON.stringify(r)),
    ...(sameOf.size ? [`sameAsProject: 这些和工程里已有的音效是同一个文件，换上去声音不变（${[...sameOf].map(([id, same]) => `${id} = ${same.join('、')}`).join('；')}）。`] : []),
    ...(near.length ? ['No sound matches every word; these are the closest (near: how many words each matched). A sound the library lacks can often be layered from two: an impact on the moment plus a material (paper, wood, metal) touch at the same at.'] : []),
    rows.length ? pickLine
      : 'Nothing matched: try fewer or other words (English tags work best: whoosh, impact, pop, click, riser, shimmer, ui, typing, paper, shutter), or --query without --intensity.',
  ];
  return { rows, lines };
}

/* ── placing: which sound for which moment (EP41 report) ─────────────────── */

/** Pairs of characters in a run of Chinese (数字砸下 → 数字 字砸 砸下), and whole words otherwise. @param {string} text */
const grams = (text) => {
  const out = new Set();
  for (const run of String(text).toLowerCase().match(/[\u4e00-\u9fff]+|[a-z0-9]+/g) ?? []) {
    if (/[a-z0-9]/.test(run)) { out.add(run); continue; }
    if (run.length === 1) out.add(run);
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  }
  return out;
};

/**
 * How well an entry suits a moment described in words (「数字砸下」, "card slides in"): the kinds of sound its words name
 * (SYNONYMS: 砸 is an impact), then how much of the description its uses, tags and title share.
 * @param {Located} e @param {string} action @param {string[][]} concepts
 */
function suits(e, action, concepts) {
  const kind = concepts.length ? score(e, concepts) : { hits: 0, score: 0 };
  const want = grams(action);
  const share = (/** @type {unknown[]} */ list, /** @type {number} */ w) => {
    let n = 0;
    for (const t of list) { const g = grams(String(t ?? '')); for (const x of want) if (g.has(x)) n += w; }
    return n;
  };
  const words = share(e.use_for ?? [], 2) + share(e.tags ?? [], 2) + share([e.title, e.title_en, e.description], 1);
  return { hits: kind.hits, score: kind.score * 2 + words + (e.quality ?? 3) * 0.1 };
}

/**
 * Sounds for moments of the film: for each `{ action, at }` (what happens, and when on the film it happens), the best
 * few with where each starts (`start` = at − its attack, so its hit lands on the moment), why it suits, what to avoid
 * and what pairs with it. Moments one after another rotate a family's variants (the same whoosh twice in a row is
 * heard as a loop). Copies nothing.
 * @param {{ cues: { action: string, at?: number, intensity?: string }[], count?: number }} o
 */
export function suggest({ cues, count = 3 }) {
  const all = entries();
  if (!all.length) throw new Error(libraryMissing());
  /** @type {Map<string, number>} how often each family was suggested first, for the rotation */
  const used = new Map();
  return cues.map((cue) => {
    const action = String(cue.action ?? '').trim();
    if (!action) throw usage('each moment says what happens, e.g. --for "数字砸下"');
    const concepts = conceptsOf([...new Set(SYNONYMS.filter((g) => g.some((w) => action.toLowerCase().includes(w))).map((g) => g[0]))]);
    const pool = all.filter((e) => !cue.intensity || e.intensity === cue.intensity);
    const ranked = pool.map((e) => ({ e, ...suits(e, action, concepts) }))
      .filter((x) => x.score >= 1)
      .sort((a, b) => b.hits - a.hits || b.score - a.score || a.e.id.localeCompare(b.e.id));
    /* one per family, the family's variant least used so far first */
    /** @type {Located[]} */
    const picks = [];
    const families = new Set();
    for (const { e } of ranked) {
      const fam = e.family || e.id;
      if (families.has(fam)) continue;
      families.add(fam);
      /* its variants: the same family, suiting the moment about as well (not another kind of sound that shares a family name) */
      const best = ranked.find((x) => (x.e.family || x.e.id) === fam);
      const variants = ranked.filter((x) => (x.e.family || x.e.id) === fam && x.hits === best?.hits && x.e.intensity === best?.e.intensity && x.score >= (best?.score ?? 0) * 0.9).map((x) => x.e);
      const turn = used.get(fam) ?? 0;
      picks.push(variants[turn % variants.length]);
      if (picks.length >= count) break;
    }
    if (picks[0]) used.set(picks[0].family || picks[0].id, (used.get(picks[0].family || picks[0].id) ?? 0) + 1);
    const at = Number(cue.at);
    return {
      action, ...(Number.isFinite(at) ? { at } : {}),
      sounds: picks.map((e) => {
        const attack = attackOf(e) ?? 0;
        const why = (e.use_for ?? []).find((u) => [...grams(action)].some((g) => grams(u).has(g))) ?? e.use_for?.[0];
        return {
          id: e.id, title: e.title, ...(Number.isFinite(at) ? { start: Math.max(0, Math.round((at - attack) * 1000) / 1000) } : {}),
          attack, dur: e.duration_sec, intensity: e.intensity, ...(why ? { why } : {}), avoid: (e.avoid_for ?? []).slice(0, 2),
          okUnderSpeech: e.ok_under_speech, ...(e.under_voiceover_db != null ? { underVoiceoverDb: e.under_voiceover_db } : {}),
          ...(e.sync?.how_en ? { place: e.sync.how_en } : {}),
          ...(e.pairs_with?.length ? { pairsWith: e.pairs_with.slice(0, 2).map((k) => ({ with: k, ...(e.pairs_how_en?.[k] ? { how: e.pairs_how_en[k] } : {}) })) } : {}),
        };
      }),
    };
  });
}

/** The sha256 of a file, hex. @param {string} file */
async function sha256(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

const AUDIO = /\.(?:wav|flac|mp3|ogg|m4a|aac|opus)$/i;
/** The project's sound files (outside its engine folder and hidden ones) with their sizes. @param {string} root */
async function projectAudio(root) {
  /** @type {{ path: string, size: number }[]} */
  const found = [];
  /** @param {string} rel */
  const walk = async (rel) => {
    for (const d of await readdir(join(root, rel), { withFileTypes: true }).catch(() => [])) {
      if (d.name.startsWith('.') || d.name === 'node_modules') continue;
      const r = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) await walk(r);
      else if (d.isFile() && AUDIO.test(d.name)) found.push({ path: r, size: (await stat(join(root, r))).size });
    }
  };
  await walk('');
  return found;
}

/**
 * 总负责 11-10 (第五轮 50): the project's sound files with the very bytes of `file` (sizes first; only an equal size is
 * hashed): a library sound the same as one already placed changes nothing when it replaces it.
 * @param {string} root @param {string} file @param {{ path: string, size: number }[]} [audio] @param {string[]} [skip] project paths left out
 */
async function sameInProject(root, file, audio, skip = []) {
  const size = (await stat(file)).size;
  const peers = (audio ?? await projectAudio(root)).filter((a) => a.size === size && !skip.includes(a.path));
  if (!peers.length) return [];
  const digest = await sha256(file);
  const same = [];
  for (const a of peers) if (await sha256(join(root, a.path)) === digest) same.push(a.path);
  return same;
}
/** What the agent reads when a sound is one the project already has. @param {string[]} same */
const sameLine = (same) => `⚠ 和工程里已有的 ${same.join('、')} 是同一个文件（内容完全一样）：拿它去替换这些，声音不会有任何变化。要换声音，换一个别的 id。`;

/**
 * Copy one entry into the project's assets/audio/sfx/ under `out` (a plain name; the extension is the file's own),
 * else its id. A file already there with the same bytes is reused; different bytes there keep theirs, and the copy
 * takes the next free name (-2, -3…).
 * @param {{ id?: unknown, root?: string, out?: unknown, say?: (line: string) => void }} options
 */
export async function pick({ id, root, out }) {
  if (typeof id !== 'string' || !id) throw usage('--pick names an id from the search, e.g. --pick sk-whoosh-fast-hard');
  if (!root) throw usage('Not in a project: run this in the project folder (`adu-motion open` makes one).');
  const e = entries().find((x) => x.id === id);
  if (!e) throw usage(`There is no sound ${id} in the library: search first, e.g. adu-motion get sfx --library --query whoosh`);
  const source = resolve(e.dir, e.file);
  if (!source.startsWith(resolve(e.dir) + sep) || !existsSync(source)) throw new Error(`The library's file for ${id} is missing (${e.file}). Reinstall ADu Director or pick another.`);
  const digest = await sha256(source);
  if (out !== undefined && (typeof out !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,63}$/u.test(out) || out.includes('..'))) {
    throw usage('--out is a plain file name without folders, e.g. --out whoosh-intro');
  }
  const ext = extname(e.file).toLowerCase();
  const base = (typeof out === 'string' ? out.replace(/\.[a-z0-9]{2,5}$/i, '') : e.id);
  const folder = join(root, ...FOLDER.split('/'));
  await mkdir(folder, { recursive: true });
  let target = '', reused = false;
  for (let i = 1; i < 1000; i++) {
    const candidate = join(folder, `${base}${i === 1 ? '' : `-${i}`}${ext}`);
    const there = await stat(candidate).catch(() => null);
    if (!there) { target = candidate; break; }
    if (there.isFile() && await sha256(candidate) === digest) { target = candidate; reused = true; break; }
  }
  if (!target) throw new Error(`Too many files named ${base} in ${FOLDER}/: name it with --out.`);
  const src = relative(root, target).split(sep).join('/');
  const same = await sameInProject(root, source, undefined, [src]);
  if (!reused) await copyFile(source, target);
  const receipt = {
    src, dur: e.duration_sec, attack: attackOf(e), peakDb: e.level?.true_peak_dbtp, lufs: e.level?.lufs,
    id: e.id, title: e.title, titleEn: e.title_en, okUnderSpeech: e.ok_under_speech,
    ...(Number.isFinite(e.under_voiceover_db) ? { underVoiceoverDb: e.under_voiceover_db } : {}),
    pairsWith: e.pairs_with, license: e.license, author: e.author, source: e.source_url,
    note: reused ? 'already in the project: reused' : `copied from the built-in library (${e.fromPack}); free`,
    ...(same.length ? { sameAs: same } : {}),
  };
  return { files: [src], lines: [JSON.stringify(receipt, null, 2), ...(same.length ? [sameLine(same)] : [])] };
}
