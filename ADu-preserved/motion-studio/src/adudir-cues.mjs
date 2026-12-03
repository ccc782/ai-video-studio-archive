// ADuDir (EP41 P1): the film's cues, named moments a page times itself to, kept beside composition.html in cues.json:
//
//   { "v": 1, "cues": [
//     { "name": "burst",  "word": "偷偷", "clip": "vo-o8" },             a word of a voice clip (its .vtt, word by word)
//     { "name": "drop",   "bar": 76, "beat": 1, "clip": "music-3" },     a bar (and beat) of a music clip (its .beats.json)
//     { "name": "sting",  "clip": "sfx-sting", "edge": "start" },        where a clip starts (or "end")
//     { "name": "logo",   "at": 101.2 }                                  a film second, set by hand (dragged)
//   ] }
//
// Each may add `offset` (seconds after the anchor) and `n` (the nth time the word is said in the part the clip plays). `at` is where it
// was last worked out (film seconds): a cue whose anchor cannot be found any more stays there. `said` is the clip's
// words when the cue was confirmed: when they change (the line was rewritten), the cue is to be checked again — it still
// follows the word if the word is there.
//
// A cue anchored to a clip is worked out in that clip's own seconds (the word in its file, the bar in its music), and
// put on the film where the clip plays now (cueFilmTime): a clip moved, trimmed or retimed takes its cues with it.
// A page reads them, in its own seconds, with `filmHost.cue(name)` (timeline.mjs). Pure but for readCueFacts (files).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { retimeMoment } from './adudir-retime.mjs';
import { captionBase } from './adudir-media-captions.mjs';
import { cueFilmTime, cueRound, rowPlace } from './adudir-cues-time.mjs';

export { cueFilmTime, cueRound, rowPlace };

export const CUES_FILE = 'cues.json';
const NAME = /^[A-Za-z_][\w-]{0,63}$/;
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const KEYS = new Set(['name', 'word', 'n', 'clip', 'bar', 'beat', 'edge', 'at', 'offset', 'said', 'note']);

/** A cue checked: one anchor (word + clip, bar + clip, clip + edge, or at alone). Throws in the person's words. */
export function checkCue(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error('线索要写成 {name, …}');
  const extra = Object.keys(c).filter((k) => !KEYS.has(k));
  if (extra.length) throw new Error(`线索 ${c.name ?? '?'} 不认识 ${extra.join('、')}`);
  if (typeof c.name !== 'string' || !NAME.test(c.name)) throw new Error(`线索名要是字母开头的英文名（字母、数字、_、-，最多 64 个）：${JSON.stringify(c.name)}`);
  const kinds = [c.word !== undefined && 'word', c.bar !== undefined && 'bar', c.edge !== undefined && 'edge'].filter(Boolean);
  if (kinds.length > 1) throw new Error(`线索 ${c.name} 只能有一种锚点（word / bar / edge）`);
  if (kinds.length && typeof c.clip !== 'string') throw new Error(`线索 ${c.name} 的 ${kinds[0]} 需要 clip（片段 id）`);
  if (!kinds.length && c.clip !== undefined) throw new Error(`线索 ${c.name}：有 clip 时还要说锚在哪（word / bar / edge）`);
  if (c.word !== undefined && (typeof c.word !== 'string' || !c.word.trim() || c.word.length > 40)) throw new Error(`线索 ${c.name} 的 word 是这句里的一个词（1–40 字）`);
  if (c.n !== undefined && !(Number.isInteger(c.n) && c.n >= 1 && c.n <= 50)) throw new Error(`线索 ${c.name} 的 n 是第几次说到这个词（1–50）`);
  if (c.bar !== undefined && !(Number.isInteger(c.bar) && c.bar >= 1 && c.bar <= 10000)) throw new Error(`线索 ${c.name} 的 bar 是第几小节（从 1 数）`);
  if (c.beat !== undefined && !(Number.isInteger(c.beat) && c.beat >= 1 && c.beat <= 16)) throw new Error(`线索 ${c.name} 的 beat 是小节里第几拍（从 1 数）`);
  if (c.edge !== undefined && c.edge !== 'start' && c.edge !== 'end') throw new Error(`线索 ${c.name} 的 edge 是 start 或 end`);
  if (c.at !== undefined && !(finite(c.at) && c.at >= 0 && c.at <= 86400)) throw new Error(`线索 ${c.name} 的 at 是全片秒数`);
  if (!kinds.length && c.at === undefined) throw new Error(`线索 ${c.name} 要么锚在片段上（word / bar / edge + clip），要么给 at`);
  if (c.offset !== undefined && !(finite(c.offset) && Math.abs(c.offset) <= 600)) throw new Error(`线索 ${c.name} 的 offset 是秒数（±600）`);
  if (c.said !== undefined && typeof c.said !== 'string') throw new Error(`线索 ${c.name} 的 said 是那句的原文`);
  return c;
}

/** cues.json read and checked; names are one each. */
export function parseCues(text) {
  let v;
  try { v = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error(`${CUES_FILE} 不是有效 JSON`); }
  if (!v || v.v !== 1 || !Array.isArray(v.cues)) throw new Error(`${CUES_FILE} 要写成 {"v":1,"cues":[…]}`);
  const seen = new Set();
  for (const c of v.cues) {
    checkCue(c);
    if (seen.has(c.name)) throw new Error(`线索 ${c.name} 写了两次`);
    seen.add(c.name);
  }
  return v;
}

const stamp = (s) => { const m = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(s.trim()); return m ? (Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) : NaN; };

/**
 * A voice clip's words from its .vtt (as MotionGit's TTS writes them, a time before each word: `先<00:00:00.216>自`),
 * each character with the second (in the file) it is said at. Spaces are left out: a phrase is found without them.
 * Punctuation carries `p: true` (it is not said; it goes with the word before it).
 * @param {string} vtt @returns {{ c: string, at: number, p?: true }[]}
 */
export function vttChars(vtt) {
  const out = [];
  const blocks = vtt.replace(/\r/g, '').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    let at = stamp(lines[i].split('-->')[0]);
    const text = lines.slice(i + 1).join('\n');
    for (const part of text.split(/(<[^>]+>)/)) {
      if (!part) continue;
      if (part.startsWith('<')) { const t = stamp(part.slice(1, -1)); if (Number.isFinite(t)) at = t; continue; }
      for (const ch of part) if (!/\s/.test(ch)) out.push(/[\p{P}\p{S}]/u.test(ch) ? { c: ch, at, p: true } : { c: ch, at });
    }
  }
  return out;
}

/**
 * Where `word` is said (the nth time) among a clip's characters: its first said character's second, or null. With
 * `range` ([from, to] seconds of the file), only the times it is said there count: the part of the recording the clip
 * plays (总负责 11-14, 对比窗口 #26: the first 「先说」 of the whole recording was a retake another clip plays).
 */
export function wordAt(chars, word, n = 1, range = null) {
  const text = chars.map((x) => x.c).join(''), want = word.replace(/\s+/g, '');
  if (!want) return null;
  let k = 0;
  for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + 1)) {
    let at = chars[chars.length - 1].at;
    for (let j = i; j < chars.length; j++) if (!chars[j].p) { at = chars[j].at; break; }
    if (range && !(at >= range[0] - 1e-6 && at <= range[1] + 1e-6)) continue;
    if (++k === n) return at;
  }
  return null;
}

/** Where bar `bar` (beat `beat`) of a music file is, in its own seconds (its .beats.json, adudir-beats.mjs), or null. */
export function barAt(beats, bar, beat = 1) {
  const b = beats?.bars?.find((x) => x.n === bar);
  if (!b) return null;
  if (beat === 1) return b.at;
  const inBar = (beats.beats ?? []).filter((t) => t >= b.at - 1e-6 && t < b.end - 1e-6);
  return inBar[beat - 1] ?? null;
}

/**
 * Each cue as a fact the film can place: `source` (seconds in its clip's file) or `edge`, with its clip; or `at` alone
 * (a fixed film second); `status` ok / check (its line was rewritten since it was confirmed) / lost (its anchor is not
 * there: it stays at its last `at`), and why. `rows` are the film's clips by id (film-doc rows: src, at, time, speed).
 * @param {{ cues: any[] }} file @param {Map<string, any>} rows @param {(src: string) => string | null} read a clip's
 * companion file as text (its .vtt, its .beats.json), relative to the film's folder; null when it is not there
 */
export function cueFacts(file, rows, read) {
  const vtts = new Map(), beatsOf = new Map();
  /* a reference folder's file: its transcript is in assets/ref-captions/ (23 11-14 #9) */
  const base = (src) => captionBase(String(src).replace(/^\//, '').replace(/#.*$/, '')).replace(/\.[^./]+$/, '');
  return file.cues.map((c) => {
    const fact = { name: c.name, offset: c.offset ?? 0, ...(c.at !== undefined ? { at: c.at } : {}) };
    const lost = (why) => ({ ...fact, status: 'lost', why });
    if (c.word === undefined && c.bar === undefined && c.edge === undefined) return { ...fact, status: 'ok' };
    const row = rows.get(c.clip);
    if (!row) return lost(`片段 ${c.clip} 不在时间线上`);
    if (c.edge !== undefined) return { ...fact, clip: c.clip, edge: c.edge, status: 'ok' };
    if (c.word !== undefined) {
      const key = base(row.src);
      if (!vtts.has(key)) { const text = read(`${key}.vtt`); vtts.set(key, text == null ? null : vttChars(text)); }
      const chars = vtts.get(key);
      if (!chars) return lost(`${c.clip} 没有逐字时间（${key}.vtt）`);
      const said = chars.map((x) => x.c).join('');
      /* counted in the part of the recording the clip plays; `n`: the nth time there */
      const place = rowPlace(row), range = [place.from, Number.isFinite(place.length) ? place.from + place.length * place.speed : Infinity];
      let source = wordAt(chars, c.word, c.n ?? 1, range);
      /* a cue set before (n counted in the whole recording) and still where it was: kept there */
      const whole = c.n > 1 ? wordAt(chars, c.word, c.n) : null;
      if (whole != null && whole !== source && c.at !== undefined && whole >= range[0] - 1e-6 && whole <= range[1] + 1e-6) {
        const film = (x) => (x == null ? Infinity : place.at + (x - place.from) / place.speed);
        if (Math.abs(film(whole) - c.at) < 0.05 && !(Math.abs(film(source) - c.at) < 0.05)) source = whole;
      }
      if (source == null) {
        const elsewhere = wordAt(chars, c.word, 1);
        return lost(`${c.clip} 播放的这一段（录音 ${cueRound(range[0])}–${Number.isFinite(range[1]) ? `${cueRound(range[1])} 秒` : '结尾'}）里没有说到「${c.word}」${c.n > 1 ? `第 ${c.n} 次` : ''}${elsewhere != null ? `（录音别处有：${cueRound(elsewhere)} 秒，不在这个片段里）` : ''}${c.said && c.said !== said ? '（这句改过）' : ''}`);
      }
      const changed = c.said !== undefined && c.said !== said;
      return { ...fact, clip: c.clip, source, status: changed ? 'check' : 'ok', ...(changed ? { why: `${c.clip} 这句改过：「${c.said}」→「${said}」，请确认「${c.word}」还是这里` } : {}), said };
    }
    const key = base(row.src);
    if (!beatsOf.has(key)) { const text = read(`${key}.beats.json`); let v = null; try { v = text == null ? null : JSON.parse(text); } catch { /* unreadable: lost below */ } beatsOf.set(key, v); }
    const beats = beatsOf.get(key);
    if (!beats) return lost(`${c.clip} 没有拍点（adu-motion beats ${key.split('/').pop()}…）`);
    const source = barAt(beats, c.bar, c.beat ?? 1);
    if (source == null) return lost(`${c.clip} 的音乐没有第 ${c.bar} 小节${c.beat > 1 ? `第 ${c.beat} 拍` : ''}`);
    return { ...fact, clip: c.clip, source, status: 'ok' };
  });
}

/**
 * The cues after a shot is made longer or shorter (adudir-retime.mjs, the same rule as the film's own moments): a cue
 * set by hand moves as the film does; an anchored one's last place too (it is worked out again from its clip, which
 * moved with the film).
 * @param {{ v: 1, cues: any[] }} file @param {readonly { atOriginal: number, delta: number }[]} insertions
 */
export function retimeCues(file, insertions) {
  return { ...file, cues: file.cues.map((c) => (c.at === undefined ? c : { ...c, at: retimeMoment(c.at, insertions) })) };
}


/**
 * The cues of the film in `dir` (its cues.json; none when there is none) as facts, and every clip's words that has a
 * .vtt beside its file (`lines`: clip id → [[character, its second in the file, or null for punctuation]]), from its
 * clips (`doc`: film-doc). A page reads them through the timeline (filmHost.cue / filmHost.line).
 * @param {string} dir @param {{ tracks: { clips: any[] }[] }} doc
 */
export function readCueFacts(dir, doc) {
  const rows = new Map(doc.tracks.flatMap((t) => t.clips).filter((c) => c.id).map((c) => [c.id, c]));
  const read = (rel) => { const f = join(dir, rel); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
  const file = join(dir, CUES_FILE);
  const cues = existsSync(file) ? cueFacts(parseCues(readFileSync(file, 'utf8')), rows, read) : [];
  const lines = {};
  for (const [id, row] of rows) {
    if (typeof row.src !== 'string') continue;
    const vtt = read(`${captionBase(row.src.replace(/^\//, '').replace(/#.*$/, '')).replace(/\.[^./]+$/, '')}.vtt`);
    if (vtt != null) lines[id] = vttChars(vtt).map((x) => [x.c, x.p ? null : x.at]);
  }
  return { cues, lines };
}

