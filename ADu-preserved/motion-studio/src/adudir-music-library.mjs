// @ts-check
/**
 * ADuDir: `adu-motion get music --library`: music to cut to, found on this computer: free, offline, no Studio and no
 * provider (the dispatch is studio/client.mjs libraryGet, shared with the sound effects library).
 *
 * Two kinds of music:
 *  - the built-in library the app keeps (<the person's ADu Director data>/bgm-library: catalog.json with each track's
 *    moods, style, length and license, and the files the app downloaded);
 *  - the person's own folders of music (`--add-folder <dir>` remembers one in bgm-library/folders.json; `--folder <dir>`
 *    searches one once; ADUDIR_MUSIC_FOLDERS too). Their tracks are measured on first use (tempo, loudness, sections:
 *    adudir-beats.mjs) and the measure kept in bgm-library/analysis/.
 *
 * search ranks by the words asked for (titles, styles, moods; Chinese mood words understood), `--mood`, `--intensity`
 * (soft | medium | hard) and `--bpm` (93, or 88-100); pick copies one into assets/audio/music/ with its beat grid beside
 * it (<name>.beats.json, as `adu-motion beats` writes it) and says how to place it.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { Agent, EnvHttpProxyAgent, fetch as proxiedFetch } from 'undici';
import { analyzeBeats, BEATS_VERSION, beatsSummary } from './adudir-beats.mjs';
import { systemProxyVariables } from '../desktop/system-proxy.mjs';

export const FOLDER = 'assets/audio/music';
const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.opus', '.aif', '.aiff']);
/** How many of the person's tracks one search measures for the first time (each takes a second or two). */
const MEASURE_AT_ONCE = 24;

/** A usage mistake: the CLI exits 2. @param {string} message */
const usage = (message) => Object.assign(new Error(message), { code: 2 });

/** Where the person's ADu Director data lives (Electron's userData). */
function userData() {
  if (process.env.ADUDIR_USER_DATA) return process.env.ADUDIR_USER_DATA;
  /* ADuDir (02 走查 11-12): the app gives its commands its data folder as ADUDIR_APP_DATA_DIR (studio-service.ts); 阿杜's
     tools run with their own HOME and without ADUDIR_USER_DATA, so the library under the home folder was never theirs */
  if (process.env.ADUDIR_APP_DATA_DIR) return process.env.ADUDIR_APP_DATA_DIR;
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'ADuDir');
  if (process.platform === 'win32') return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'ADuDir');
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'ADuDir');
}
const libraryDir = () => join(userData(), 'bgm-library');
/** ADuDir (用户 11-12): the app's music categories (its backend puts categories.json beside the library): 「流行 Vlog」 is
 * `vlog-pop`, popular vlog background music — melodic, bright, light; no cheap electronic loops. */
export const VLOG_POP = 'vlog-pop';
/** @returns {Map<string, string[]>} entry id → its categories */
function categoriesOf() {
  /** @type {Map<string, string[]>} */
  const out = new Map();
  try {
    const data = JSON.parse(readFileSync(join(libraryDir(), 'categories.json'), 'utf8'));
    for (const [name, value] of Object.entries(data?.categories ?? {})) for (const id of Array.isArray(value?.ids) ? value.ids : []) out.set(String(id), [...(out.get(String(id)) ?? []), name]);
  } catch { /* none installed */ }
  return out;
}

/** Mood words, Chinese and English, to the tags the catalog uses. */
const MOODS = /** @type {Record<string, string[]>} */ ({
  calm: ['平静', '舒缓', '安静', '放松', '轻柔', '治愈', '柔和', '慢', 'calm', 'peaceful', 'relaxing', 'gentle', 'soft', 'chill', 'ambient', 'lofi', 'lo-fi'],
  happy: ['欢快', '快乐', '开心', '阳光', '轻快', '俏皮', '可爱', 'happy', 'upbeat', 'cheerful', 'bright', 'playful', 'fun', 'joyful'],
  epic: ['史诗', '激昂', '宏大', '热血', '高燃', '大气', 'epic', 'dramatic', 'powerful', 'heroic', 'cinematic', 'triumphant'],
  tense: ['紧张', '悬疑', '神秘', '暗黑', '刺激', 'tense', 'suspense', 'suspenseful', 'mysterious', 'dark', 'thriller'],
  sad: ['伤感', '忧郁', '悲伤', '感伤', 'sad', 'melancholic', 'melancholy', 'emotional'],
  tech: ['科技', '电子', '未来', '赛博', '数码', 'electronic', 'tech', 'futuristic', 'synth', 'edm', 'house', 'deep house', 'techno'],
  warm: ['温暖', '温馨', '浪漫', '感动', 'warm', 'romantic', 'intimate', 'tender', 'heartfelt'],
  energetic: ['动感', '活力', '燃', '节奏感', '卡点', '快节奏', 'energetic', 'driving', 'intense', 'groovy', 'dance', 'rock'],
  thoughtful: ['思考', '沉思', '深沉', '叙事', 'thoughtful', 'contemplative', 'reflective', 'inspiring', 'motivational', 'corporate'],
});
const SOFT = new Set(['calm', 'sad', 'thoughtful', 'warm']), HARD = new Set(['epic', 'energetic', 'tense']);

/** The mood families a word belongs to (several when it is several). @param {string} word */
function familiesOf(word) {
  const w = word.toLowerCase();
  return Object.entries(MOODS).filter(([, words]) => words.some((x) => x === w || (x.length > 1 && w.includes(x)) || (w.length > 2 && x.includes(w)))).map(([k]) => k);
}

/** Commercial use without strings: public domain, CC0, CC BY (credit only; not NC, ND, or SA, which would put the video
 * itself under the song's license), Pixabay's. @param {string} license */
const commercial = (license) => /cc0|public domain|pixabay|^cc[- ]by(\s*\d(\.\d)?)?$/i.test(String(license ?? '').trim());

/**
 * @typedef {{ id: string, title: string, file: string, dur: number | null, moods: string[], style: string,
 *   license: string, source: 'built-in' | 'mine', bpm?: number | null, db?: number | null, sections?: number,
 *   remote?: string | null }} Track `remote`: the built-in track is not on this computer yet; fetched from there when picked
 */

/** The built-in library's tracks: those whose files are here, and (66 11-14: the panel lists them, so 阿杜 does too) those
 *  it fetches when one is picked. @returns {Track[]} */
function builtIn() {
  const dir = libraryDir(), file = join(dir, 'catalog.json');
  if (!existsSync(file)) return [];
  let catalog;
  try { catalog = JSON.parse(readFileSync(file, 'utf8')); } catch { return []; }
  const entries = Array.isArray(catalog?.entries) ? catalog.entries : [];
  const categories = categoriesOf();
  return entries.flatMap((/** @type {any} */ e) => {
    const name = String(e.filename || `${e.id}${extname(String(e.remote_url ?? '').split('?')[0]) || '.mp3'}`);
    const path = join(dir, basename(name));
    const here = Boolean(e.filename) && existsSync(path);
    /* https only (a local server for tests and a development library) */
    const remote = !here && /^(https:\/\/|http:\/\/127\.0\.0\.1[:/])/.test(String(e.remote_url ?? '')) ? String(e.remote_url) : null;
    if (!here && !remote) return [];
    return [{ id: String(e.id), title: String(e.title ?? e.filename), file: path, dur: Number(e.duration_sec) || null,
      moods: [...(categories.get(String(e.id)) ?? []), ...(Array.isArray(e.mood_tags) ? e.mood_tags.map(String) : [])], style: String(e.style ?? ''), license: String(e.license ?? ''),
      source: /** @type {const} */ ('built-in'), bpm: Number(e.bpm) || null, remote }];
  });
}

/** The person's music folders: remembered, from the environment, and any asked for once. @param {string[]} once */
export function musicFolders(once = []) {
  const remembered = (() => { try { return JSON.parse(readFileSync(join(libraryDir(), 'folders.json'), 'utf8')).folders ?? []; } catch { return []; } })();
  const env = (process.env.ADUDIR_MUSIC_FOLDERS ?? '').split(delimiter).filter(Boolean);
  return [...new Set([...remembered, ...env, ...once].map((f) => resolve(String(f))))];
}

/** Remember a folder of music for later searches. @param {string} folder */
export function addFolder(folder) {
  const dir = resolve(folder);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw usage(`${folder}: no such folder`);
  const list = musicFolders();
  mkdirSync(libraryDir(), { recursive: true });
  writeFileSync(join(libraryDir(), 'folders.json'), JSON.stringify({ folders: [...new Set([...list.filter((f) => !(process.env.ADUDIR_MUSIC_FOLDERS ?? '').split(delimiter).includes(f)), dir])] }, null, 1) + '\n');
  return dir;
}

/** The audio files of a folder, three levels deep. @param {string} dir @returns {string[]} */
function audioIn(dir, depth = 3) {
  /** @type {string[]} */
  const out = [];
  let names = [];
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of names) {
    if (e.name.startsWith('.')) continue;
    const path = join(dir, e.name);
    if (e.isDirectory() && depth > 0) out.push(...audioIn(path, depth - 1));
    else if (e.isFile() && AUDIO.has(extname(e.name).toLowerCase())) out.push(path);
  }
  return out;
}

/** A file's identity for the measures kept: its path, size and time. @param {string} file */
const identity = (file) => { const s = statSync(file); return createHash('sha1').update(`${file}\0${s.size}\0${Math.round(s.mtimeMs)}`).digest('hex').slice(0, 16); };

/** The person's own tracks, with their measures where they are kept. @param {string[]} folders @returns {Track[]} */
/** ADuDir (EP41 delivery report): every track this machine's library has, the person's and the built-in ones, with
 * its license: what a film's music is matched against. */
export function libraryTracks() { return [...mine(musicFolders()), ...builtIn()]; }

function mine(/** @type {string[]} */ folders) {
  return folders.flatMap((/** @type {string} */ dir) => audioIn(dir)).map((/** @type {string} */ file) => {
    const id = `my-${createHash('sha1').update(file).digest('hex').slice(0, 10)}`;
    const measured = readMeasure(file);
    const title = basename(file, extname(file));
    return { id, title, file, dur: measured?.duration ?? null, moods: [], style: '', license: '自有（你自己的曲库，授权由你负责）',
      source: /** @type {const} */ ('mine'), ...(measured ? { bpm: measured.bpm, db: measured.db, sections: measured.sections } : {}) };
  });
}

/** @param {string} file @returns {{ duration: number, bpm: number | null, db: number | null, sections: number } | null} */
function readMeasure(file) {
  try {
    const m = JSON.parse(readFileSync(join(libraryDir(), 'analysis', `${identity(file)}.json`), 'utf8'));
    return m?.v === BEATS_VERSION ? m : null;
  } catch { return null; }
}

/** Measure a track (tempo, overall level, sections) and keep it. @param {string} file */
async function measure(file) {
  const r = /** @type {any} */ (await analyzeBeats(file));
  const loud = r.bars.length ? Math.max(...r.bars.map((/** @type {any} */ b) => b.db)) : null;
  const m = { v: BEATS_VERSION, duration: r.duration, bpm: r.bpm, db: loud, sections: r.sections.length };
  mkdirSync(join(libraryDir(), 'analysis'), { recursive: true });
  writeFileSync(join(libraryDir(), 'analysis', `${identity(file)}.json`), JSON.stringify(m) + '\n');
  return m;
}

/** "93" (±4) or "88-100". @param {unknown} v @returns {[number, number] | null} */
function bpmRange(v) {
  if (v === undefined || v === true) return null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:[-–~]\s*(\d+(?:\.\d+)?))?\s*$/.exec(String(v));
  if (!m) throw usage(`--bpm takes a tempo (93) or a range (88-100), not ${v}`);
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : null;
  return b === null ? [a - 4, a + 4] : [Math.min(a, b), Math.max(a, b)];
}

const fmtDur = (/** @type {number | null | undefined} */ s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '?');

/** ADuDir (02 走查 11-12): what a search says when there is no music at all here — the assistant's tool reads it to have
 * the app put its built-in library in (music_seed), then searches again. */
export const LIBRARY_EMPTY = 'no music here yet';
/**
 * Search the music on this computer. `folder`: a folder to search this once; `addFolder`: remember one first.
 * @param {{ query?: string, mood?: unknown, intensity?: unknown, limit?: unknown, bpm?: unknown, root?: string, folder?: unknown, addFolder?: unknown, category?: unknown, say?: (line: string) => void }} o
 */
export async function search({ query, mood, intensity, limit, bpm, folder, addFolder: add, category, say }) {
  const lines = [];
  if (add !== undefined) {
    if (add === true) throw usage('--add-folder names a folder of music');
    lines.push(`remembered ${addFolder(String(add))}: searched from now on`);
  }
  if (folder === true) throw usage('--folder names a folder of music');
  const n = limit === undefined ? 12 : Number(limit);
  if (!Number.isInteger(n) || n < 1 || n > 100) throw usage(`--limit is a whole number from 1 to 100, not ${limit}`);
  if (intensity !== undefined && !['soft', 'medium', 'hard'].includes(String(intensity))) throw usage('--intensity is soft, medium or hard');
  const range = bpmRange(bpm);
  const folders = musicFolders(folder !== undefined ? [String(folder)] : []);
  /* the catalog lists a few tracks twice under two ids: one of each title */
  const seen = new Set();
  const tracks = /** @type {Track[]} */ ([...mine(folders), ...builtIn()]).filter((t) => { const k = `${t.source}\0${t.title.toLowerCase()}`; if (seen.has(k)) return false; seen.add(k); return true; });
  if (category === true) throw usage('--category names a category: vlog-pop');
  if (category !== undefined && !tracks.length) {
    return { rows: [], lines: [...lines, `${LIBRARY_EMPTY}: the app puts its built-in library here when it is first used; add your own with --add-folder <folder>`] };
  }
  if (category !== undefined) {
    const inIt = tracks.filter((t) => t.moods.includes(String(category)));
    if (!inIt.length) return { rows: [], lines: [...lines, `no track in category ${category} yet (${tracks.length} tracks in the library): search without --category`] };
    tracks.splice(0, tracks.length, ...inIt);
  }
  if (!tracks.length) {
    return { rows: [], lines: [...lines, `${LIBRARY_EMPTY}: the app puts its built-in library here when it is first used; add your own with --add-folder <folder>`] };
  }
  /* words: each to its mood families, and as text for titles and styles */
  const words = String(query ?? '').split(/[\s,，、]+/).filter(Boolean);
  const wanted = new Set([...words, ...(mood !== undefined && mood !== true ? [String(mood)] : [])].flatMap(familiesOf));
  const scoreOf = (/** @type {Track} */ t) => {
    const text = `${t.title} ${t.style} ${basename(t.file)}`.toLowerCase();
    let s = 0;
    for (const w of words) if (text.includes(w.toLowerCase())) s += 3;
    const fams = new Set(t.moods.flatMap(familiesOf));
    for (const f of wanted) if (fams.has(f)) s += 2;
    return s;
  };
  let ranked = tracks.map((t) => ({ t, s: scoreOf(t) }));
  /* the person's own tracks have no mood tags: they stay in (after the matches), with their tempo and level to judge by */
  if (words.length || wanted.size) ranked = ranked.filter((r) => r.s > 0 || r.t.source === 'mine');
  /* the person's own tracks first among equals, then the built-in ones that may be used commercially */
  ranked.sort((a, b) => b.s - a.s || (a.t.source === 'mine' ? -1 : 0) - (b.t.source === 'mine' ? -1 : 0) || Number(commercial(b.t.license)) - Number(commercial(a.t.license)));
  /* tempo and intensity need the measure: the person's tracks are measured when needed (a few at a time) */
  const needMeasure = range !== null || intensity !== undefined;
  let measured = 0;
  const shown = [];
  for (const { t } of ranked) {
    if (shown.length >= n) break;
    if (t.source === 'mine' && t.bpm === undefined && (needMeasure || shown.length < n) && measured < MEASURE_AT_ONCE) {
      say?.(`measuring ${t.title}…`);
      try { const m = await measure(t.file); Object.assign(t, { dur: m.duration, bpm: m.bpm, db: m.db, sections: m.sections }); measured++; } catch { /* unreadable: listed without its tempo */ }
    }
    if (range && !(t.bpm && ((t.bpm >= range[0] && t.bpm <= range[1]) || (t.bpm * 2 >= range[0] && t.bpm * 2 <= range[1]) || (t.bpm / 2 >= range[0] && t.bpm / 2 <= range[1])))) continue;
    if (intensity !== undefined) {
      const fams = new Set(t.moods.flatMap(familiesOf));
      const level = t.db != null ? (t.db > -11 ? 'hard' : t.db < -16 ? 'soft' : 'medium') : [...fams].some((f) => HARD.has(f)) ? 'hard' : [...fams].some((f) => SOFT.has(f)) ? 'soft' : 'medium';
      if (level !== intensity) continue;
    }
    shown.push(t);
  }
  const head = `${shown.length} of ${tracks.length} tracks (${tracks.filter((t) => t.source === 'mine').length} yours in ${folders.length} folder${folders.length === 1 ? '' : 's'}, ${tracks.filter((t) => t.source === 'built-in').length} built in)`;
  return {
    rows: shown,
    lines: [...lines, head, ...shown.map((t) => [
      t.id.padEnd(17), fmtDur(t.dur).padStart(5), (t.bpm ? `${Math.round(t.bpm)} BPM` : '').padStart(8),
      ` ${t.title}`, t.moods.length || t.style ? ` · ${[t.style, ...t.moods.slice(0, 4)].filter(Boolean).join(', ')}` : '',
      ` · ${t.source === 'mine' ? 'yours' : commercial(t.license) ? `${t.license}, commercial use ok` : `${t.license}, not for commercial use`}`,
      t.remote ? ' · downloaded when picked' : '',
    ].join('')),
    ...(shown.length ? ['', 'adu-motion get music --library --pick <id> [--out <name>]   copies one into assets/audio/music/ with its beat grid'] : [])],
  };
}

/** 总指挥 11-16 (曲库每首 2–3 MB 下了 150 秒还没完): a download is cut only when no bytes came for this long, never for its
 *  total length, so a slow network still finishes. */
export const STALL_MS = 30_000;
/** Our own public media (the library's mirror): straight past the computer's proxy, which must connect within this long,
 *  else through the proxy. Measured on the user's Mac: straight 420–850 KB/s, the proxy (an LA exit) 17–25 KB/s. Only
 *  these hosts; every other address as the computer's settings say. */
const PUBLIC_MEDIA_HOSTS = new Set(['media.openaicut.com']);
export const DIRECT_CONNECT_MS = 5_000;
/** @param {string} url */
export const isPublicMedia = (url) => { try { const u = new URL(url); return u.protocol === 'https:' && PUBLIC_MEDIA_HOSTS.has(u.hostname.toLowerCase()); } catch { return false; } };
/** @type {any} */
let directAgent = null;
/** The ways to try for `url`, in order: ours straight first, then `via` (the proxy) if there is one.
 *  @param {string} url @param {{ fetch: typeof fetch, dispatcher?: any }} via */
export function mediaRoutes(url, via) {
  if (!isPublicMedia(url)) return [via];
  directAgent ??= new Agent({ connect: { timeout: DIRECT_CONNECT_MS } });
  return [{ fetch: /** @type {any} */ (proxiedFetch), dispatcher: directAgent }, ...(via.dispatcher ? [via] : [])];
}

/**
 * The whole body of `url`, by the first of `routes` that answers (a route failing before its answer passes to the next);
 * cut when no bytes came for `stallMs`.
 * @param {string} url @param {{ fetch: typeof fetch, dispatcher?: any }[]} routes @param {{ stallMs?: number }} [o]
 */
export async function downloadWhole(url, routes, { stallMs = STALL_MS } = {}) {
  /** @type {Response | null} */
  let res = null;
  let last = /** @type {unknown} */ (null);
  const ac = new AbortController();
  let timer = setTimeout(() => ac.abort(), stallMs);
  const moved = () => { clearTimeout(timer); timer = setTimeout(() => ac.abort(), stallMs); };
  try {
    for (const via of routes) {
      try {
        res = await via.fetch(url, /** @type {any} */ ({ signal: ac.signal, redirect: 'follow', ...(via.dispatcher ? { dispatcher: via.dispatcher } : {}) }));
        break;
      } catch (e) {
        last = e;
        if (ac.signal.aborted) break;
        moved();
      }
    }
    if (!res) throw ac.signal.aborted ? new Error('timed out') : last;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    moved();
    const parts = [];
    const reader = /** @type {ReadableStreamDefaultReader<Uint8Array>} */ (res.body?.getReader());
    if (!reader) return Buffer.alloc(0);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      moved();
    }
    return Buffer.concat(parts);
  } catch (e) {
    throw ac.signal.aborted ? new Error('timed out') : e;
  } finally { clearTimeout(timer); }
}

/**
 * 阿杜-模板制作 11-14（宣传片实测）: Node's own fetch ignores proxies. On a Mac that reaches foreign sites through one (a
 * system proxy at 127.0.0.1:7890), a song not on the mirror (OpenGameArt, archive.org) timed out after two minutes, three
 * picks in a row. The proxy the environment names, else the system's, carries the download; none: a direct fetch.
 * @param {NodeJS.ProcessEnv} env @param {() => Promise<Record<string, string>>} system @returns {Promise<{ fetch: typeof fetch, dispatcher?: any }>}
 */
export async function songFetcher(env = process.env, system = () => systemProxyVariables()) {
  const named = (/** @type {Record<string, string | undefined>} */ vars) => {
    const get = (/** @type {string} */ k) => Object.entries(vars).find(([key]) => key.toLowerCase() === k)?.[1];
    const https = get('https_proxy') || get('all_proxy') || get('http_proxy'), http = get('http_proxy') || get('all_proxy') || https;
    return https || http ? { httpsProxy: https, httpProxy: http, noProxy: get('no_proxy') || '' } : null;
  };
  const found = named(env) ?? named(await system().catch(() => ({})));
  if (!found) return { fetch: globalThis.fetch };
  return { fetch: /** @type {any} */ (proxiedFetch), dispatcher: new EnvHttpProxyAgent(found) };
}
/** A built-in track not on this computer, fetched into the library (where the app keeps it: its catalog's file name), whole or
 *  not at all. @param {Track} t @param {((line: string) => void) | undefined} say */
async function fetchTrack(t, say) {
  say?.(`downloading ${t.title}…`);
  /* 总负责 11-14: the library's mirror on R2 first (bgm-library/mirror.json, put there by the app), checked by its
     SHA-256; the song's own address after */
  const mirror = (() => { try { return JSON.parse(readFileSync(join(libraryDir(), 'mirror.json'), 'utf8')); } catch { return null; } })();
  const m = mirror?.schema === 'adudir.bgm-mirror/1' && /^https:\/\//.test(String(mirror.base)) ? mirror.files?.[/** @type {string} */ (t.remote)] : null;
  const sources = [...(m?.key && m?.sha256 ? [{ url: `${mirror.base}${m.key}`, sha: String(m.sha256) }] : []), { url: /** @type {string} */ (t.remote), sha: null }];
  let last = /** @type {Error | null} */ (null);
  const via = await songFetcher();
  for (const { url, sha } of sources) {
    try {
      const bytes = await downloadWhole(url, mediaRoutes(url, via));
      if (bytes.length < 1024) throw new Error('too small to be a song');
      if (sha && createHash('sha256').update(bytes).digest('hex') !== sha) throw new Error('the mirror\'s copy does not match');
      mkdirSync(dirname(t.file), { recursive: true });
      const part = `${t.file}.${process.pid}.part`;
      writeFileSync(part, bytes);
      renameSync(part, t.file);
      return;
    } catch (e) {
      last = /** @type {Error} */ (e).name === 'AbortError' ? new Error('timed out') : /** @type {Error} */ (e);
    }
  }
  throw Object.assign(new Error(`${t.title} could not be downloaded (${last?.message}): pick one already here, or try again when online`), { code: 1 });
}

/**
 * 总指挥 11-16 (教程 #910): one built-in track downloaded into the library, nothing copied anywhere. 阿杜's deep production
 * runs its tools with no network but loopback; its pick asks the app (its tool host), which runs this outside: from the
 * library's own sources only (its mirror, the catalog's address for that id), never an address it is handed.
 * @param {{ id?: unknown, say?: (line: string) => void }} o
 */
export async function fetchBuiltIn({ id, say }) {
  if (typeof id !== 'string' || !id) throw usage('--fetch names a built-in track id from a search');
  const t = builtIn().find((x) => x.id === id);
  if (!t) throw usage(`no built-in track ${id} here: search first (adu-motion get music --library --query <words>)`);
  if (existsSync(t.file)) return { fetched: false, lines: [`${t.title} is here already`] };
  if (!t.remote) throw usage(`${t.title} has no source to download it from`);
  await fetchTrack(t, say);
  return { fetched: true, lines: [`downloaded ${t.title} into the library`] };
}

/** A file name from a title: letters, digits and CJK kept, the rest a dash. @param {string} title */
const slug = (title) => title.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60) || 'music';

/**
 * Copy one track into the project with its beat grid. @param {{ id?: string, root?: string, out?: string, say?: (line: string) => void, folder?: unknown }} o
 */
export async function pick({ id, root, out, say, folder }) {
  if (!root) throw usage('not in a project: run it in the project\'s folder (adu-motion open makes one)');
  if (!id) throw usage('--pick names a track id from a search');
  const tracks = /** @type {Track[]} */ ([...mine(musicFolders(folder !== undefined && folder !== true ? [String(folder)] : [])), ...builtIn()]);
  const t = tracks.find((x) => x.id === id);
  if (!t) throw usage(`no track ${id} here: search first (adu-motion get music --library --query <words>)`);
  if (t.remote && !existsSync(t.file)) {
    /* 总指挥 11-16 (Windows W0022: media.openaicut.com and opengameart.org refused by the deep production's egress proxy):
       inside the app's deep production (its tool host named) a track is downloaded by the app alone (music_fetch, the
       music_library tool asks it first); this never reaches out from there */
    if (process.env.ADUDIR_DEEP_HOST && process.env.ADUDIR_DEEP_HOST_TOKEN) throw usage(`${t.title} 还没下载：深度制作里由阿杜导演下载曲子（music_library 的 pick 会先请阿杜导演下载），这里不直接连网`);
    await fetchTrack(t, say);
  }
  const ext = extname(t.file).toLowerCase() || '.mp3';
  const name = out ? slug(basename(String(out), extname(String(out)))) : slug(t.title);
  const dir = join(root, ...FOLDER.split('/'));
  await mkdir(dir, { recursive: true });
  let dest = join(dir, `${name}${ext}`);
  for (let k = 2; existsSync(dest) && statSync(dest).size !== statSync(t.file).size; k++) dest = join(dir, `${name}-${k}${ext}`);
  if (!existsSync(dest)) await copyFile(t.file, dest);
  const rel = relative(root, dest).split(sep).join('/');
  /* its beat grid beside it, as `adu-motion beats` writes it */
  say?.(`measuring its beats…`);
  const { beatsCommand } = await import('./adudir-beats.mjs');
  const beats = await beatsCommand([dest]);
  const grid = (() => { try { return JSON.parse(readFileSync(join(dir, `${basename(dest, ext)}.beats.json`), 'utf8')); } catch { return null; } })();
  const credit = t.source === 'mine' ? 'your own track: its license is yours to mind'
    : commercial(t.license) ? `${t.license}${/by/i.test(t.license) && !/cc0/i.test(t.license) ? ` — credit it: "${t.title}" (${t.license})` : ''}`
    : `${t.license}: not for commercial use; pick another for a monetised video`;
  const entry = grid?.entry ? `#t=${grid.entry}` : '';
  return {
    files: [rel],
    lines: [
      `→ ${rel}  ${fmtDur(t.dur ?? grid?.duration)} · ${credit}`,
      ...(beats.code === 0 ? beats.lines : [`(its beats could not be measured: ${beats.lines.join(' ')})`]),
      `place it:  <audio id="music" src="${rel}${entry}" volume="0.5"></audio>   (${entry ? `from where it comes in, ${grid.entry}s; ` : ''}duck it under the voice: data-adudir-duck, see adu-motion duck --help)`,
    ],
  };
}
