import {captionWindow,wordInSpan,MIN_CAPTION_MS,CAPTION_SLACK_MS as SLACK_MS} from '../../src/adudir-caption-window.mjs'; // ADuDir: share the exact native trim preview contract.
export {MIN_CAPTION_MS};
import { captionCueIdentity } from '../../src/adudir-caption-ids.mjs'; // ADuDir: a native cue keeps its identity when its times change.
// @ts-check
/**
 * A film's subtitles: what is said in it, line by line, at the film's own times, made from composition.html and the
 * transcripts of its media (a WebVTT beside each file, transcripts.mjs). An agent places voices and footage, the person
 * styles the lines (`.adudir-motion/subtitles.json`) and corrects their words, and Studio draws them over the picture and into
 * exports.
 *
 * Which clips speak: sound and video clips that have a transcript, when they can be heard (not on a muted track,
 * volume above 0). A clip says the part of its source it plays: a line belongs to a clip when one of its words starts
 * inside the clip's trim, a line cut by the trim keeps only the words inside it, and everything is moved to where the
 * clip sits on the film and scaled by its speed. So subtitles follow every cut, trim, move and speed change with
 * nothing to keep in sync. Speech with no transcript yet is listed as `untranscribed`: Studio transcribes it on the
 * person's word (POST subtitles/transcribe).
 *
 * A transcript keeps whole spoken lines; each is cut into subtitles here, as it becomes cues (subtitle-segments.mjs: one
 * clause per subtitle, one line each, on screen long enough to read). A cue says which piece of which line it is
 * (`line`, `part`), so a correction goes back into those words of that line, and keeps its piece's timed words.
 *
 * Translations: `name.<language>.vtt` beside the transcript, the same lines at the same times; each line carries them
 * (`alt`), cut to follow the original's pieces, and the person's style picks one.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { clipKind, clipSpan, kindOf, soundRole } from '../../src/film-doc.mjs';
import { probe, voiced } from './derived.mjs';
import { readProjectFilm } from './film.mjs';
import { HttpError, json, readJson } from './http.mjs';
import { BETA_REFUSAL, betaAllowedFor } from '../../src/adudir-beta.mjs';
import { TOOL_DIR } from './projects.mjs';
import { filmSubtitleLanguageOf, filmSubtitleLanguagesIn, isFilmSubtitleLanguage, parseFilmSubtitleStyle, sameFilmSubtitleLanguage } from './film-subtitle.mjs';
import { writeAtomic } from './atomic.mjs';
import { inProject } from './files.mjs';
import { alignTranslation, cjkText, segmentLine, subtitleCells, subtitleEnd, umIsWord } from './subtitle-segments.mjs';
import { readTranscript, setLine, transcriptIsCurrent, translationsOf } from './transcripts.mjs';
import { translateTranscript } from './adudir-subtitle-translation.mjs';
import { projectSegmentRules } from './adudir-subtitle-rules.mjs';
import { subtitleEditRoutes } from './subtitle-edits.mjs';
import { projectFonts } from './project-fonts.mjs'; // ADuDir (EP41 R5): a subtitle style may name a project font.
import { LINK_MOTIONGIT, NO_OTHER_KEYS } from './providers/index.mjs'; // ADuDir 11-09: where media comes from, said once

export { spokenLines, stripAudioTags } from './transcripts.mjs';
export { SUBTITLE_SEGMENT_RULES } from './subtitle-segments.mjs';

/** @typedef {import('./film-subtitle.mjs').FilmSubtitleCue} FilmSubtitleCue @typedef {import('./film-subtitle.mjs').FilmSubtitleStyle} FilmSubtitleStyle */
/** @typedef {{ token: string, startSec: number, endSec?: number }} Word */
/** @typedef {import('./transcripts.mjs').SpokenLine} SpokenLine */

export const SUBTITLE_STYLE_FILE = `${TOOL_DIR}/subtitles.json`;

export class CaptionError extends Error {
  /** @param {string} message @param {number} status @param {string} [code] */
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/** @param {string} path @returns {Promise<Record<string, unknown> | null>} */
async function jsonObject(path) {
  try {
    const value = JSON.parse(await readFile(path, 'utf8'));
    return isRecord(value) ? value : null;
  } catch { return null; }
}

/* ── lines → the film's subtitles ────────────────────────────────────────── */

/** Shorter than this is the scrap of a line cut by a trim, not speech. */

/** A word counts as inside a trim within this much. */

const EDGE_PUNCT = /^[\s，,、。．.；;：:！!？?…]+|[\s，,、；;：:]+$/g;
const LEAD_PUNCT = /^[\s，,、。．.；;：:！!？?…]+/;
/* standalone fillers (Chinese e, en, e; uh, um) are not printed; sentence particles that carry meaning are */
/* upstream #335: "um" is left out only where it is not a word (umIsWord: Portuguese "um" = a / one, German "um" = at) */
const FILLER = /(^|[\s\uff0c,\u3001\u3002.\uff01!\uff1f?])(?:\u5443|\u55ef|\u989d|uh|erm|mm+|hmm+|mhm)(?=$|[\s\uff0c,\u3001\u3002.\uff01!\uff1f?])[\uff0c,\u3001]?/giu;
const UM = /(^|[\s\uff0c,\u3001\u3002.\uff01!\uff1f?])um(?=$|[\s\uff0c,\u3001\u3002.\uff01!\uff1f?])[\uff0c,\u3001]?/giu;
/* a word broken off and said again ("a- and", "th- the"): the transcript marks it with a trailing hyphen */
const FALSE_START = /(^|\s)([\p{L}']{1,4})-\s+(?=(\p{L}+))/gu;
/* half-width punctuation after Chinese (common in text typed for TTS): Chinese subtitles set full-width */
const HALF_PUNCT = /(?<=[\u3400-\u9fff])\s*([,;:?!])(?=\s*(?:[\u3400-\u9fff\u201c\u2018\u300a\u300c]|$))/gu;
/** @type {Record<string, string>} */
const FULL_PUNCT = { ',': '\uff0c', ';': '\uff1b', ':': '\uff1a', '?': '\uff1f', '!': '\uff01' };

/**
 * A subtitle as it is printed: no fillers, no false starts, no punctuation it starts with, and its end set by the
 * convention of its script (subtitleEnd: Chinese drops a trailing ，。, Latin keeps its own); '' when nothing is left.
 * `umWord`: "um" is a word here, not a hesitation (umIsWord; by default, as the text itself reads).
 * @param {string} t @param {boolean} [umWord]
 */
export function captionText(t, umWord = umIsWord(t)) {
  const out = subtitleEnd(t.replace(FALSE_START, (all, lead, stub, next) => (String(next).toLowerCase().startsWith(String(stub).toLowerCase()) ? lead : all))
    .replace(HALF_PUNCT, (_all, mark) => FULL_PUNCT[mark] ?? mark)
    .replace(FILLER, '$1').replace(UM, (all, lead) => (umWord ? all : lead)).replace(/\s+(?:\.{2,}|…+)\s*$/u, '').replace(/\s{2,}/g, ' ').replace(LEAD_PUNCT, '')).trim();
  return /[\p{L}\p{N}]/u.test(out) ? out : '';
}

/** The part of a line whose words start inside [fromMs, untilMs) (source ms). @param {SpokenLine} line @param {number} fromMs @param {number} untilMs */
export function trimToWindow(line, fromMs, untilMs, carry = false, span = null) {
  const marks = line.marks;
  if (!marks?.length || (line.startMs >= fromMs - SLACK_MS && line.endMs <= untilMs + SLACK_MS)) return line.text;
  // ADuDir: a word spanning an automatic scene boundary continues on both sides, at its clipped source times.
  if(carry){const first=marks.findIndex((m,i)=>m.startMs<untilMs&&(marks[i+1]?.startMs??line.endMs)>fromMs);if(first<0)return'';let last=first;while(last+1<marks.length&&marks[last+1].startMs<untilMs)last++;return line.text.slice(marks[first].index,marks[last+1]?.index).replace(EDGE_PUNCT,'');}
  /* ADuDir (#4): knowing every stretch the recording plays in, a word cut through by an edge goes where most of it plays */
  if (span?.played) {
    const kept = marks.map((m, i) => wordInSpan(m.startMs, marks[i + 1]?.startMs ?? line.endMs, span) ? i : -1).filter((i) => i >= 0);
    if (!kept.length) return '';
    const a = kept[0], b = kept[kept.length - 1];
    return line.text.slice(a === 0 ? 0 : marks[a].index, b === marks.length - 1 ? line.text.length : marks[b + 1].index).replace(EDGE_PUNCT, '');
  }
  const first = marks.findIndex((m) => m.startMs >= fromMs - SLACK_MS);
  if (first < 0) return '';
  let last = marks.length - 1;
  while (last >= first && marks[last].startMs >= untilMs - SLACK_MS) last -= 1;
  if (last < first) return '';
  const begin = first === 0 ? 0 : marks[first].index;
  const end = last === marks.length - 1 ? line.text.length : marks[last + 1].index;
  return line.text.slice(begin, end).replace(EDGE_PUNCT, '');
}

/**
 * ADuDir (用户 11-13, P1b 01:58: 「我是阿杜」 said, 「是阿杜」 shown): a recogniser often starts a line's first word at the
 * line's start, in the silence before the voice. A cut in that silence (where a rough cut puts it) then put the word on
 * the side cut away, though all its sound plays. Each word mark that falls in a measured silence moves to where the
 * voice comes back — never past the next mark or the line's end — so a cut divides a line by what is heard.
 * `sound`: the file's voiced stretches ([start, end] seconds, derived.mjs voiced()).
 * @param {SpokenLine[]} lines @param {[number, number][]} sound @returns {SpokenLine[]}
 */
export function marksAtVoice(lines, sound) {
  if (!sound?.length) return lines;
  const starts = sound.map(([a]) => Math.round(a * 1000)), ends = sound.map(([, b]) => Math.round(b * 1000));
  /** where the voice is or comes back at `ms` (ms); null after the last voice */
  const onset = (/** @type {number} */ ms) => {
    let lo = 0, hi = starts.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ends[mid] <= ms) lo = mid + 1; else hi = mid; }
    if (lo >= starts.length) return null;
    return Math.max(ms, starts[lo]);
  };
  return lines.map((line) => {
    if (!line.marks?.length) return line;
    let moved = false;
    const marks = line.marks.map((mark, i, all) => {
      const at = onset(mark.startMs);
      if (at === null || at <= mark.startMs) return mark;
      const limit = Math.min(all[i + 1]?.startMs ?? line.endMs, line.endMs) - 1;
      if (limit <= mark.startMs) return mark;
      moved = true;
      return { ...mark, startMs: Math.min(at, limit) };
    });
    return moved ? { ...line, marks } : line;
  });
}

/** Translations of a source's lines, by the line's start (source ms): language → text. @typedef {Map<number, Record<string, string>>} AltLines */

/** A line as one subtitle piece (segmentLine's shape). @param {SpokenLine} line */
export const wholeLine = (line) => ({
  text: line.text, startMs: line.startMs, endMs: line.endMs, ...(line.marks?.length ? { marks: [...line.marks] } : {}), part: 0, from: 0, to: line.text.length,
});

/**
 * One clip's subtitles. `span` is where it plays: source ms from `fromMs`, on the film from `startMs` for `durMs`, at
 * `speed` source ms per film ms. Each line is cut into subtitles first (segmentLine), its translations to follow
 * (alignTranslation); each cue says which piece of which line of which source it shows (`src`, `line`: the line's
 * start in the source, `part`: the piece, when the line has more than one), so the person's correction goes back into
 * that transcript.
 * @param {readonly SpokenLine[]} lines
 * @param {{ fromMs: number, startMs: number, durMs: number, speed: number, preserveFragments?:boolean }} span
 * `cut`: the transcript was cut by hand (transcripts.mjs CUT_NOTE): each line is one subtitle, as it is.
 * `umWord`: "um" is a word in this transcript (umIsWord of all its lines); without it each piece tells by itself.
 * @param {{ alt?: AltLines, speaker?: string, clip?: string, src?: string, cut?: boolean, umWord?: boolean, rules?: import('./subtitle-segments.mjs').SubtitleSegmentRules }} [extra]
 * @returns {FilmSubtitleCue[]}
 */
/**
 * ADuDir (用户 11-10，第二次说明): 「剪辑片段是不动字幕…如果是已经识别了的逐字字幕，就直接根据裁切的位置把字幕也分成两半，根据
 * 时间戳」. A cut leaves the subtitles as they were: a line with real word times divides at the cut by its words; a line
 * without them is not given invented ones (an earlier change spread its words by length): each side shows its pieces
 * whole, and two pieces of one line meeting at a plain cut are one subtitle again (joinCutCues).
 */
export function clipCues(lines, span, extra = {}) {
  const speed = span.speed > 0 ? span.speed : 1;
  const until = span.fromMs + span.durMs * speed;
  const film = (/** @type {number} */ sourceMs) => Math.round(span.startMs + (sourceMs - span.fromMs) / speed);
  /** @type {FilmSubtitleCue[]} */
  const out = [];
  for (const spoken of lines) {
    const insideClip = spoken.startMs >= span.fromMs - SLACK_MS && spoken.endMs <= until + SLACK_MS;
    const cut = !extra.cut && !insideClip && spoken.endMs > span.fromMs && spoken.startMs < until;
    // a line without word times a clip edge cuts through keeps each of its pieces whole on every side it plays on
    const whole = cut && !spoken.marks?.length;
    const line = spoken;
    const pieces = extra.cut ? [wholeLine(line)] : segmentLine(line, extra.rules);
    const alts = Object.entries(extra.alt?.get(line.startMs) ?? {}).map(([language, text]) => /** @type {const} */ ([language, alignTranslation(text, pieces)]));
    for (const piece of pieces) {
      const window=captionWindow(piece,whole?{...span,preserveFragments:true}:span),{from,to}=window;
      const said = captionText(trimToWindow(piece, span.fromMs, until,span.preserveFragments, span.played ? span : null), extra.umWord);
      /* what a trim leaves of a piece can be a scrap; a piece itself is as long as segmentLine made it */
      if (!window.visible || !said) continue;
      /* the words shown, each from its mark to the next (the last to the piece's end), on the film; the last one ends as
         the subtitle does (no trailing comma in Chinese) */
      const shown = (piece.marks ?? []).filter((m,i,marks) => span.preserveFragments?m.startMs<to&&(marks[i+1]?.startMs??piece.endMs)>from:span.played?wordInSpan(m.startMs,marks[i+1]?.startMs??piece.endMs,span):m.startMs >= from - SLACK_MS && m.startMs < to);
      const words = shown.map((m, i) => {
        const next = shown[i + 1];
        const startMs = Math.max(from, m.startMs);
        const endMs = next ? next.startMs : to;
        /* a word's characters run to the line's next word, shown here or not: the last word this side of a cut is not
           given the words the other side owns (总负责 11-14 #40: 「效」 read as 「效率，」 while 「率」 showed after the cut too:
           「效率率」) */
        const after = (piece.marks ?? [])[(piece.marks ?? []).indexOf(m) + 1];
        const raw = piece.text.slice(m.index, after ? after.index : undefined), text = raw.trim();
        /* ADuDir (EP41 F17): whether the line's own words have a space after this one (「的 AI 员工」, 「AI」 timed A·I):
           the renderer puts spaces where the line has them, instead of guessing them between Latin letters */
        return { text: after ? text : subtitleEnd(text), startMs: film(startMs), durMs: Math.max(1, Math.round((endMs - startMs) / speed)), ...(next ? { space: /\s$/.test(raw) } : {}) };
      }).filter((w) => w.text);
      const alt = Object.fromEntries(alts.map(([language, parts]) => [language, subtitleEnd(parts[piece.part].text)]).filter(([, text]) => text));
      /** @type {FilmSubtitleCue} */
      const cue = {
        startMs: film(from),
        durMs: Math.round((to - from) / speed),
        text: said,
        ...(span.preserveFragments&&said!==line.text?{sourceText:line.text}:{}), // ADuDir: search can still find the complete source sentence.
        // ADuDir: even one explicit/delayed word is authoritative; dropping it invents default highlight times.
        ...(words.length ? { words } : {}),
        // ADuDir: the line's own voice when it has one (two people in one file), else the transcript's
        ...((line.speaker ?? extra.speaker) ? { speaker: line.speaker ?? extra.speaker } : {}),
        ...(Object.keys(alt).length ? { alt } : {}),
        ...(extra.clip ? { clip: extra.clip } : {}),
        // ADuDir: retain actual source facts before clipping/rounding, so native edit feedback can distinguish a changed word from a changed clip clock.
        ...(extra.clip && extra.src ? {timingOrigin:{
          source:{startMs:piece.startMs,endMs:piece.endMs,text:piece.text,marks:(piece.marks??[]).map(mark=>({...mark}))},
          window:{fromMs:from,toMs:to},clock:{fromMs:span.fromMs,atMs:span.startMs,speed},
        }} : {}),
        ...(extra.src ? { cueId:captionCueIdentity(line,piece.part,pieces.length), src: extra.src, line: line.startMs, ...(pieces.length > 1 ? { part: piece.part } : {}) } : {}),
      };
      // 按句切过的字幕（每行字数上限、手动分句）整句落在片段里时就是有人定下的一条，显示时不能再被当成碎片拼回去；
      // 只记在本进程里，不改字幕的数据形状（预览、导出、编辑面板读到的字段不变）
      if (extra.cut && insideClip) cutByHand.add(cue);
      out.push(cue);
    }
  }
  return out;
}

/** 来自「每条字幕就是一句」的字幕文件、且整句都在片段里的字幕：拼碎片时不当碎片。 */
const cutByHand = new WeakSet();

/**
 * The clips that can be heard (not on a muted or hidden track, volume above 0), with sound or a video's: those that
 * could speak. Only files inside the project: a film from elsewhere can name `../` sources, whose transcripts are
 * neither read nor written.
 * @param {string} root @param {import('../../src/film-doc.d.mts').FilmDoc} doc
 */
function heardClips(root, doc) {
  return doc.tracks.flatMap((track) => (track.muted || track.hidden ? [] : track.clips.filter((clip) => {
    const kind = kindOf(clip);
    return (kind === 'sound' || kind === 'video') && !(clip.volume !== undefined && clip.volume <= 0) && inProject(root, clip.src) !== null;
  })));
}

/**
 * Whether a clip with no transcript is speech that wants one: a voice (not music or an effect, by its folder or
 * name), or a video with sound.
 * @param {string} root @param {string} src
 */
async function wantsTranscript(root, src) {
  if (clipKind(src) === 'sound') return soundRole(src) === 'voice';
  return (await probe(root, src).catch(() => null))?.audio === true;
}

/** How far past its file's end a transcript's last line may run (rounding, a codec's padding) before it is not the file's. */
const OUTLAST_MS = 1000;

/**
 * Whether a transcript runs on past the end of its file (`seconds`; unknown: it cannot tell, so no): then it was made
 * from another version of the file.
 * @param {readonly { endMs: number }[]} lines @param {number | undefined} seconds
 */
export function transcriptOutlasts(lines, seconds) {
  if (!(typeof seconds === 'number' && seconds > 0)) return false;
  const end = lines.reduce((m, line) => Math.max(m, line.endMs), 0);
  return end > seconds * 1000 + OUTLAST_MS;
}

/**
 * The film's subtitles as composition.html is now.
 *   cues           every line, sorted by start (film ms), with `alt` translations, the `clip` id it comes from and the
 *                  `src` and `line` it shows
 *   sourceLanguage the voices' language as far as the script tells (null for Latin scripts: "Original")
 *   languages      the languages any line has a translation in
 *   untranscribed  the speech heard in the film that has no transcript yet
 * A composition.html that cannot be read has no subtitles (its problems are shown elsewhere).
 * @param {string} root
 * @param {{ duration?: (src: string) => Promise<number | undefined>, voiced?: (src: string) => Promise<{ sound?: [number, number][] } | null> }} [options]
 *   the length of a source in seconds when the clip's trim does not say it (ffprobe by default); where its sound has a
 *   voice (derived.mjs voiced() by default)
 */
export async function filmCaptions(root, options = {}) {
  const film = await readProjectFilm(root);
  /* ADuDir (EP41 report): how long a line may be, the project's (its subtitle style's lineCells) */
  const rules = await projectSegmentRules(root);
  const empty = { cues: /** @type {FilmSubtitleCue[]} */ ([]), sourceLanguage: null, languages: /** @type {string[]} */ ([]), untranscribed: /** @type {string[]} */ ([]) };
  const doc = /** @type {import('../../src/film-doc.d.mts').FilmDoc | null} */ (film.doc);
  if (!doc) return empty;
  const duration = options.duration ?? ((/** @type {string} */ src) => probe(root, src).then((p) => p.duration, () => undefined));
  const voicedOf = options.voiced ?? ((/** @type {string} */ src) => voiced(root, src));
  /** @type {Map<string, { lines: SpokenLine[], speaker?: string, alt: AltLines, cut?: boolean, umWord: boolean } | null>} */
  const known = new Map();
  const transcriptOf = async (/** @type {string} */ src) => {
    if (known.has(src)) return known.get(src) ?? null;
    const read = await readTranscript(root, src);
    /* ADuDir: word marks sitting in a silence start where the voice does (marksAtVoice); unmeasured, as written */
    let lines = read?.lines ?? [];
    if (lines.some((line) => line.marks?.length)) {
      const heard = await voicedOf(src).catch(() => null);
      if (heard?.sound?.length) lines = marksAtVoice(lines, heard.sound);
    }
    /** @type {AltLines} */
    const alt = new Map();
    if (read) {
      for (const language of await translationsOf(root, src)) {
        for (const line of (await readTranscript(root, src, language))?.lines ?? []) alt.set(line.startMs, { ...alt.get(line.startMs), [language]: line.text });
      }
    }
    /* a short line tells its language poorly; the whole transcript does */
    const one = read ? { lines, ...(read.speaker ? { speaker: read.speaker } : {}), alt, ...(read.cut ? { cut: true } : {}), umWord: umIsWord(read.lines.map((l) => l.text).join(' ')) } : null;
    known.set(src, one);
    return one;
  };
  /** @type {Map<string, Promise<number | undefined>>} */
  const lengths = new Map();
  const lengthOf = (/** @type {string} */ src) => {
    if (!lengths.has(src)) lengths.set(src, duration(src));
    return /** @type {Promise<number | undefined>} */ (lengths.get(src));
  };
  /** @type {FilmSubtitleCue[]} */
  const cues = [];
  const untranscribed = new Set();
  /* ADuDir (#4): every stretch each recording plays in, so a word a cut runs through is shown once, where it is heard */
  /** @type {Map<string, [number, number][]>} */
  const playedOf = new Map();
  /** @type {Map<string, number>} */
  const indexOf = new Map();
  for (const clip of heardClips(root, doc)) {
    if (clip.attrs?.['data-adudir-scene-root']) continue;
    const native = clip.time?.length === 2 ? undefined : await lengthOf(clip.src);
    let s;
    try { s = clipSpan(clip, native ?? NaN); } catch { continue; }
    const list = playedOf.get(clip.src) ?? [];
    indexOf.set(clip.id, list.length);
    list.push([s.from * 1000, (s.from + s.length * (s.speed > 0 ? s.speed : 1)) * 1000]);
    playedOf.set(clip.src, list);
  }
  for (const clip of heardClips(root, doc)) {
    const said = await transcriptOf(clip.src);
    if (!said) { if (await wantsTranscript(root, clip.src)) untranscribed.add(clip.src); continue; }
    /* a transcript that runs on past the end of its file is not this file's any more (it was made again faster, or
       the transcript's times were moved): its lines would drift later and later and the last ones fall off. It is
       still shown, and made again with the rest (the CC button) */
    if (await transcriptOutlasts(said.lines, await lengthOf(clip.src))) untranscribed.add(clip.src);
    const native = clip.time?.length === 2 ? undefined : await lengthOf(clip.src) ?? (said.lines.at(-1)?.endMs ?? 0) / 1000;
    let span;
    try { span = clipSpan(clip, native ?? NaN); } catch { continue; }
    cues.push(...clipCues(said.lines, {
      fromMs: span.from * 1000, startMs: (clip.at ?? 0) * 1000, durMs: span.length * 1000, speed: span.speed,
      ...(clip.attrs?.['data-adudir-scene-root']?{preserveFragments:true}:{}), // ADuDir: generated scene cuts retain source subtitles.
      ...(indexOf.has(clip.id) ? { played: playedOf.get(clip.src), playedIndex: indexOf.get(clip.id) } : {}),
    }, { alt: said.alt, ...(said.speaker ? { speaker: said.speaker } : {}), clip: clip.id, src: clip.src, ...(said.cut ? { cut: true } : {}), umWord: said.umWord, rules }));
  }
  cues.sort((a, b) => a.startMs - b.startMs);
  joinCutCues(cues);
  joinFragments(cues, rules);
  /* a speaker's name tells voices apart; with one voice in the film it tells nothing, and would open every line */
  if (new Set(cues.map((c) => c.speaker).filter(Boolean)).size <= 1) for (const c of cues) delete c.speaker;
  return {
    cues,
    sourceLanguage: filmSubtitleLanguageOf(cues.map((c) => c.text).join(' ')),
    languages: filmSubtitleLanguagesIn(cues),
    untranscribed: [...untranscribed],
  };
}

/**
 * 用户 11-10「剪辑片段是不动字幕」: one piece of one line on both sides of a plain cut (the same words, the second starting
 * where the first ends, within a frame) is one subtitle again, as long as it was before the cut. In place, sorted cues.
 * @param {FilmSubtitleCue[]} cues
 */
export function joinCutCues(cues) {
  for (let i = cues.length - 1; i > 0; i--) {
    const before = cues[i - 1], after = cues[i];
    if (!before.cueId || before.cueId !== after.cueId || before.src !== after.src || before.text !== after.text) continue;
    if (Math.abs(before.startMs + before.durMs - after.startMs) > JOIN_SLACK_MS) continue;
    before.durMs = after.startMs + after.durMs - before.startMs;
    if (after.words?.length) before.words = [...(before.words ?? []), ...after.words];
    if (before.timingOrigin && after.timingOrigin) before.timingOrigin = { ...before.timingOrigin, window: { fromMs: before.timingOrigin.window.fromMs, toMs: after.timingOrigin.window.toMs } };
    cues.splice(i, 1);
  }
  return cues;
}
const JOIN_SLACK_MS = 40;

/** A subtitle this short on the film, or of this few characters, is a scrap a cut left (对比窗口 #5/#15). */
const FRAGMENT_MS = 1000, FRAGMENT_CHARS = 2, MERGED_CHARS = 18, FRAGMENT_GAP_MS = 120;
const charsOf = (/** @type {string} */ text) => [...text].filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
/**
 * 剪口留下的碎片：不到 1 秒或不超过 2 个字。按句切过、整句播出的字幕不算——那是用户或助手按每行字数定下的分句，
 * 编辑面板也按它一段一段显示，预览和导出再拼成一行就和面板对不上，也超出了要求的字数。
 * @param {FilmSubtitleCue} c
 */
export const subtitleScrap = (c) => !cutByHand.has(c) && (c.durMs < FRAGMENT_MS || charsOf(c.text) <= FRAGMENT_CHARS);
/**
 * ADuDir (对比窗口 11-13 #5/#15: 「…解说」→「等」0.49 s→「内容，」; 「…用上了」→「板，」0.24 s): a scrap a cut leaves of a line —
 * shorter than a second on the film, or two characters or fewer — is shown joined to the subtitle beside it, when both
 * are the same recording, meet on the film, and together stay one line (18 characters). Display only: the transcripts
 * are not changed. An explicit project line limit also applies to the joined text. The joined subtitle retains each
 * source cue's identity and range in `parts` so edits go back to the cue they belong to. In place, sorted cues.
 * @param {FilmSubtitleCue[]} cues @param {{ sentences?: boolean, lineCells?: number }} [rules]
 */
export function joinFragments(cues, rules = {}) {
  const { lineCells, sentences = false } = rules;
  const scrap = subtitleScrap;
  const meet = (/** @type {FilmSubtitleCue} */ a, /** @type {FilmSubtitleCue} */ b) => {
    const gap = b.startMs - (a.startMs + a.durMs);
    if (!a.src || a.src !== b.src || gap > FRAGMENT_GAP_MS || gap < -JOIN_SLACK_MS
      || charsOf(a.text) + charsOf(b.text) > MERGED_CHARS || (a.speaker ?? '') !== (b.speaker ?? '')) return false;
    if (lineCells === undefined) return true;
    const { text } = joinedCaptionText(a, b, sentences);
    return !cjkText(text) || subtitleCells(text) <= lineCells;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < cues.length; i++) {
      if (!scrap(cues[i])) continue;
      const prev = i > 0 && meet(cues[i - 1], cues[i]) ? i - 1 : -1, next = i + 1 < cues.length && meet(cues[i], cues[i + 1]) ? i + 1 : -1;
      if (prev < 0 && next < 0) continue;
      // the same line's other piece first; else the nearer one on the film; ties go forward (the words lead into it)
      const gap = (/** @type {number} */ a, /** @type {number} */ b) => cues[b].startMs - (cues[a].startMs + cues[a].durMs);
      const at = next < 0 ? prev : prev < 0 ? next
        : cues[next].line === cues[i].line && cues[prev].line !== cues[i].line ? next
        : cues[prev].line === cues[i].line && cues[next].line !== cues[i].line ? prev
        : gap(i, next) <= gap(prev, i) ? next : prev;
      const a = Math.min(i, at), b = Math.max(i, at);
      cues.splice(a, 2, joinTwo(cues[a], cues[b], sentences));
      changed = true;
      break;
    }
  }
  return cues;
}

/** @param {FilmSubtitleCue} a @param {FilmSubtitleCue} b @param {boolean} keepMark */
function joinedCaptionText(a, b, keepMark) {
  /* 总指挥 11-15 (模板制作: 「短剧、」+「带货……」 shown 「短剧带货……」; subtitle rules 2): the mark the first one ended on (dropped
     as a subtitle's end) comes back between the two */
  const source = keepMark ? (/** @type {any} */ (a).timingOrigin?.source?.text ?? '').trimEnd() : '';
  const tail = /[\uff0c,\u3001\u3002\uff0e.\uff1b;\uff1a:]+$/u.exec(source)?.[0] ?? '';
  const kept = tail && source.slice(0, -tail.length).trimEnd().endsWith(a.text) ? tail : '';
  const sep = kept ? '' : /[A-Za-z0-9]$/.test(a.text) && /^[A-Za-z0-9]/.test(b.text) ? ' ' : '';
  return { text: a.text + kept + sep + b.text, secondStart: a.text.length + kept.length + sep.length };
}

/** Two subtitles side by side as one (joinFragments). @param {FilmSubtitleCue} a @param {FilmSubtitleCue} b @returns {FilmSubtitleCue} */
function joinTwo(a, b, keepMark = false) {
  const { text, secondStart } = joinedCaptionText(a, b, keepMark);
  const partsOf = (/** @type {FilmSubtitleCue} */ c, /** @type {number} */ offset) => (/** @type {any} */ (c).parts
    ?? [{ cueId: c.cueId, ...(c.clip ? { clip: c.clip } : {}), from: 0, to: c.text.length }]).map((/** @type {any} */ p) => ({ ...p, from: p.from + offset, to: p.to + offset }));
  /* two pieces of one source line carry that line's translation each: said once (总负责 11-14 #40: 「and your speed too,
     and your speed too,」) */
  const lastOf = (/** @type {any} */ c) => (c.parts?.at(-1)?.cueId ?? c.cueId), firstOf = (/** @type {any} */ c) => (c.parts?.[0]?.cueId ?? c.cueId);
  const oneLine = !!lastOf(a) && lastOf(a) === firstOf(b) && a.src === b.src;
  const alt = a.alt || b.alt ? Object.fromEntries([...new Set([...Object.keys(a.alt ?? {}), ...Object.keys(b.alt ?? {})])]
    .map((l) => [l, oneLine && a.alt?.[l] && b.alt?.[l] && a.alt[l].endsWith(b.alt[l]) ? a.alt[l] : [a.alt?.[l], b.alt?.[l]].filter(Boolean).join(' ')])) : undefined;
  /** @type {any} */
  const joined = { ...a, text, durMs: b.startMs + b.durMs - a.startMs, parts: [...partsOf(a, 0), ...partsOf(b, secondStart)] };
  if (a.words || b.words) joined.words = [...(a.words ?? []), ...(b.words ?? [])];
  if (alt) joined.alt = alt; else delete joined.alt;
  // one subtitle made of two: its clock cannot be retimed as one source cue's (edits go by parts). It names no source
  // cue of its own either — an id no cue has (and no source line or part) — so an editor that saves by the subtitle's id
  // or line finds nothing and fails, instead of writing the joined text into the first piece's source (23, 11-13).
  delete joined.timingOrigin;
  delete joined.sourceText;
  delete joined.line;
  delete joined.part;
  joined.cueId = `joined:${joined.parts.map((/** @type {any} */ p) => p.cueId ?? '').join('+')}`;
  return joined;
}

/**
 * 总负责 11-14 (#40): the subtitle lines a cut runs through — one source line (its cue) shown by two clips of the same
 * recording, a stretch of it cut away between them. Each word is shown once (the side that plays most of it), but what
 * was cut away was said there: the line may want to end at the cut. Sorted by where it is on the film.
 * @param {readonly FilmSubtitleCue[]} cues filmCaptions(root).cues
 * @returns {{ atMs: number, text: string, cueId: string, src: string, clips: string[] }[]}
 */
export function cutCrossings(cues) {
  /** @type {Map<string, { atMs: number, text: string, cueId: string, src: string, clips: string[] }>} */
  const lines = new Map();
  for (const cue of cues) {
    const parts = /** @type {any} */ (cue).parts ?? [{ cueId: cue.cueId, clip: cue.clip, from: 0, to: cue.text.length }];
    for (const part of parts) {
      if (!part.cueId || !cue.src || !part.clip) continue;
      const key = `${cue.src}\n${part.cueId}`;
      const seen = lines.get(key) ?? { atMs: cue.startMs, text: '', cueId: part.cueId, src: cue.src, clips: [] };
      if (!seen.clips.includes(part.clip)) seen.clips.push(part.clip);
      seen.text += cue.text.slice(part.from, part.to);
      lines.set(key, seen);
    }
  }
  return [...lines.values()].filter((x) => x.clips.length > 1).sort((a, b) => a.atMs - b.atMs);
}

/** Whether `src`'s transcript outlasts the file as it is now (see transcriptOutlasts). @param {string} root @param {string} src */
async function outlastsItsFile(root, src) {
  const read = await readTranscript(root, src);
  if (!read) return false;
  return transcriptOutlasts(read.lines, await probe(root, src).then((p) => p.duration, () => undefined));
}

/* ── the person's style ──────────────────────────────────────────────────── */

/**
 * The project's subtitle style (`.adudir-motion/subtitles.json`), or null when the person never changed it (the editor then
 * starts from the look they used last, or the default). It is the person's look of this project: beside composition.html,
 * not in it, so an agent rewriting the film never resets it; each version in the history keeps it (closure.mjs).
 * @param {string} root @returns {Promise<FilmSubtitleStyle | null>}
 */
export async function readSubtitleStyle(root) {
  const raw = await jsonObject(join(root, SUBTITLE_STYLE_FILE));
  return raw ? parseFilmSubtitleStyle(raw) : null;
}

/** Keep a style (checked field by field), written whole. @param {string} root @param {unknown} style */
export async function writeSubtitleStyle(root, style) {
  const parsed = parseFilmSubtitleStyle(style);
  await writeWhole(join(root, SUBTITLE_STYLE_FILE), `${JSON.stringify(parsed, null, 2)}\n`);
  return parsed;
}

/** @param {string} path @param {string} body */
async function writeWhole(path, body) {
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, body, 'utf8');
}

/* ── translation ─────────────────────────────────────────────────────────── */

/**
 * Translates one voice's lines: one string per line, in order. Given each line's times in the source (`times`), and
 * for context the voice's whole text, its words' times (from the transcript's timed words, else one per line) and
 * its length. Throws an Error with `code: 'not-connected'` (or `status: 401`) when there is no provider to do it with.
 * @typedef {((job: { src: string, language: string, lines: string[], times: { startSec: number, endSec: number }[], text: string, words: Word[], dur: number, signal?: AbortSignal }) => Promise<string[]>) & { translationPolicy?: string, checkConfiguration?: () => Promise<void> }} TranslateLines
 */

/* ADuDir 11-09: no web version, no keys of other services: translation comes with the MotionGit account */
export const CONNECT_TRANSLATOR = `Subtitle translation uses the person's MotionGit account. ${LINK_MOTIONGIT}.`;

/**
 * Translate the film's voices into `language` (one of FILM_SUBTITLE_LANGUAGES): each source heard in the film that has
 * a transcript and is not in that language already, line by line, each translated line at its original's time,
 * kept as `name.<language>.vtt` beside the transcript. Matching automatic results are reused; editable documents
 * are preserved. `translated`: sources applied now; `already`: preserved or current; `same`: same language; `failed`: per source.
 * @param {string} root @param {string} language
 * @param {{ translate: TranslateLines | null, signal?: AbortSignal }} options
 */
export async function translateFilmSubtitles(root, language, options) {
  if (!isFilmSubtitleLanguage(language)) throw new CaptionError(`Subtitles cannot be translated into "${language}".`, 400);
  const film = await readProjectFilm(root);
  const doc = /** @type {import('../../src/film-doc.d.mts').FilmDoc | null} */ (film.doc);
  /** @type {{ language: string, translated: string[], already: number, same: number, failed: { src: string, error: string }[] }} */
  const out = { language, translated: [], already: 0, same: 0, failed: [] };
  for (const src of new Set((doc ? heardClips(root, doc) : []).map((c) => c.src))) {
    const transcript = await readTranscript(root, src);
    if (!transcript) continue;
    const text = transcript.lines.map((l) => l.text).join(' ');
    if (sameFilmSubtitleLanguage(filmSubtitleLanguageOf(text), language)) { out.same += 1; continue; }
    options.signal?.throwIfAborted();
    try {
      const state = await translateTranscript(root, src, language, options.translate, options.signal);
      if (state === 'already') out.already += 1;
      else out.translated.push(src);
    } catch (e) {
      if (e instanceof CaptionError) throw e;
      const err = /** @type {{ code?: unknown, status?: unknown, message?: unknown }} */ (e);
      if (err?.code === 'not-connected' || err?.status === 401) throw new CaptionError(CONNECT_TRANSLATOR, 409, 'no-translator');
      if (options.signal?.aborted) throw e;
      out.failed.push({ src, error: String(err?.message ?? e) });
    }
  }
  return out;
}

/* ── routes ──────────────────────────────────────────────────────────────── */

/**
 * Transcribes one source of the project (writing its transcript), or throws an Error saying why it could not (no
 * service for it: `code: 'not-connected'`).
 * @typedef {(root: string, src: string, signal: AbortSignal) => Promise<void>} Transcribe
 */

export const CONNECT_TRANSCRIBER = `No service transcribes speech here: ${NO_OTHER_KEYS}. A voice-over made with get tts comes with its own word timings.`;

/**
 * The subtitle routes under /api/projects/:id/ (`rest` is the part after it). Returns whether it answered.
 *   GET  captions              → filmCaptions(root)
 *   PUT  captions/line         { src, line, part?, text, language? } → { ok } (the line of `src`'s transcript starting at
 *                              `line` ms reads `text`, or its translation into `language` does; with `part`, only that
 *                              subtitle of the line (a cue's `part`); empty text takes it out)
 *   GET  subtitles             → { style: FilmSubtitleStyle | null } (null: never changed)
 *   PUT  subtitles             { style } → { style } (as kept)
 *   POST subtitles/transcribe  → { transcribed, failed } for the speech heard with no transcript yet; 409 { error, code:
 *                              'no-transcriber' } when no service can
 *   POST subtitles/translate   { language } → translateFilmSubtitles' result (502 when every voice failed);
 *                              409 { error, code: 'no-translator' } when no provider can translate
 *   GET  captions/source, PUT captions/source, PUT captions/files: the subtitle row's edits (subtitle-edits.mjs)
 * @param {import('./http.mjs').Req} req @param {import('./http.mjs').Res} res @param {string} root @param {string} rest
 * @param {{ translate?: (root: string) => Promise<TranslateLines | null>, transcribe?: Transcribe }} [options] where
 *   translation and transcription come from (none: nowhere)
 */
export async function captionRoutes(req, res, root, rest, { translate = async () => null, transcribe } = {}) {
  /* the subtitle row's edits of one source (subtitle-edits.mjs) */
  if (await subtitleEditRoutes(req, res, root, rest)) return true;
  if (rest === 'captions' && req.method === 'GET') {
    /* ADuDir (EP41 R5): with the project's fonts, so the editors set a project font the subtitle style names in its
       own file (film-subtitle.mjs filmSubtitleFaceCss) */
    const [captions, { fonts }] = await Promise.all([filmCaptions(root), projectFonts(root).catch(() => ({ fonts: [] }))]);
    json(res, 200, { ...captions, fonts });
    return true;
  }
  if (rest === 'captions/line' && req.method === 'PUT') {
    const { src, line, part, text, language } = /** @type {{ src?: unknown, line?: unknown, part?: unknown, text?: unknown, language?: unknown }} */ (await readJson(req));
    if (typeof src !== 'string' || typeof line !== 'number' || typeof text !== 'string') throw new HttpError(400, 'which line? { src, line, text }');
    if (part != null && !(typeof part === 'number' && Number.isInteger(part) && part >= 0)) throw new HttpError(400, `no such part of a line: ${String(part)}`);
    if (language != null && (typeof language !== 'string' || !isFilmSubtitleLanguage(language))) throw new HttpError(400, `no such subtitle language: ${String(language)}`);
    if (!inProject(root, src)) throw new HttpError(400, `${src} is not a file inside the project`);
    if (!(await setLine(root, src, line, text, language ?? undefined, part ?? undefined))) throw new HttpError(404, `${src} has no line starting at ${line} ms${part != null ? ` with a part ${part}` : ''}`);
    json(res, 200, { ok: true });
    return true;
  }
  if (rest === 'subtitles') {
    if (req.method === 'GET') { json(res, 200, { style: await readSubtitleStyle(root) }); return true; }
    if (req.method === 'PUT') {
      const body = /** @type {{ style?: unknown }} */ (await readJson(req));
      if (!isRecord(body.style)) throw new HttpError(400, 'which style? { style: { … } }');
      json(res, 200, { style: await writeSubtitleStyle(root, body.style) });
      return true;
    }
  }
  if (rest === 'subtitles/transcribe' && req.method === 'POST') {
    /* 内测资格 (总指挥 11-16 Mac 1.3.1), or AI 字幕 opened to everyone (总指挥 11-21: as the app's own channel, ai-local) */
    if (!betaAllowedFor(['ai-local'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    const { untranscribed } = await filmCaptions(root);
    /** @type {{ transcribed: string[], failed: { src: string, error: string }[] }} */
    const out = { transcribed: [], failed: [] };
    for (const src of untranscribed) {
      /* one made since the file changed is kept, unless it outlasts the file (filmCaptions): then it is not its own */
      if (await transcriptIsCurrent(root, src) && !(await outlastsItsFile(root, src))) continue;
      if (!transcribe) throw new HttpError(409, CONNECT_TRANSCRIBER, { code: 'no-transcriber' });
      try {
        await transcribe(root, src, controller.signal);
        out.transcribed.push(src);
      } catch (e) {
        if (/** @type {{ code?: unknown }} */ (e)?.code === 'not-connected') throw new HttpError(409, CONNECT_TRANSCRIBER, { code: 'no-transcriber' });
        if (controller.signal.aborted) throw e;
        out.failed.push({ src, error: String(/** @type {Error} */ (e)?.message ?? e) });
      }
    }
    json(res, out.failed.length && !out.transcribed.length ? 502 : 200, out);
    return true;
  }
  if (rest === 'subtitles/translate' && req.method === 'POST') {
    /* 内测资格, or translation opened to everyone (总指挥 11-21: ai-create, as closed-template:dialogue-translate) */
    if (!betaAllowedFor(['ai-create'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
    const { language } = /** @type {{ language?: unknown }} */ (await readJson(req));
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    try {
      const result = await translateFilmSubtitles(root, String(language ?? ''), { translate: await translate(root), signal: controller.signal });
      json(res, result.failed.length && !result.translated.length && !result.already ? 502 : 200, result);
    } catch (e) {
      if (e instanceof CaptionError) throw new HttpError(e.status, e.message, e.code ? { code: e.code } : undefined);
      throw e;
    }
    return true;
  }
  return false;
}

/** For an export: the project's cues and style in one read (the style as the person left it, or the default). @param {string} root */
export async function subtitlesForExport(root) {
  const [{ cues }, style, { fonts }] = await Promise.all([filmCaptions(root), readSubtitleStyle(root), projectFonts(root).catch(() => ({ fonts: [] }))]);
  /* ADuDir (EP41 R5): `fonts`, the project's, for a style naming one of them (filmSubtitleFaceCss) */
  return { cues, style: style ?? parseFilmSubtitleStyle(null), fonts };
}
