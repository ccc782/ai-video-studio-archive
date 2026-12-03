// ADuDir (EP41 P1): `adu-motion edit`: the film changed by what it is (clips, fades, words, cues), not by text patches:
// each edit checked whole before anything is written, said as what it changed, kept so it can be taken back, and
// written as the film's author's (`by: "author"` on what goes into a clip's overrides): the person's reset in Studio
// leaves it, and look does not call it a change made in Studio.
//
//   adu-motion edit '<op or [ops]>' [--why "…"] [--dry-run]
//   adu-motion edit --undo [--force]        take the last edit back (refused when the film changed since, unless --force)
//   adu-motion edit --log                   the edits kept
import { LinkedPath, plainProjectFile } from './adudir-plain-path.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { diffLines } from 'diff';
import { checkSidecarOp } from '../studio/server/adudir-sidecar-ops.mjs';
import { CUES_FILE, checkCue, cueFacts, cueFilmTime, parseCues, rowPlace } from './adudir-cues.mjs';
import { planMusic } from './adudir-music-fit.mjs';
import { retimeMoment } from './adudir-retime.mjs';
import { DUCK } from './adudir-duck-spec.mjs';
import { freshlyHeld, declarations, FILM_FILE, filmFpsOf, FILM_FPS, filmHtml, kindOf, readFilmFile, soundRole } from './film-doc.mjs';
import { upgradeHint } from './adudir-mcp/upgrade-hint.mjs';
import { TOOL_DIR } from './project-format.mjs';
import { revOf } from '../studio/server/adudir-film-document.mjs';
import { activateInstance, madeNow, pointSealedFile, readSealedIndex, unmakeTemplate } from './adudir-sealed.mjs';
import { paramEdit } from './film-params.mjs';
import { livePageParams, pageParamDecl } from './adudir-page-params.mjs';
import { trackMap, tracksStayed } from './adudir-track-map.mjs';
import { outsideAssistant } from './adudir-assistant-name.mjs';
import { BOX_KEY_ATTR, boxKeyProblems, boxKeysFrom, clipBoxKeys, splitBoxKeys } from './adudir-box-keys.mjs';
import { sourceProblem } from './adudir-ref-folders.mjs';

export const EDIT_HELP = `adu-motion edit '<op>' | '[<op>, …]' [--why "…"] [--dry-run] [--verbose]
adu-motion edit --undo [--force]   adu-motion edit --log
  (--verbose: a long attribute changed — box keys — in full; by default a line a clip: how many keys, on what.
   --undo says first which edit it takes back: when, by whom, why, its operations)

  Changes composition.html (and cues.json) by what they hold, all of a list or none of it, says what changed, and keeps
  it to take back. What it writes into a clip's overrides is marked the author's ("by": "author"): the person's
  "restore" in Studio leaves it, and look does not list it as changed in Studio. Ops:

    {"op":"move","clip":"vo-o8","at":8.2}                        a clip to a film second
    {"op":"trim","clip":"vo-o8","from":0.3,"to":4.1}             the part of its file it plays (its own seconds)
    {"op":"set","clip":"music-1","volume":0.8,"speed":1.1}       volume (0–4), speed
    {"op":"fade","clip":"music-1","in":0.3,"out":1.6}            its fades (0, 0 takes them off)
    {"op":"attr","clip":"music-1","name":"data-adudir-duck","value":"{…}"}   an attribute (null takes it off)
    {"op":"add","clip":{"id":"p1","src":"pages/p1.html","at":3},"track":"top"}   a clip on a new track over everything
                                                                 ("new": under everything; a number: that track, 0 on top;
                                                                 none or "free": the track its kind plays on where nothing
                                                                 plays then, else a new one — a picture on top)
    {"op":"move","clip":"p1","track":"top"}                         to another track (a number, "top", "new", or "free": a track
                                                                 of its kind with nothing there then, else a new one); with at too
    {"op":"track","from":3,"to":0}                                a track's place (0 is on top); {"from":2,"remove":true}: an
                                                                 empty one off (a track an edit empties goes by itself)
    {"op":"box","clip":"talk-02","left":120,"top":300,"width":840,"height":1120,"css":{"border-radius":"32px","object-fit":"cover"}}
                                                                 where a video / still / page sits and its look (rotate,
                                                                 opacity, filter…): footage framed as it is, never made again
    {"op":"box","clip":"talk-02","keys":[{"t":0,"left":40,"top":900,"width":600,"height":800},
       {"t":3.5,"left":40,"ease":"ease-in-out"},{"t":4.3,"left":420,"top":120,"width":360,"height":480,"radius":24}]}
                                                                 its box over time: each pose a keyframe (t: seconds from
                                                                 where the clip starts on the film) in the channels it names
                                                                 — left top width height rotate radius — its ease how it
                                                                 goes on to the next; or as an element's keys ({"v":1,"x":
                                                                 [{"t":…,"value":…}]…}, x y w h r radius). "keys": null
                                                                 takes them off. Without a box yet, the first pose is its box
    {"op":"split","clip":"talk-02","at":45.2}                     the clip cut in two at a film second ("id": the second's;
                                                                 else <id>-2): its file's part, fades, box keys and cues
                                                                 shared out — to change its box from there on, say
    {"op":"text","clip":"s00","at":"#title","text":"…"}          an element's words in a page clip ("n": which match)
    {"op":"style","clip":"s00","at":"#title","style":{"color":"#fff"}}      an element's CSS (a value null takes it off)
    {"op":"fps","fps":60}                                        the film's frame rate (23.976 … 120, or "auto": as the footage is)
    {"op":"stage","ratio":"3:4"}                                 the picture's shape (16:9 9:16 1:1 4:5 3:4, the short side
                                                                 kept; or "w" / "h" in px): what has a box keeps its place
                                                                 in the picture, scaled as it narrowed — as the editor does
    {"op":"param","clip":"主画面","name":"prompt","value":"…"}     a page's parameter (its window.film.params: the words,
                                                                 colours, numbers a template is made to change), checked
                                                                 against what the page declares; null: back to its default.
                                                                 The same value the properties panel sets
    {"op":"add","clip":{"id":"sfx-1","src":"assets/audio/sfx/pop.flac","at":12},"track":3}   a clip (track: index or "new")
    {"op":"remove","clip":"sfx-1"}
    {"op":"replace","clip":"sfx-1","src":"assets/audio/sfx/whoosh.flac"}   another file in the clip, the same kind: where it
                                                                 plays, how long, its volume, track and fades stay; it plays
                                                                 from the new file's start (trim to change that; "keep":"time"
                                                                 keeps the part it plays: the same footage, another encoding)
    {"op":"cue","name":"burst","word":"偷偷","clip":"vo-o8"}     a cue (adu-motion cues --help); "remove": true takes it off
    {"op":"music","src":"assets/audio/music/x.mp3","hits":[…]}  the music cut to the story: each hit a cut (a second or a cue)
                                                                 playing it so that {"bar":76,"on":"fire"} lands on a cue, or
                                                                 {"quiet":true} / {"section":3} / {"src":12.3} / {"tail":true};
                                                                 another song from a hit on: {"at":"broll","song":"assets/audio/
                                                                 music/b.mp3"} (from its bar 1 unless it says), back the same way
    {"op":"revoice"}                                             lines voiced again (adu-motion get tts --script): each one's
                                                                 clip to its new take and length, what follows moved by the difference
    {"op":"shift","from":42,"by":1.5,"extend":"s07"}             everything from 42 s on later by 1.5 s (earlier when by < 0:
                                                                 the stretch it closes must hold no clip's start); "extend":
                                                                 the clip across 42 s plays that much longer; cues set by
                                                                 hand move as the film does (the retime rule). A clip
                                                                 starting at 42 s moves (a millisecond either side too)
    {"op":"ripple","clip":"s05","by":-0.166}                      the clip that much shorter at its end (longer when by > 0),
                                                                 what starts at or after its end moves up as much
  Two clips of one track playing at once are refused (one the film had before stays as it is); track numbers as the ops name them.`;

const hash = (text) => createHash('sha1').update(text ?? '').digest('hex').slice(0, 16);
const r3 = (n) => Math.round(n * 1000) / 1000;
const fin = (n) => typeof n === 'number' && Number.isFinite(n);

class EditProblem extends Error {}
const fail = (message) => { throw new EditProblem(message); };

/** Where each clip is: id → { track, index, row }. */
function clipsById(doc) {
  const map = new Map();
  doc.tracks.forEach((t, ti) => t.clips.forEach((row, ci) => { if (row.id) map.set(row.id, { ti, ci, row }); }));
  return map;
}

/** An override entry of the author's for `target` in the clip's list: put before the person's, replacing the author's. */
function authorEntry(row, target, patch) {
  const list = Array.isArray(row.overrides) ? [...row.overrides] : [];
  const same = (o) => o?.by === 'author' && o.at === target.at && (o.n ?? null) === (target.n ?? null) && !o.when;
  const i = list.findIndex(same);
  const before = i >= 0 ? list[i] : null;
  const next = { ...(before ?? {}), at: target.at, ...(target.n != null ? { n: target.n } : {}), ...patch, by: 'author' };
  if (next.style) { for (const [k, v] of Object.entries(next.style)) if (v === null || v === '') delete next.style[k]; if (!Object.keys(next.style).length) delete next.style; }
  if (next.text === null) delete next.text;
  const empty = !Object.keys(next).some((k) => !['at', 'n', 'by'].includes(k));
  if (i >= 0) list.splice(i, 1);
  if (!empty) {
    /* before the person's entries for the same element: theirs is applied after, and wins */
    const theirs = list.findIndex((o) => o?.by !== 'author' && o?.at === target.at);
    list.splice(theirs >= 0 ? theirs : list.length, 0, next);
  }
  if (list.length) row.overrides = list; else delete row.overrides;
}

/**
 * The ops applied to `doc` (film-doc, changed in place) and `cues` ({ v, cues }), in order; throws the first problem.
 * @param {{ tracks: { clips: any[] }[] }} doc @param {{ v: 1, cues: any[] }} cues @param {any[]} ops
 */
export function applyEdits(doc, cues, ops, ctx = {}) {
  const held = new Set(doc.tracks.filter((t) => t.clips.length));
  const was = overlapPairs(doc), pieces = new Set();
  for (const [k, op] of ops.entries()) {
    const where = ops.length > 1 ? `op ${k + 1} (${op?.op ?? '?'}): ` : '';
    try { applyOne(doc, cues, op, { ...ctx, pieces }); } catch (e) { if (e instanceof EditProblem) throw new EditProblem(where + e.message); throw e; }
  }
  /* 总负责 11-14 (对比窗口 #25): two clips of one track playing at once, which this edit made so (a shift that left one
     behind), refused: which one shows is anyone's guess. One the film had before is left as it is; the music's own pieces
     (op music) meet where they fade into each other */
  const made = [...overlapPairs(doc).values()].filter((x) => !was.has(x.key) && !(pieces.has(x.a.id) && pieces.has(x.b.id)));
  if (made.length) {
    const said = made.slice(0, 4).map((x) => `${x.a.id} (${x.a.from}–${x.a.to} s) and ${x.b.id} (${x.b.from}–${x.b.to} s) on track ${x.track} would play at once, ${x.overlap} s`);
    fail(`${said.join('; ')}${made.length > 4 ? `; and ${made.length - 4} more` : ''}: move one (or to another track), or trim it; {"op":"ripple","clip":"…","by":-0.2} makes a clip shorter and moves what follows it up`);
  }
  /* Aripu-运维 11-13: a track this edit left empty (its clips moved or removed) goes with it */
  doc.tracks = doc.tracks.filter((t) => t.clips.length || !held.has(t));
}

/** Where a clip plays on the film, [from, to) seconds; its end not written: not known (null). */
function span(row) {
  const p = rowPlace(row);
  return Number.isFinite(p.length) ? [p.at, p.at + p.length] : null;
}
/**
 * 总负责 11-14 (对比窗口 #33 / #38: a shift moved the clips and the cues, and the music's `data-adudir-duck` stayed: its
 * `over` stretches — music up under the B-roll, down under the template's name, the end — at the old seconds, on each of
 * the six pieces of the music): every clip's duck, its film seconds (`over`, `from`, `to`) put where they now are.
 * `stretch` gives an over stretch's new [from, to] (null: gone), `point` a from / to. Returns the clips changed, each
 * with how many stretches moved.
 * @param {{ tracks: { clips: any[] }[] }} doc @param {(o: [number, number]) => [number, number] | null} stretch
 * @param {(t: number) => number} point @param {string} [skip] a clip whose own duck stays (the one moved)
 */
function retimeDucks(doc, stretch, point, skip) {
  const changed = [];
  for (const t of doc.tracks) for (const row of t.clips) {
    const raw = row.attrs?.[DUCK];
    if (typeof raw !== 'string' || row.id === skip) continue;
    let own;
    try { own = JSON.parse(raw); } catch { continue; }
    if (!own || typeof own !== 'object' || own.v !== 1) continue;
    let n = 0;
    const next = { ...own };
    if (Array.isArray(own.over)) {
      next.over = own.over.flatMap((o) => {
        if (!Array.isArray(o) || o.length !== 3 || !o.every(fin)) return [o];
        const to = stretch([o[0], o[1]]);
        if (!to || !(to[1] - to[0] > 0.001)) { n++; return []; }
        if (to[0] !== o[0] || to[1] !== o[1]) n++;
        return [[r3(Math.max(0, to[0])), r3(to[1]), o[2]]];
      });
    }
    for (const key of ['from', 'to']) if (fin(own[key])) { const v = r3(Math.max(0, point(own[key]))); if (v !== own[key]) { next[key] = v; n++; } }
    if (fin(next.from) && fin(next.to) && !(next.to > next.from)) { delete next.from; delete next.to; }
    if (!n) continue;
    row.attrs = { ...row.attrs, [DUCK]: JSON.stringify(next) };
    changed.push(`${row.id}（${n} 处）`);
  }
  return changed;
}

/** Two spans meeting by more than a frame's rounding (2 ms): the seconds they share, else 0. */
const shared = (a, b) => { const o = Math.min(a[1], b[1]) - Math.max(a[0], b[0]); return o > 0.002 ? r3(o) : 0; };

/** Each two clips of one track that play at once (by id). */
function overlapPairs(doc) {
  const out = new Map();
  doc.tracks.forEach((t, ti) => {
    const placed = t.clips.filter((c) => c.id).map((c) => ({ c, s: span(c) })).filter((x) => x.s).sort((x, y) => x.s[0] - y.s[0]);
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length && placed[j].s[0] < placed[i].s[1]; j++) {
      const overlap = shared(placed[i].s, placed[j].s);
      if (!overlap) continue;
      const [a, b] = [placed[i], placed[j]], key = [a.c.id, b.c.id].sort().join('\u0000');
      out.set(key, { key, track: ti, overlap, a: { id: a.c.id, from: r3(a.s[0]), to: r3(a.s[1]) }, b: { id: b.c.id, from: r3(b.s[0]), to: r3(b.s[1]) } });
    }
  });
  return out;
}

/**
 * 总负责 11-14 (对比窗口 #29): the track a clip added with no track goes to — the one its kind already plays on (a page
 * with the pages, the folder it is in first) where nothing of it plays then; else a picture over everything ("top"), a
 * sound under everything. Not under everything for a picture: a page put under the film's background never shows.
 */
function homeTrack(doc, row) {
  const kind = kindOf(row), me = span(row), folder = (src) => String(src ?? '').replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const fits = doc.tracks.map((t, i) => ({ t, i, kin: t.clips.filter((c) => kindOf(c) === kind) }))
    .filter((x) => x.kin.length && (!me || x.t.clips.every((c) => { const s = span(c); return !s || !shared(s, me); })));
  const pick = fits.find((x) => x.kin.some((c) => folder(c.src) === folder(row.src))) ?? fits[0];
  if (pick) return { track: pick.t, index: pick.i, with: pick.kin[0].id };
  return { track: null, index: kind === 'sound' ? 'new' : 'top' };
}

/** the track an op names: a number (0 is on top), "top" (a new one over everything), "new" (a new one under everything) */
function trackFor(doc, track) {
  if (track === 'top') { const t = { clips: [] }; doc.tracks.unshift(t); return t; }
  if (track === 'new' || track === undefined) { const t = { clips: [] }; doc.tracks.push(t); return t; }
  if (!Number.isInteger(track) || track < 0 || track >= doc.tracks.length) fail(`track is 0–${doc.tracks.length - 1} (0 is on top), "top" (a new track over everything), "new" (a new one under everything) or "free" (one of its kind free then)`);
  return doc.tracks[track];
}

/** Where the film ends: its last clip's end (a clip whose end is not written counts from where it starts). */
function filmEnd(doc) {
  let end = 0;
  for (const t of doc.tracks) for (const row of t.clips) {
    const p = rowPlace(row);
    end = Math.max(end, p.at + (Number.isFinite(p.length) ? p.length : 0));
  }
  return end;
}

/** A cue's film second (a number is one already), from the film as this edit has it so far. */
function cueTime(doc, cues, read, x, what) {
  if (typeof x === 'number') return x;
  if (typeof x !== 'string') fail(`${what} is a film second or a cue's name`);
  const rows = new Map(doc.tracks.flatMap((t) => t.clips).filter((c) => c.id).map((c) => [c.id, c]));
  const cue = cues.cues.find((c) => c.name === x);
  if (!cue) fail(`no cue ${x} (adu-motion cues)`);
  const [fact] = cueFacts({ cues: [cue] }, rows, read);
  if (fact.status === 'lost') fail(`cue ${x}: ${fact.why}`);
  const t = cueFilmTime(fact, fact.clip && rows.get(fact.clip) ? rowPlace(rows.get(fact.clip)) : null);
  if (t == null) fail(`cue ${x} is not where its clip plays`);
  return t;
}

function applyOne(doc, cues, op, ctx = {}) {
  if (!op || typeof op !== 'object' || typeof op.op !== 'string') fail('each op is {"op": …}');
  const byId = clipsById(doc);
  const clip = (id) => { const c = byId.get(id); if (!c) fail(`no clip "${id}" in ${FILM_FILE}`); return c; };
  switch (op.op) {
    case 'move': {
      const { row, ti, ci } = clip(op.clip);
      if (op.at === undefined && op.track === undefined) fail('move: at (a film second) and / or track (a number, "top", "new" or "free")');
      if (op.at !== undefined) {
        if (!fin(op.at) || op.at < 0) fail('at is a film second, 0 or more');
        const was = span(row), by = r3(op.at) - (row.at ?? 0);
        row.at = r3(op.at);
        /* 对比窗口 #33: a stretch of the music's duck that lies in the clip (music up under this B-roll) goes with it; not
           when the music itself moves (its duck is the film's seconds of what it plays under) */
        if (was && Math.abs(by) > 1e-9 && !(kindOf(row) === 'sound' && soundRole(row.src) === 'music')) {
          const TOL = 1e-3, inside = ([a, b]) => a >= was[0] - TOL && b <= was[1] + TOL;
          const moved = retimeDucks(doc, (o) => (inside(o) ? [o[0] + by, o[1] + by] : o), (t) => t, row.id);
          if (moved.length) ctx.said?.push(`  配乐压低区间跟着 ${op.clip} 移动：${moved.join('、')}`);
        }
      }
      /* Aripu-运维 11-13 (A1: a page under the talking head, no way to lift it): to another track, as it is */
      if (op.track === 'free') {
        /* 总负责 11-14 (#39): where it is now, when nothing of its kind plays there then; else a track of its kind free then */
        const from = doc.tracks[ti]; from.clips.splice(ci, 1);
        const me = span(row), fitsHere = !me || from.clips.every((c) => { const x = span(c); return !x || !shared(x, me); });
        if (fitsHere) { from.clips.splice(ci, 0, row); return; }
        const home = homeTrack(doc, row);
        if (home.track) home.track.clips.push(row); else if (home.index === 'top') doc.tracks.unshift({ clips: [row] }); else doc.tracks.push({ clips: [row] });
        ctx.said?.push(`  ${op.clip}  track free：${home.track ? `放进第 ${home.index} 轨` : '没有空着的同类轨，放在新轨'}`);
      } else if (op.track !== undefined) { const from = doc.tracks[ti]; from.clips.splice(ci, 1); trackFor(doc, op.track).clips.push(row); }
      return;
    }
    /* Aripu-运维 11-13: a track's place among the others (0 is on top), or an empty one taken off */
    case 'track': {
      if (!Number.isInteger(op.from) || op.from < 0 || op.from >= doc.tracks.length) fail(`from is a track, 0–${doc.tracks.length - 1} (0 is on top)`);
      if (op.remove === true) { if (doc.tracks[op.from].clips.length) fail(`track ${op.from} holds clips: move or remove them first`); doc.tracks.splice(op.from, 1); return; }
      if (!Number.isInteger(op.to) || op.to < 0 || op.to >= doc.tracks.length) fail(`to is where it goes, 0–${doc.tracks.length - 1} (0 is on top)`);
      const [t] = doc.tracks.splice(op.from, 1);
      doc.tracks.splice(op.to, 0, t);
      return;
    }
    case 'trim': {
      const { row } = clip(op.clip);
      const time = Array.isArray(row.time) ? [...row.time] : [0, undefined];
      if (op.from !== undefined) { if (!fin(op.from) || op.from < 0) fail('from is a second of its file, 0 or more'); time[0] = op.from; }
      if (op.to !== undefined) { if (!fin(op.to)) fail('to is a second of its file'); time[1] = op.to; }
      if (time[1] !== undefined && !(time[1] > (time[0] ?? 0))) fail('to has to be after from');
      row.time = time[1] === undefined ? [time[0]] : time;
      return;
    }
    case 'set': {
      const { row } = clip(op.clip);
      if (op.volume !== undefined) { if (!fin(op.volume) || op.volume < 0 || op.volume > 4) fail('volume is 0 to 4'); row.volume = op.volume; }
      if (op.speed !== undefined) { if (!fin(op.speed) || op.speed <= 0 || op.speed > 16) fail('speed is above 0, up to 16'); if (kindOf(row) === 'page') fail('a page has no speed'); row.speed = op.speed; }
      return;
    }
    case 'fade': {
      const { row } = clip(op.clip);
      const fade = [op.in ?? 0, op.out ?? 0];
      if (!fade.every((v) => fin(v) && v >= 0)) fail('in and out are seconds, 0 or more');
      const rest = (row.overrides ?? []).filter((o) => o?.at !== undefined);
      row.overrides = fade[0] > 0 || fade[1] > 0 ? [{ fade: fade.map(r3), by: 'author' }, ...rest] : rest;
      if (!row.overrides.length) delete row.overrides;
      return;
    }
    case 'attr': {
      const { row } = clip(op.clip);
      if (typeof op.name !== 'string' || !/^data-[a-z0-9-]+$/.test(op.name)) fail('name is a data- attribute (data-adudir-duck, …)');
      if (op.value !== null && typeof op.value !== 'string') fail('value is text, or null to take it off');
      const attrs = { ...(row.attrs ?? {}) };
      if (op.value === null) delete attrs[op.name]; else attrs[op.name] = op.value;
      if (Object.keys(attrs).length) row.attrs = attrs; else delete row.attrs;
      return;
    }
    /* F8 (阿杜-模板制作 11-12): a clip's own place and look on the picture — where a video, a still or a page sits (left, top,
       width, height in stage px; rotate in degrees) and its CSS (border-radius, object-fit, opacity, filter, …): the
       person's footage put in a frame as it is, never cut or made again into a new file. box: null — the whole stage again */
    case 'box': {
      const { row } = clip(op.clip);
      if (kindOf(row) === 'sound') fail(`${op.clip} is a sound: it has no place on the picture`);
      if (op.box === null) delete row.box;
      const box = op.box === null ? {} : { ...(row.box ?? {}) };
      for (const [key, field] of [['left', 'x'], ['top', 'y'], ['width', 'w'], ['height', 'h'], ['rotate', 'r']]) {
        if (op[key] === undefined) continue;
        if (op[key] === null && field === 'r') { delete box.r; continue; }
        if (!fin(op[key]) || ((field === 'w' || field === 'h') && op[key] <= 0)) fail(`${key} is ${field === 'r' ? 'degrees' : 'stage px'}${field === 'w' || field === 'h' ? ', above 0' : ''}`);
        box[field] = r3(op[key]);
      }
      if (op.box !== null && Object.keys(box).length) {
        if (!fin(box.x) || !fin(box.y)) fail('a place needs left and top (stage px from the picture\'s top-left)');
        row.box = box;
      }
      if (op.css !== undefined) {
        if (!op.css || typeof op.css !== 'object' || Array.isArray(op.css)) fail('css is {"property": value, …} (null takes one off)');
        const now = new Map(declarations(row.style ?? ''));
        for (const [name, value] of Object.entries(op.css)) {
          const prop = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
          if (!/^-?[a-z][a-z0-9-]*$/.test(prop)) fail(`css: ${name} is not a property`);
          if (['left', 'top', 'width', 'height', 'rotate'].includes(prop)) fail(`css: ${prop} is set by left / top / width / height / rotate`);
          if (['position', 'inset', 'right', 'bottom', 'margin', 'transform', 'translate', 'scale', 'z-index', 'visibility', 'display'].includes(prop) || /^(animation|transition)(-|$)/.test(prop)) fail(`css: ${prop} is the film's own (it places and times the clip); what moves is a page`);
          if (value === null || value === '') { now.delete(prop); continue; }
          if (typeof value !== 'string' && !fin(value)) fail(`css: ${prop} is text or a number`);
          if (/[;{}<>]/.test(String(value))) fail(`css: ${prop}'s value cannot hold ; { } < >`);
          now.set(prop, String(value));
        }
        const style = [...now].map(([k, v]) => `${k}: ${v}`).join('; ');
        if (style) row.style = style; else delete row.style;
      }
      /* 总负责 11-13 (#8): its box over time (adudir-box-keys.mjs), on the clip as data-adudir-box-keys */
      if (op.box === null || op.keys === null) { if (row.attrs) { delete row.attrs[BOX_KEY_ATTR]; if (!Object.keys(row.attrs).length) delete row.attrs; } }
      if (op.keys !== undefined && op.keys !== null) {
        if (op.box === null) fail('box: null takes the box off; keys move one');
        let keys;
        try { keys = boxKeysFrom(op.keys); } catch (e) { fail(e.message); }
        const problems = boxKeyProblems(keys, `${op.clip}'s keys: `);
        if (problems.length) fail(problems[0]);
        /* no box yet: the first value of each channel is its box (where it is before the first keyframe) */
        if (!row.box) {
          const first = (ch) => keys[ch]?.[0]?.value;
          if (!fin(first('x')) || !fin(first('y'))) fail('a clip without a box yet needs left and top in its keys (or a box: left / top first)');
          row.box = { x: r3(first('x')), y: r3(first('y')), ...(fin(first('w')) ? { w: r3(first('w')) } : {}), ...(fin(first('h')) ? { h: r3(first('h')) } : {}) };
        }
        row.attrs = { ...(row.attrs ?? {}), [BOX_KEY_ATTR]: JSON.stringify(keys) };
      }
      if (op.box === undefined && op.css === undefined && op.keys === undefined && !['left', 'top', 'width', 'height', 'rotate'].some((k) => op[k] !== undefined)) fail('box: left / top / width / height / rotate, css, keys, or box: null');
      return;
    }
    /* 总负责 11-13 (#8, #10): a clip cut in two at a film second — the first part ends there, the second plays on from
       the same moment of its file. Its fades, entrance and exit, box keys and cues are shared out: what is the clip's
       start stays with the first, what is its end goes with the second */
    case 'split': {
      const { row, ti, ci } = clip(op.clip);
      if (kindOf(row) === 'page') fail(`${op.clip} is a page: its own seconds start with its clip (cut its page in two instead)`);
      if (!fin(op.at)) fail('at is the film second to cut at');
      const p = rowPlace(row);
      const cut = op.at - p.at;
      if (!(cut > 0.01) || (Number.isFinite(p.length) && cut > p.length - 0.01)) fail(`at has to be inside ${op.clip} (${r3(p.at)}–${Number.isFinite(p.length) ? r3(p.at + p.length) : 'its end'} s)`);
      const id = op.id ?? (() => { for (let n = 2; ; n++) if (!byId.has(`${op.clip}-${n}`)) return `${op.clip}-${n}`; })();
      if (typeof id !== 'string' || !/^[\w\u4e00-\u9fff-]{1,80}$/.test(id) || byId.has(id)) fail(`id "${id}" is taken or not a clip id`);
      const mid = r3(p.from + cut * p.speed);
      const second = structuredClone(row);
      second.id = id;
      second.at = r3(op.at);
      second.time = Array.isArray(row.time) && row.time.length === 2 ? [mid, row.time[1]] : [mid];
      row.time = [p.from, mid];
      /* fades: in with the first, out with the second */
      const fadeOf = (r) => (r.overrides ?? []).find((o) => o?.at === undefined && Array.isArray(o.fade));
      const f1 = fadeOf(row), f2 = fadeOf(second);
      if (f1) f1.fade = [f1.fade[0], 0];
      if (f2) f2.fade = [0, f2.fade[1]];
      for (const r of [row, second]) if (r.overrides) { r.overrides = r.overrides.filter((o) => !(o?.at === undefined && Array.isArray(o.fade) && !o.fade[0] && !o.fade[1])); if (!r.overrides.length) delete r.overrides; }
      /* the entrance and what comes in with it stay with the first; the exit goes with the second */
      const drop = (r, names) => { if (!r.attrs) return; for (const n of names) delete r.attrs[n]; if (!Object.keys(r.attrs).length) delete r.attrs; };
      drop(row, ['data-adudir-out']);
      drop(second, ['data-adudir-in', 'data-adudir-transition', 'data-adudir-dissolve-from', 'data-adudir-dissolve-duration']);
      /* its box keys: each part's own, from its own start */
      let keys = null;
      try { keys = clipBoxKeys(row); } catch { keys = null; }
      if (keys) {
        const [a, b] = splitBoxKeys(keys, cut);
        for (const [r, k] of [[row, a], [second, b]]) { if (k) r.attrs = { ...(r.attrs ?? {}), [BOX_KEY_ATTR]: JSON.stringify(k) }; else drop(r, [BOX_KEY_ATTR]); }
      }
      doc.tracks[ti].clips.splice(ci + 1, 0, second);
      /* its cues: one at its end, or on a word or bar after the cut, is the second part's now */
      const rows = new Map([[op.clip, { ...row, time: Array.isArray(second.time) && second.time.length === 2 ? [p.from, second.time[1]] : [p.from] }]]);
      const mine = cues.cues.filter((c) => c.clip === op.clip);
      const facts = ctx.read && mine.length ? cueFacts({ cues: mine }, rows, ctx.read) : [];
      mine.forEach((c, i) => {
        if (c.edge === 'end') { c.clip = id; return; }
        const source = facts[i]?.source;
        if (fin(source) && source >= mid - 1e-6) c.clip = id;
      });
      return;
    }
    case 'text': case 'style': {
      const { row } = clip(op.clip);
      if (kindOf(row) !== 'page') fail(`${op.clip} is not a page: words and CSS are a page's elements (a clip's own place and look on the picture: box)`);
      if (typeof op.at !== 'string' || !op.at) fail('at is the element\'s CSS selector (#title)');
      if (op.n !== undefined && !(Number.isInteger(op.n) && op.n > 0)) fail('n is which match, from 1');
      if (op.op === 'text') {
        if (op.text !== null && (typeof op.text !== 'string' || op.text.length > 2000)) fail('text is words (up to 2000), or null to take the change off');
        authorEntry(row, { at: op.at, n: op.n }, { text: op.text });
      } else {
        if (!op.style || typeof op.style !== 'object' || Array.isArray(op.style)) fail('style is {"property": value, …}');
        const prev = (row.overrides ?? []).find((o) => o?.by === 'author' && o.at === op.at && (o.n ?? null) === (op.n ?? null))?.style ?? {};
        authorEntry(row, { at: op.at, n: op.n }, { style: { ...prev, ...op.style } });
      }
      return;
    }
    case 'stage': {
      /* F17 (阿杜-模板制作 11-13: 「画面尺寸只能在剪辑器里切换，我这边改不了」): the shape the person chose, as the editor's
         画布比例 does it (stage-ratio.ts): the short side kept; a clip with a box keeps where it sits (its middle at the
         same share of each side) and is scaled as the picture narrowed; one without fills the new picture as before */
      const from = doc.stage ?? { w: 1920, h: 1080 };
      const even = (/** @type {number} */ n) => Math.max(2, Math.round(n / 2) * 2);
      let next;
      if (op.ratio !== undefined) {
        const m = /^(\d{1,2}):(\d{1,2})$/.exec(String(op.ratio));
        if (!m || !+m[1] || !+m[2]) fail('ratio is like "3:4" (16:9, 9:16, 1:1, 4:5, 3:4)');
        const r = +m[1] / +m[2], short = Math.min(from.w, from.h);
        next = r >= 1 ? { w: even(short * r), h: even(short) } : { w: even(short), h: even(short / r) };
      } else if (Number.isInteger(op.w) && Number.isInteger(op.h) && op.w >= 16 && op.h >= 16 && op.w <= 8192 && op.h <= 8192) next = { w: op.w, h: op.h };
      else fail('stage: a ratio ("3:4"), or w and h in whole px (16–8192)');
      if (next.w === from.w && next.h === from.h) return;
      const kx = next.w / from.w, ky = next.h / from.h, k = Math.min(kx, ky);
      let moved = 0;
      for (const t of doc.tracks) {
        if (t.locked) continue;
        for (const row of t.clips) {
          const b = row.box;
          if (!b || kindOf(row) === 'sound' || !fin(b.x) || !fin(b.y)) continue;
          if (fin(b.w) && fin(b.h)) {
            const cx = (b.x + b.w / 2) * kx, cy = (b.y + b.h / 2) * ky, nw = b.w * k, nh = b.h * k;
            row.box = { ...b, x: r3(cx - nw / 2), y: r3(cy - nh / 2), w: r3(nw), h: r3(nh) };
          } else row.box = { ...b, x: r3(b.x * kx), y: r3(b.y * ky), ...(fin(b.w) ? { w: r3(b.w * k) } : {}), ...(fin(b.h) ? { h: r3(b.h * k) } : {}) };
          moved++;
        }
      }
      doc.stage = { ...doc.stage, w: next.w, h: next.h };
      ctx.said?.push(`  画布 ${from.w}×${from.h} → ${next.w}×${next.h}${moved ? `（${moved} 个画面按新画布挪了位置）` : ''}`);
      return;
    }
    case 'fps': {
      /* F17 (阿杜-模板制作 11-13): the film's frame rate, as the collaboration directory's {"op":"fps"} and the editor set it */
      const fps = filmFpsOf(op.fps);
      if (fps === undefined) fail(`fps is ${FILM_FPS.join(', ')} or "auto" (as the footage is)`);
      doc.fps = fps; /* editDiff says it (fps: — → 60) */
      return;
    }
    case 'param': {
      /* F10 (阿杜-模板制作 11-13): what the properties panel sets — the clip's :root entry (film-params withParams) */
      const { row } = clip(op.clip);
      if (kindOf(row) !== 'page') fail(`${op.clip} is not a page: parameters are a page's (window.film.params)`);
      if (typeof op.name !== 'string' || !op.name) fail('name is the parameter\'s name, as the page declares it');
      if (!('value' in op)) fail('value is the new value (null: back to its default)');
      const page = String(row.src).split(/[?#]/)[0];
      /* F11: read off the page as the properties panel reads it (liveParamDecls), else from its text */
      const decl = ctx.decls?.get(page) ?? (ctx.read ? pageParamDecl(page, ctx.read) : null);
      if (!decl) fail(`${op.clip}: its page ${page} cannot be read`);
      if (!decl.params.length) fail(`${op.clip} declares no parameters (window.film.params)${decl.problems.length ? `: ${decl.problems.join('; ')}` : ''}: its words and CSS change with text / style`);
      if ((row.overrides ?? []).some((o) => o?.at === ':root' && !o.n && !o.when && o.lock)) fail(`${op.clip}: its parameters are locked in the properties panel`);
      let next;
      try { next = paramEdit(row.overrides, decl.params, { name: op.name, value: op.value }); } catch (e) { fail(/** @type {Error} */ (e).message); }
      if (next.length) row.overrides = next; else delete row.overrides;
      return;
    }
    case 'add': {
      if (!op.clip || typeof op.clip !== 'object' || typeof op.clip.src !== 'string') fail('clip is {"id", "src", "at", …} as composition.html holds it');
      const row = structuredClone(op.clip);
      /* Aripu-运维 11-13 (A1: 「<undefined> in a track」 twice): a src as composition.html writes it, with its part of the file
         (#t=in,out), or from / to: kept as the clip's time */
      const part = /^([^#]*)#t=(\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?$/.exec(row.src);
      if (part) { row.src = part[1]; if (row.time === undefined) row.time = part[3] !== undefined ? [Number(part[2]), Number(part[3])] : [Number(part[2])]; }
      /* 总负责 11-13: a file outside the project and its reference folders (`assets/ref/r1/../../…`) is refused */
      if (ctx.root) { const wrong = sourceProblem(ctx.root, row.src); if (wrong) fail(wrong); }
      if (row.from !== undefined || row.to !== undefined) {
        if (!fin(row.from ?? 0) || (row.to !== undefined && !fin(row.to))) fail('from / to are seconds of the file');
        if (row.time === undefined) row.time = row.to !== undefined ? [row.from ?? 0, row.to] : [row.from];
        delete row.from; delete row.to;
      }
      if (!kindOf(row)) fail(`${row.src}: not a clip's file — a page (.html), a video (.mp4 .mov …), a still (.png .jpg …) or a sound (.wav .m4a .mp3 …); e.g. {"op":"add","clip":{"id":"t2","src":"assets/a.mov#t=1.9,9.3","at":1.47},"track":"top"}`);
      if (row.id !== undefined && byId.has(row.id)) fail(`a clip "${row.id}" is there already`);
      // F8 (11-12): the first track's pictures are on top (MANUAL): "top" a new track over everything (a page over the
      // talking head), "new" a new one under everything (a background)
      /* 总负责 11-14 (#39: 23 clips with "new" made 13 tracks): "free" says it — a track of its kind free then, else a new one */
      if (op.track === undefined || op.track === 'free') {
        const home = homeTrack(doc, row), how = op.track === 'free' ? 'track free' : '没写 track';
        if (home.track) { home.track.clips.push(row); ctx.said?.push(`  ${row.id ?? row.src}  ${how}：放进第 ${home.index} 轨，和 ${home.with} 这些同类片段一起`); }
        else if (home.index === 'top') { doc.tracks.unshift({ clips: [row] }); ctx.said?.push(`  ${row.id ?? row.src}  ${how}：同类片段的轨在这段时间都有片子，放在最上面的新轨（第 0 轨）`); }
        else doc.tracks.push({ clips: [row] });
      } else if (op.track === 'top') doc.tracks.unshift({ clips: [row] });
      else if (op.track === 'new') doc.tracks.push({ clips: [row] });
      else {
        if (!Number.isInteger(op.track) || op.track < 0 || op.track >= doc.tracks.length) fail(`track is 0–${doc.tracks.length - 1} (0 is on top), "top" (a new track over everything), "new" (a new one under everything) or "free" (one of its kind free then)`);
        doc.tracks[op.track].clips.push(row);
      }
      return;
    }
    case 'remove': {
      const { ti, ci } = clip(op.clip);
      doc.tracks[ti].clips.splice(ci, 1);
      return;
    }
    /* C16 (c5, a2 11-10): swap a sound effect, a picture, a video for another, one step (not remove + add) */
    case 'replace': {
      const { row } = clip(op.clip);
      if (typeof op.src !== 'string' || !op.src.trim() || /^[a-z][a-z0-9+.-]*:/i.test(op.src) || op.src.startsWith('/') || op.src.split(/[/\\]/).includes('..')) fail('src is a file of the project (assets/audio/sfx/x.flac)');
      const src = op.src.split(/[?#]/)[0];
      if (ctx.root) { const wrong = sourceProblem(ctx.root, src); if (wrong) fail(wrong); }
      if (ctx.exists && !ctx.exists(src)) fail(`${src}: no such file in the project`);
      const was_ = kindOf(row), now_ = kindOf({ ...row, src });
      /* Aripu-运维 11-13: a video's sound alone (or a sound's video) is the same clip: allowed between those two */
      const av = new Set(['video', 'sound']);
      if (now_ !== was_ && !(av.has(String(was_)) && av.has(String(now_)))) fail(`${op.clip} is a ${was_}: its file is replaced by another ${was_}${was_ === 'video' || was_ === 'sound' ? ' or a sound / video' : ''} (${src} is a ${now_ ?? 'file of no kind'})`);
      if (now_ === 'sound' && was_ !== 'sound') { delete row.box; delete row.style; delete row.size; delete row.sound; }
      const time = Array.isArray(row.time) && row.time.length === 2 ? row.time : null;
      /* 总负责 11-10 (第五轮 50: told the person it sounds softer now; the new file was the old one's bytes) */
      const was = String(row.src ?? '').split(/[?#]/)[0];
      if (was && was !== src && ctx.sameBytes?.(was, src)) ctx.said?.push(`  ⚠ ${src} 和原来的 ${was} 是同一个文件（内容完全一样）：这次替换听起来、看起来都不会有任何变化。不要告诉用户效果变了；换一个真的不同的文件，或者如实说明。`);
      row.src = src;
      if (op.keep !== undefined && op.keep !== 'time') fail('keep: "time" (the same part of the file: another encoding of the same footage) or nothing');
      /* the same length from the new file's start (the old file's place in it means nothing in another) — unless it is
         the same footage made again (a proxy, a better encoding): 总负责 11-14 (#43) "keep":"time" plays the same part */
      if (time && op.keep !== 'time') row.time = [0, r3(time[1] - time[0])];
      return;
    }
    case 'cue': {
      if (op.remove === true) {
        const before = cues.cues.length;
        cues.cues = cues.cues.filter((c) => c.name !== op.name);
        if (cues.cues.length === before) fail(`no cue ${op.name}`);
        return;
      }
      const { op: _op, remove: _remove, ...fields } = op;
      if (fields.clip !== undefined) clip(fields.clip);
      const cue = checkCue(fields);
      const i = cues.cues.findIndex((c) => c.name === cue.name);
      if (i >= 0) cues.cues[i] = cue; else cues.cues.push(cue);
      return;
    }
    /* 总负责 11-14 (对比窗口 #25): a clip made shorter (or longer) at its end, and what starts at or after its end on the
       film moves up (or on) by as much: a shift from its end that extends it */
    case 'ripple': {
      const { row } = clip(op.clip);
      if (!fin(op.by) || op.by === 0) fail('by is seconds, not 0: -0.2 makes it 0.2 s shorter, what follows it moves up as much');
      const s = span(row);
      if (!s) fail(`${op.clip} has no end written (#t=start,end): trim it first`);
      /* made shorter: what ends where it ends (within 2 ms: its voice line, its page) ends that much earlier with it, or
         the next one moved up would run into it */
      const along = op.by > 0 ? [] : [...byId.values()].map((x) => x.row)
        .filter((r) => r.id !== row.id && Array.isArray(r.time) && r.time.length === 2 && (() => { const e = span(r); return e && Math.abs(e[1] - s[1]) <= 0.002 && e[0] < s[1] + op.by - 0.002; })());
      if (along.length) ctx.said?.push(`  ${along.map((r) => r.id).join('、')} 和 ${row.id} 在同一处结束，跟着一起缩短 ${-op.by} 秒`);
      return applyOne(doc, cues, { op: 'shift', from: r3(s[1]), by: op.by, extend: [row.id, ...along.map((r) => r.id)] }, ctx);
    }
    case 'shift': {
      if (!fin(op.from) || op.from < 0) fail('from is a film second');
      if (!fin(op.by) || op.by === 0 || Math.abs(op.by) > 3600) fail('by is seconds, not 0 (negative closes up)');
      /* 总负责 11-14 (对比窗口 #25): "from" counts what starts at it, give or take a millisecond (a clip at 51.3067 with
         from 51.307 moves too); earlier, it closes the seconds just before `from`, as "everything from 42 s on earlier" says
         (it closed the ones after: the clip at `from` stayed and the next ran into it) */
      const TOL = 1e-3, gone = op.by < 0 ? -op.by : 0, opens = op.from - gone;
      if (opens < -TOL) fail(`from ${op.from} s with by ${op.by}: there are not ${gone} s before it`);
      /* the clip(s) across `from` made longer (shorter): a name, or a list of them */
      const ext = op.extend === undefined ? [] : Array.isArray(op.extend) ? op.extend : [op.extend];
      if (!ext.every((id) => typeof id === 'string')) fail('extend is a clip\'s id (or a list of them)');
      const extended = new Set(ext);
      for (const { row } of byId.values()) {
        const at = row.at ?? 0;
        if (op.by < 0 && !extended.has(row.id) && at > opens + TOL && at < op.from - TOL) fail(`${row.id} starts at ${at} s, inside the ${gone} s it would close (${r3(opens)}–${op.from} s)`);
      }
      /** the shot made longer, as it was: for the sounds at its end that stay where they are (case 51, below) */
      let longer = null;
      for (const id of ext) {
        const { row } = clip(id);
        longer ??= { id: row.id, at: row.at ?? 0, page: kindOf(row) === 'page' };
        if (!Array.isArray(row.time) || row.time.length !== 2) fail(`${id} has no end written (#t=start,end) to make longer`);
        const speed = row.speed > 0 ? row.speed : 1;
        const next = r3(row.time[1] + op.by * speed);
        if (!(next > row.time[0])) fail(`${id} would be gone`);
        row.time = [row.time[0], next];
      }
      /* a clip that starts at or after `from` moves; the one extended stays where it starts */
      for (const { row } of byId.values()) {
        if (extended.has(row.id)) continue;
        const at = row.at ?? 0;
        if (at >= op.from - TOL) row.at = Math.max(0, r3(at + op.by));
      }
      /* a cue set by hand inside the seconds closed goes to where they closed (the retime rule) */
      const later = (/** @type {number} */ t) => (t >= op.from - TOL ? r3(t + op.by) : op.by < 0 ? retimeMoment(t, [{ atOriginal: opens, delta: op.by }]) : t);
      cues.cues = cues.cues.map((c) => (c.at === undefined ? c : { ...c, at: later(c.at) }));
      /* 对比窗口 #33 / #38: the music's duck the same way: a stretch across `from` (music down until the cut) is that much
         longer, one after it moves, one inside the seconds closed goes */
      const ducks = retimeDucks(doc, ([a, b]) => [later(a), later(b)], later);
      if (ducks.length) ctx.said?.push(`  配乐压低区间跟着移动：${ducks.join('、')}`);
      /* ADuDir (第 51 例, 11-10): a shot made longer plays on at its end, and what started after the cut moved; a sound at
         its end that started before the cut (a hit, a whoosh into the next shot) stayed and now comes early. Each is said,
         to be checked, with the move that would take it along. */
      /* 第 51 例 (第四轮): a page shot made longer plays on past its own end, where it holds its last frame; a shot that
         ends in a transition (an iris to white) holds that: the second added is the transition's last frame, not the
         moment the person wanted longer */
      if (longer?.page && op.by > 0) ctx.said?.push(`  ⚠ ${longer.id} 是页面镜头：加长的 ${op.by} 秒落在页面自己的结尾之后时，会停在它的最后一帧；这一镜要是以转场或空白收尾（比如白光收进下一镜），多出来的就是转场的最后一帧（全白），不是想多停的那一刻。look 看一下加长的那一段。${upgradeHint('要让某个时刻多停，得改页面里的时间，')}`);
      if (longer && op.by > 0) {
        const stayed = [];
        for (const { row } of byId.values()) {
          if (extended.has(row.id) || kindOf(row) !== 'sound') continue;
          const at = row.at ?? 0;
          if (at >= op.from - 1e-9 || at < longer.at - 1e-9) continue;
          const speed = row.speed > 0 ? row.speed : 1;
          const ends = Array.isArray(row.time) && row.time.length === 2 ? at + (row.time[1] - row.time[0]) / speed : null;
          /* sound effects only: a music bed or a voice line plays across a cut as it is meant to */
          const role = soundRole(row.src), short = ends !== null && ends - at <= 3 + 1e-9;
          if (role === 'music' || !(role === 'sfx' || short)) continue;
          if (op.from - at <= 1 + 1e-9 || (ends !== null && ends > op.from + 1e-9)) stayed.push({ id: row.id, at });
        }
        const sec = (/** @type {number} */ t) => `${r3(t)} 秒`;
        if (stayed.length) ctx.said?.push(`  ⚠ 这些音效在加长的镜头 ${longer.id} 结尾、切点 ${sec(op.from)} 之前开始，没有跟着往后挪，请确认：${stayed.map((x) => `${x.id}（${sec(x.at)}，离切点 ${(op.from - x.at).toFixed(2)} 秒）`).join('、')}。它们要是接下一镜的音效，用 {"op":"move","clip":"…","at":原来的秒数 + ${op.by}} 挪到新切点前。`);
      }
      return;
    }
    case 'music': {
      /* the music cut to the story (adudir-music-fit.mjs): its pieces made again from the hits. Aripu-运维 11-13 (A1 tried six
         ways): one op may cut several songs — a hit with `song` (or a `src` that is a file) plays that song from there on,
         from its first bar unless it says where; each song's run ends where the next begins */
      if (typeof op.src !== 'string' || !op.src) fail('src is the music file (assets/audio/music/x.mp3)');
      if (ctx.root) { for (const named of [op.src, ...(Array.isArray(op.hits) ? op.hits : []).map((h) => h?.song ?? (typeof h?.src === 'string' ? h.src : null))].filter((x) => typeof x === 'string')) { const wrong = sourceProblem(ctx.root, named); if (wrong) fail(wrong); } }
      if (!ctx.read) fail('music needs the film\'s folder');
      if (!Array.isArray(op.hits) || !op.hits.length) fail('hits: [{"at":0,"bar":1}, {"at":"broll","song":"assets/audio/music/b.mp3"}, …]');
      const clean = (src) => src.replace(/^\//, '').replace(/#.*$/, '');
      const beatsOf = (src) => {
        const text = ctx.read(`${clean(src).replace(/\.[^./]+$/, '')}.beats.json`);
        if (text == null) fail(`${src} has no beats yet: adu-motion beats ${src}`);
        return JSON.parse(text);
      };
      const time = (x) => cueTime(doc, cues, ctx.read, x, 'a hit\'s at / on');
      const end = op.end !== undefined ? time(op.end) : filmEnd(doc);
      const runs = [{ src: op.src, hits: /** @type {any[]} */ ([]) }];
      for (const h of op.hits) {
        if (!h || typeof h !== 'object') fail('a hit is {"at", "bar" | "quiet" | "section" | "src" (a second) | "tail", "song"?}');
        const song = typeof h.song === 'string' ? h.song : typeof h.src === 'string' ? h.src : null;
        const hit = { ...h }; delete hit.song; if (typeof hit.src === 'string') delete hit.src;
        if (song && clean(song) !== clean(runs[runs.length - 1].src)) {
          if (runs[runs.length - 1].hits.length) runs.push({ src: song, hits: [] }); else runs[runs.length - 1].src = song;
          if (hit.bar === undefined && hit.quiet !== true && hit.section === undefined && hit.src === undefined && hit.tail !== true) hit.bar = 1;
        }
        runs[runs.length - 1].hits.push(hit);
      }
      /** @type {{ src: string, pc: any }[]} */
      const placed = [];
      for (const [k, run] of runs.entries()) {
        const until = k + 1 < runs.length ? time(runs[k + 1].hits[0].at) : end;
        try { for (const pc of planMusic(beatsOf(run.src), run.hits, { end: until, time, fade: op.fade, out: k + 1 < runs.length ? op.fade : op.out, first: k === 0 ? op.first : undefined })) placed.push({ src: run.src, pc }); }
        catch (e) { if (e instanceof EditProblem) throw e; fail(`${runs.length > 1 ? `${run.src}: ` : ''}${/** @type {Error} */ (e).message}`); }
      }
      /* their pieces now: taken off; the new ones where the first was, with its volume and attributes (its ducking) */
      const songs = new Set(runs.map((r) => clean(r.src)));
      const same = (row) => typeof row.src === 'string' && songs.has(clean(row.src));
      let track = Number.isInteger(op.track) ? op.track : -1, model = null;
      doc.tracks.forEach((t, ti) => { const first = t.clips.find(same); if (first && !model) { model = first; if (track < 0) track = ti; } t.clips = t.clips.filter((row) => !same(row)); });
      const prefix = typeof op.id === 'string' ? op.id : (model?.id ?? 'music').replace(/-\d+$/, '');
      if (track < 0 || track >= doc.tracks.length) { doc.tracks.push({ clips: [] }); track = doc.tracks.length - 1; }
      const taken = new Set(doc.tracks.flatMap((t) => t.clips).map((c) => c.id));
      placed.forEach(({ src, pc }, i) => {
        let id = `${prefix}-${i + 1}`;
        for (let k = 2; taken.has(id); k++) id = `${prefix}-${i + 1}-${k}`;
        taken.add(id);
        ctx.pieces?.add(id);
        const row = { id, src: clean(src), at: pc.at, time: [pc.from, pc.to], ...(model?.volume !== undefined ? { volume: model.volume } : {}),
          ...(model?.attrs ? { attrs: structuredClone(model.attrs) } : {}),
          ...(pc.fadeIn || pc.fadeOut ? { overrides: [{ fade: [pc.fadeIn, pc.fadeOut], by: 'author' }] } : {}) };
        doc.tracks[track].clips.push(row);
        ctx.said?.push(`  ♪ ${id}  ${pc.at.toFixed(3)} s ← ${runs.length > 1 ? `${clean(src)} ` : 'file '}${pc.from.toFixed(3)}–${pc.to.toFixed(3)} s  (${pc.said})`);
      });
      return;
    }
    case 'revoice': {
      /* lines voiced again (adu-motion get tts --script: .adudir-motion/voice-script.json, profile adudir.voice-script/1):
         each changed line's clip plays to its new out, and the film after it moves by the difference (the retime rule:
         a shorter line closes up), the pages across that moment play that much longer, cues set by hand move with it;
         cues on its words find them again (a rewritten line puts them in doubt: adu-motion cues) */
      if (!ctx.read) fail('revoice needs the film\'s folder');
      const path = typeof op.script === 'string' ? op.script : `${TOOL_DIR}/voice-script.json`;
      const text = ctx.read(path);
      if (text == null) fail(`no ${path}: voice the lines first (adu-motion get tts --script lines.json)`);
      let script;
      try { script = JSON.parse(text); } catch { fail(`${path} is not JSON`); }
      if (script?.profile !== 'adudir.voice-script/1' || !Array.isArray(script.lines)) fail(`${path} is not a voice script (adudir.voice-script/1)`);
      const said = ctx.said ?? [];
      const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
      for (const line of script.lines) {
        if (!line?.changed) continue;
        if (line.clip == null) { said.push(`  ♫ ${line.id}: new, no clip plays it yet: add one ({"op":"add","clip":{"id":"vo-${line.id}","src":"${line.src}","at":…}})`); continue; }
        const found = clipsById(doc).get(line.clip);
        if (!found) { said.push(`  ♫ ${line.id}: its clip ${line.clip} is not in ${FILM_FILE}`); continue; }
        const row = found.row, speed = row.speed > 0 ? row.speed : 1, from = row.time?.[0] ?? 0;
        /* each wording is a take of its own file (adudir-voice-script.mjs): the clip plays the new one, an undo the old */
        if (typeof line.src === 'string' && line.src && String(row.src ?? '').split('#')[0].replace(/^\.\//, '') !== line.src) row.src = line.src;
        const out = fin(line.out) ? line.out : line.dur;
        if (!fin(out) || !(out > from)) fail(`${line.id}: its new out (${out}) is not after where the clip starts in it (${from})`);
        const oldOut = Array.isArray(row.time) && row.time.length === 2 ? row.time[1] : line.prevOut;
        if (!fin(oldOut)) fail(`${line.id}: ${line.clip} has no end written (#t=start,end) and the script no prevOut`);
        if (fin(line.prevOut) && Math.abs(line.prevOut - oldOut) > 0.002) said.push(`  ♫ ${line.id}: ${line.clip} ended at ${oldOut} s of its file, not ${line.prevOut} as last voiced (changed by hand): moved from where it ends now`);
        const at = row.at ?? 0, end = at + (oldOut - from) / speed, delta = r3((out - oldOut) / speed);
        row.time = [from, r3(out)];
        if (Math.abs(delta) < 0.001) { said.push(`  ♫ ${line.id}: voiced again, the same length`); continue; }
        const insertion = { atOriginal: delta > 0 ? end : end + delta, delta };
        const longer = [], across = [];
        for (const { row: other } of clipsById(doc).values()) {
          if (other === row) continue;
          const oat = other.at ?? 0;
          /* from the moment on (longer), or from where the line now ends (shorter: what lay in the tail it lost falls there) */
          if (oat >= insertion.atOriginal - 1e-9 && (delta > 0 || oat > insertion.atOriginal + 1e-9)) { other.at = r3(retimeMoment(oat, [insertion])); continue; }
          /* a page across the moment plays that much longer (a shot made longer) */
          if (kindOf(other) === 'page' && Array.isArray(other.time) && other.time.length === 2) {
            const oend = oat + (other.time[1] - other.time[0]);
            if (oend > end + 1e-9) { other.time = [other.time[0], r3(Math.max(other.time[0] + 0.001, other.time[1] + delta))]; longer.push(other.id); }
          } else if (kindOf(other) !== 'page' && oat < end - 1e-9) {
            /* a sound or video across the moment keeps its length: what came after it has moved */
            const p = rowPlace(other);
            if (Number.isFinite(p.length) && p.at + p.length > end + 1e-9) across.push(other.id);
          }
        }
        cues.cues = cues.cues.map((c) => (c.at === undefined ? c : { ...c, at: retimeMoment(c.at, [insertion]) }));
        said.push(`  ♫ ${line.id}: ${r3((oldOut - from) / speed)} → ${r3((out - from) / speed)} s (${delta > 0 ? '+' : ''}${delta} s at ${fmt(end)}): what follows moved${longer.length ? `, ${longer.join(', ')} longer` : ''}`);
        if (across.length) said.push(`    ${across.join(', ')} ${across.length > 1 ? 'play' : 'plays'} across ${fmt(end)} as before (${delta > 0 ? `${delta} s short of what now follows` : `${-delta} s over it`}): cut the music again (the same {"op":"music",…}: its cues have moved)`);
      }
      return;
    }
    default: fail(`no op ${op.op}: move, trim, set, fade, attr, text, style, add, remove, cue, shift, music, revoice, stage, fps`);
  }
}

/** What changed, a line each: clips added, gone, and what each kept one now says differently; cues likewise. */
/**
 * 总负责 11-14 (#34: one box-keys edit of 6 clips reported 70–117 KB of JSON, the line that mattered lost in it): a long
 * attribute said in brief — box keys by how many and on what, another by its length — unless asked in full (--verbose).
 * @param {string} name @param {string | undefined} value
 */
export function attrBrief(name, value) {
  if (value === undefined) return '—';
  if (name === BOX_KEY_ATTR) {
    try {
      const keys = JSON.parse(value), channels = Object.entries(keys).filter(([, v]) => Array.isArray(v));
      return `${channels.reduce((n, [, v]) => n + v.length, 0)} keys (${channels.map(([k]) => k).join(' ')})`;
    } catch { /* said by its length */ }
  }
  return value.length > 160 ? `${value.slice(0, 60)}… (${value.length} characters)` : JSON.stringify(value).length > value.length + 2 ? JSON.stringify(value) : value;
}

/** @param {{ verbose?: boolean }} [o] */
export function editDiff(beforeDoc, afterDoc, beforeCues, afterCues, o = {}) {
  const lines = [];
  /* F17: the picture's shape */
  const sa = beforeDoc.stage ?? {}, sb = afterDoc.stage ?? {};
  if (sa.w !== sb.w || sa.h !== sb.h) lines.push(`  stage: ${sa.w}×${sa.h} → ${sb.w}×${sb.h}`);
  if ((beforeDoc.fps ?? null) !== (afterDoc.fps ?? null)) lines.push(`  fps: ${beforeDoc.fps ?? '—'} → ${afterDoc.fps ?? '—'}`);
  const a = clipsById(beforeDoc), b = clipsById(afterDoc);
  const show = (v) => (v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v));
  for (const [id, { row }] of b) {
    const old = a.get(id)?.row;
    if (!old) { lines.push(`+ ${id}  ${row.src}${row.at !== undefined ? ` at ${row.at}` : ''}`); continue; }
    for (const key of new Set([...Object.keys(old), ...Object.keys(row)])) {
      if (key === 'attrs') {
        for (const name of new Set([...Object.keys(old.attrs ?? {}), ...Object.keys(row.attrs ?? {})])) {
          if (old.attrs?.[name] === row.attrs?.[name]) continue;
          const long = name === BOX_KEY_ATTR || [old.attrs?.[name], row.attrs?.[name]].some((v) => typeof v === 'string' && v.length > 160);
          lines.push(long && !o.verbose ? `  ${id}  ${name === BOX_KEY_ATTR ? 'box keys' : name}: ${attrBrief(name, old.attrs?.[name])} → ${attrBrief(name, row.attrs?.[name])}`
            : `  ${id}  ${name}: ${show(old.attrs?.[name])} → ${show(row.attrs?.[name])}`);
        }
      } else {
        /* a default written or left out is the same (volume 1, speed 1: the file leaves them out when it writes a clip again) */
        const norm = (v) => ((key === 'volume' || key === 'speed') && (v === undefined || v === 1) ? 1 : v);
        if (JSON.stringify(norm(old[key])) !== JSON.stringify(norm(row[key]))) lines.push(`  ${id}  ${key}: ${show(old[key])} → ${show(row[key])}`);
      }
    }
  }
  for (const [id, { row }] of a) if (!b.has(id)) lines.push(`- ${id}  ${row.src}`);
  /* 总负责 11-14 (对比窗口 #29): a clip on another track, or a track in another place, is a change ("nothing changes" was
     said and nothing written); a clip that only moved with its track (one added or taken off above it) is not */
  const map = trackMap(beforeDoc.tracks, afterDoc.tracks), byMove = new Map();
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y || map[x.ti] === y.ti) continue;
    /* named as the film was (a track this edit emptied is gone after it); a new track by its place now */
    const ids = (t) => t.clips.map((c) => c.id).sort().join('\u0000');
    const whole = ids(beforeDoc.tracks[x.ti]) === ids(afterDoc.tracks[y.ti]);
    const was = map.indexOf(y.ti), key = `${x.ti} → ${was >= 0 ? was : whole ? y.ti : `${y.ti} (new)`}`;
    byMove.set(key, [...byMove.get(key) ?? [], id]);
  }
  for (const [key, ids] of byMove) lines.push(`  ${ids.length > 4 ? `${ids.slice(0, 4).join(', ')}, … (${ids.length})` : ids.join(', ')}  track: ${key}`);
  const ca = new Map(beforeCues.cues.map((c) => [c.name, c])), cb = new Map(afterCues.cues.map((c) => [c.name, c]));
  const cueMoved = new Map();
  for (const [name, c] of cb) {
    const old = ca.get(name);
    if (!old) lines.push(`+ cue ${name}  ${JSON.stringify(c)}`);
    else if (JSON.stringify(old) !== JSON.stringify(c)) {
      const { at: a0, ...restOld } = old, { at: a1, ...restNew } = c;
      if (JSON.stringify(restOld) === JSON.stringify(restNew) && fin(a0) && fin(a1)) { const by = r3(a1 - a0); cueMoved.set(by, [...cueMoved.get(by) ?? [], name]); }
      else lines.push(`  cue ${name}: ${JSON.stringify(old)} → ${JSON.stringify(c)}`);
    }
  }
  for (const [by, names] of cueMoved) lines.push(`  cue${names.length > 1 ? 's' : ''} ${names.join(', ')} moved ${by > 0 ? '+' : ''}${by} s`);
  for (const name of ca.keys()) if (!cb.has(name)) lines.push(`- cue ${name}`);
  return summarize(lines);
}

/** Many clips moved by the same seconds (a shift) said in one line, with the first few named. */
function summarize(lines) {
  const moved = new Map(), rest = [];
  for (const line of lines) {
    const m = /^ {2}(\S+) {2}at: (-?[\d.]+) → (-?[\d.]+)$/.exec(line);
    if (!m) { rest.push(line); continue; }
    const by = Math.round((Number(m[3]) - Number(m[2])) * 1000) / 1000;
    moved.set(by, [...moved.get(by) ?? [], line]);
  }
  const out = [];
  for (const [by, group] of moved) {
    if (group.length <= 6) { out.push(...group); continue; }
    const ids = group.map((l) => l.trim().split(/\s+/)[0]);
    out.push(`  ${group.length} clips moved ${by > 0 ? '+' : ''}${by} s: ${ids.slice(0, 5).join(', ')}, … ${ids.at(-1)}`);
  }
  return [...out, ...rest];
}

const journalDir = (dir) => join(dir, TOOL_DIR, 'edits');

/**
 * What an edit changed, clip by clip and cue by cue (each as it was and as it is: null where it was not / is no more),
 * for a log that takes back one edit among others: a clip whose state now is still `after` can have `before` put back
 * without touching what later edits changed. `track` is where it sits (after, else before); `tracks` the count, and
 * `tracks.map` (each track's number after, -1 gone) when one was added or taken away above others: the clips that only
 * moved with their track are not in `clips`.
 */
export function editDelta(beforeDoc, afterDoc, beforeCues, afterCues) {
  const a = clipsById(beforeDoc), b = clipsById(afterDoc), clips = [];
  /* a track added or taken away moves the tracks under it: their clips are not changes (`tracks.map` says where each went) */
  const map = trackMap(beforeDoc.tracks, afterDoc.tracks), stayed = tracksStayed(map);
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id), y = b.get(id);
    if (x && y && (stayed ? x.ti === y.ti : map[x.ti] === y.ti) && JSON.stringify(x.row) === JSON.stringify(y.row)) continue;
    clips.push({ id, track: (y ?? x).ti, before: x ? structuredClone(x.row) : null, after: y ? structuredClone(y.row) : null });
  }
  const ca = new Map(beforeCues.cues.map((c) => [c.name, c])), cb = new Map(afterCues.cues.map((c) => [c.name, c])), cues = [];
  for (const name of new Set([...ca.keys(), ...cb.keys()])) {
    if (JSON.stringify(ca.get(name)) !== JSON.stringify(cb.get(name))) cues.push({ name, before: ca.get(name) ?? null, after: cb.get(name) ?? null });
  }
  const sa = beforeDoc.stage ?? null, sb = afterDoc.stage ?? null;
  return { clips, cues, tracks: { before: beforeDoc.tracks.length, after: afterDoc.tracks.length, ...(stayed ? {} : { map }) },
    ...(JSON.stringify(sa) !== JSON.stringify(sb) ? { stage: { before: sa, after: sb } } : {}),
    ...((beforeDoc.fps ?? null) !== (afterDoc.fps ?? null) ? { fps: { before: beforeDoc.fps ?? null, after: afterDoc.fps ?? null } } : {}) };
}

/**
 * Apply `ops` to the film in `dir`: checked whole (the film written must read with no problem), written, kept.
 * @param {string} dir the folder of composition.html @param {any[]} ops @param {{ why?: string, dryRun?: boolean, verbose?: boolean, by?: string, source?: string, read?: (rel: string) => string | null, decls?: Map<string, { params: any[], problems: string[] }> | null }} [o]
 * @returns {{ changed: string[], id?: string }}
 */
export function editFilm(dir, ops, o = {}) {
  const filmFile = join(dir, FILM_FILE), cuesFile = join(dir, CUES_FILE);
  const text = readFileSync(filmFile, 'utf8');
  const cuesText = existsSync(cuesFile) ? readFileSync(cuesFile, 'utf8') : null;
  const read = readFilmFile(text);
  if (!read.doc) fail(`${FILM_FILE} does not read now: ${read.problems.join('; ')}`);
  /* what it says, as written again (a default left out: volume 1): the same reading the edit is compared with */
  const before = readFilmFile(filmHtml(structuredClone(read.doc), text)).doc ?? structuredClone(read.doc), doc = read.doc;
  const beforeCues = cuesText == null ? { v: 1, cues: [] } : parseCues(cuesText);
  const cues = structuredClone(beforeCues);
  /* o.read: a project's files as the caller has them (a closed template's pages, unsealed in memory), else the disk */
  const read2 = (rel) => { const t = o.read?.(rel); if (t != null) return t; const f = join(dir, rel); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
  const said = [];
  applyEdits(doc, cues, ops, { root: dir, read: read2, said, decls: o.decls, exists: (/** @type {string} */ rel) => existsSync(join(dir, rel)),
    sameBytes: (/** @type {string} */ a, /** @type {string} */ b) => { try { const x = statSync(join(dir, a)), y = statSync(join(dir, b)); return x.size === y.size && readFileSync(join(dir, a)).equals(readFileSync(join(dir, b))); } catch { return false; } } });
  const out = filmHtml(doc, text);
  const check = readFilmFile(out);
  if (!check.doc || check.problems.length) fail(`the film would not read: ${check.problems.join('; ')}`);
  /* 用户反馈 B261120-41: only clips already held in the file stay held; one this edit makes that does not read is refused */
  const fresh = freshlyHeld(check, out, text);
  if (fresh.length) fail(`the film would not read: ${fresh.flatMap((h) => h.problems).join('; ')}`);
  parseCues(cues);
  const diff = editDiff(before, check.doc, beforeCues, cues, { verbose: o.verbose });
  if (!diff.length) return { changed: [] };
  const changed = [...said, ...diff];
  if (o.dryRun) return { changed };
  const cuesOut = cues.cues.length || cuesText != null ? `${JSON.stringify({ v: 1, cues: cues.cues }, null, 2)}\n` : null;
  /* kept first: an edit written is always one that can be taken back */
  const jd = journalDir(dir);
  mkdirSync(jd, { recursive: true });
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${hash(JSON.stringify(ops)).slice(0, 6)}`;
  writeFileSync(join(jd, `${id}.json`), JSON.stringify({ profile: 'adudir.edit/1', id, when: new Date().toISOString(), by: o.by ?? (process.env.ADUDIR_ASSISTANT_NAME?.trim() || 'adu-motion edit'), why: o.why ?? null, ops, changed,
    delta: editDelta(before, check.doc, beforeCues, cues),
    /* rev: the film's version as the engine and the desktop's edit batches name it (adudir-film-document.mjs revOf), for a
       log that pairs this edit with theirs; film / cues hashes are this command's own (its --undo checks them) */
    before: { film: text, cues: cuesText, rev: revOf(text) }, after: { film: hash(out), cues: cuesOut == null ? null : hash(cuesOut), rev: revOf(out) },
    /* who it was for the desktop's activity (C16: "deep", Aripu 深度制作); none: a command */
    ...(o.source ? { source: o.source } : {}) }));
  writeFileSync(filmFile, out);
  if (cuesOut != null) writeFileSync(cuesFile, cuesOut);
  /* the newest 100 kept */
  const kept = readdirSync(jd).filter((f) => f.endsWith('.json')).sort();
  for (const old of kept.slice(0, Math.max(0, kept.length - 100))) rmSync(join(jd, old), { force: true });
  return { changed, id };
}

/**
 * ADuDir (video → template, step 2): composition.html written whole (a film made from a reference's blueprint and the
 * person's own footage, adu-motion mcp reverse_build), kept as one step as an edit is: the film as it was (taken back by
 * `edit --undo`, or in the desktop by its revision), who and why. What is written must read with no problem; the cues
 * stay as they are.
 * @param {string} dir the folder of composition.html @param {string} out the film's new text
 * @param {{ why?: string, by?: string, source?: string, tool?: string }} [o]
 * @returns {{ changed: string[], id?: string }}
 */
export function writeFilm(dir, out, o = {}) {
  const filmFile = join(dir, FILM_FILE), cuesFile = join(dir, CUES_FILE);
  const text = readFileSync(filmFile, 'utf8');
  const cuesText = existsSync(cuesFile) ? readFileSync(cuesFile, 'utf8') : null;
  const check = readFilmFile(out);
  if (!check.doc || check.problems.length) fail(`the film would not read: ${check.problems.join('; ')}`);
  const fresh = freshlyHeld(check, out, text);
  if (fresh.length) fail(`the film would not read: ${fresh.flatMap((h) => h.problems).join('; ')}`);
  if (out === text) return { changed: [] };
  const read = readFilmFile(text), cues = cuesText == null ? { v: 1, cues: [] } : parseCues(cuesText);
  const before = read.doc ?? { tracks: [] };
  const diff = editDiff(before, check.doc, cues, cues);
  const changed = diff.length ? diff : [`  ${FILM_FILE}`];
  const jd = journalDir(dir);
  mkdirSync(jd, { recursive: true });
  const ops = [{ op: 'film', tool: o.tool ?? 'writeFilm' }];
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${hash(out).slice(0, 6)}`;
  writeFileSync(join(jd, `${id}.json`), JSON.stringify({ profile: 'adudir.edit/1', id, when: new Date().toISOString(), by: o.by ?? (process.env.ADUDIR_ASSISTANT_NAME?.trim() || 'adu-motion'), why: o.why ?? null, ops, changed,
    delta: editDelta(before, check.doc, cues, cues),
    before: { film: text, cues: cuesText, rev: revOf(text) }, after: { film: hash(out), cues: cuesText == null ? null : hash(cuesText), rev: revOf(out) },
    ...(o.source ? { source: o.source } : {}) }));
  writeFileSync(filmFile, out);
  const kept = readdirSync(jd).filter((f) => f.endsWith('.json')).sort();
  for (const old of kept.slice(0, Math.max(0, kept.length - 100))) rmSync(join(jd, old), { force: true });
  return { changed, id };
}

const fileRev = (text) => (text == null ? null : createHash('sha256').update(text).digest('hex').slice(0, 16));
const FILE_TEXT_MAX = 2 * 1024 * 1024;

/** The step's lines for text files as they were and as they are. @param {{ path: string, before: string|null, after: string|null }[]} changes */
function fileLines(changes) {
  return changes.map(({ path, before, after }) => {
    if (before == null) return `+ ${path}  (${String(after).split('\n').length} lines)`;
    if (after == null) return `- ${path}`;
    let plus = 0, minus = 0;
    for (const part of diffLines(before, after)) { if (part.added) plus += part.count ?? 0; else if (part.removed) minus += part.count ?? 0; }
    return `  ${path}  +${plus} −${minus} lines`;
  });
}

/**
 * ADuDir C16 (AD-15): text files of the project as a step already made (by this module's writeFiles, or by a command the
 * tool bridge ran: cues set, captions style, beats): each as it was and as it is (their revs: the engine's sidecar
 * base), who and why, kept in the film's journal to be taken back (`edit --undo`, or one by one in the desktop: cues.json
 * by its cues op, .adudir-motion/subtitles.json by captionStyle, others by fileText).
 * @param {string} dir @param {{ path: string, before: string|null, after: string|null }[]} changes
 * @param {{ why?: string, by?: string, source?: string, op?: string }} [o]
 */
export function recordFileChanges(dir, changes, o = {}) {
  const real = changes.filter((c) => c.before !== c.after);
  if (!real.length) return { changed: [] };
  const text = readFileSync(join(dir, FILM_FILE), 'utf8'), read = readFilmFile(text);
  const cuesFile = join(dir, CUES_FILE), cuesNow = existsSync(cuesFile) ? readFileSync(cuesFile, 'utf8') : null;
  /* the cues as they were before the step when it changed them (--undo puts the cues back from here) */
  const cuesChange = real.find((c) => c.path === CUES_FILE), cuesBefore = cuesChange ? cuesChange.before : cuesNow, cuesAfter = cuesChange ? cuesChange.after : cuesNow;
  const changed = fileLines(real), tracks = read.value?.tracks.length ?? 0;
  const jd = journalDir(dir);
  mkdirSync(jd, { recursive: true });
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${hash(JSON.stringify(real.map((w) => [w.path, fileRev(w.after)]))).slice(0, 6)}`;
  writeFileSync(join(jd, `${id}.json`), JSON.stringify({ profile: 'adudir.edit/1', id, when: new Date().toISOString(), by: o.by ?? (process.env.ADUDIR_ASSISTANT_NAME?.trim() || 'adu-motion edit'), why: o.why ?? null,
    ops: real.map(({ path }) => ({ op: o.op ?? 'fileText', path })), changed,
    delta: { clips: [], cues: [], tracks: { before: tracks, after: tracks }, files: real.map((w) => w.path) },
    files: real.map(({ path, before, after }) => ({ path, before, after, beforeRev: fileRev(before), afterRev: fileRev(after) })),
    /* what the film is now: --undo puts it back as it is (a step of files leaves it as it was) */
    before: { film: text, cues: cuesBefore, rev: revOf(text) }, after: { film: hash(text), cues: cuesAfter == null ? null : hash(cuesAfter), rev: revOf(text) },
    ...(o.source ? { source: o.source } : {}) }));
  const kept = readdirSync(jd).filter((f) => f.endsWith('.json')).sort();
  for (const old of kept.slice(0, Math.max(0, kept.length - 100))) rmSync(join(jd, old), { force: true });
  return { changed, id };
}

/**
 * ADuDir C16 (AD-15): text files of the project written whole (a page's code, a style, a script), kept as a step
 * (recordFileChanges). Checked as the engine checks a fileText (checkSidecarOp): a text file of the project, not the
 * film or its cues, nothing under .adudir-motion, no file a locked clip plays. All of them or none.
 * @param {string} dir @param {{ path: string, text: string }[]} files
 * @param {{ why?: string, by?: string, source?: string }} [o]
 * @returns {{ changed: string[], id?: string }}
 */
export function writeFiles(dir, files, o = {}) {
  if (!Array.isArray(files) || !files.length) fail('files: at least one {"path", "text"}');
  const read = readFilmFile(readFileSync(join(dir, FILM_FILE), 'utf8'));
  if (!read.value) fail(`${FILM_FILE} does not read now: ${read.problems.join('; ')}`);
  const seen = new Set(), writes = [];
  for (const file of files) {
    if (!file || typeof file.path !== 'string' || typeof file.text !== 'string') fail('each file is {"path": "scenes/x/style.css", "text": "…"}');
    if (new TextEncoder().encode(file.text).length > FILE_TEXT_MAX) fail(`${file.path}: over 2 MB`);
    try { checkSidecarOp(read.value, { op: 'fileText', path: file.path, base: null, text: file.text }); } catch (e) { fail(`${file.path}: ${/** @type {Error} */ (e).message}`); }
    if (seen.has(file.path)) fail(`${file.path} twice`);
    seen.add(file.path);
    /* 总指挥 11-20: written in the project's own folders only — a link anywhere on the path (or the file itself) refuses it */
    let abs;
    try { abs = plainProjectFile(dir, file.path); } catch (e) { if (e instanceof LinkedPath) fail(e.message); throw e; }
    const before = existsSync(abs) ? (statSync(abs).size > FILE_TEXT_MAX ? fail(`${file.path}: over 2 MB now`) : readFileSync(abs, 'utf8')) : null;
    /* (.ts is also a video's extension: what is there now and is not text is never written over, nor kept as text to put back) */
    if (before != null && before.includes('\0')) fail(`${file.path}: 这个位置上现在是一个不是文本的文件，没有覆盖`);
    if (before === file.text) continue;
    writes.push({ path: file.path, abs, before, after: file.text });
  }
  if (!writes.length) return { changed: [] };
  /* kept first, as an edit is: a write is always one that can be taken back */
  const step = recordFileChanges(dir, writes, o);
  const done = [];
  try {
    for (const w of writes) { mkdirSync(dirname(w.abs), { recursive: true }); plainProjectFile(dir, w.path); writeFileSync(w.abs, w.after); done.push(w); }
  } catch (e) {
    for (const w of done.reverse()) { if (w.before == null) rmSync(w.abs, { force: true }); else writeFileSync(w.abs, w.before); }
    if (step.id) rmSync(join(journalDir(dir), `${step.id}.json`), { force: true });
    throw e;
  }
  return step;
}

/**
 * ADuDir C19 phase 2: a closed template's files changed (the desktop wrote each one's new blob, adudir-sealed.mjs), or
 * its instance swapped for a new one (template_regenerate), kept as one step like a file write. The step holds which
 * blobs / instance it pointed at before and after, never the text: the project keeps no plaintext of the template. Taken
 * back by pointing them back (no key needed). `lines`: the counts to show (+n −m lines), worked out by the caller.
 * @param {string} dir
 * A first make (template_make, 11-20): `{ make: { template_id, after, title, version } }` — the instance it mounted, and
 * what the template waiting was called; taken back by unmounting it and marking the template waiting again.
 * @param {({ path: string, instance: string, rel: string, before: string, after: string, lines?: string } | { swap: { template_id: number, before: string, after: string }, lines?: string } | { make: { template_id: number, after: string, title?: string, version?: string }, lines?: string })[]} steps
 * @param {{ why?: string, by?: string, source?: string, op?: string, filmBefore?: string }} [o] filmBefore: composition.html as it was (a swap may have moved a clip)
 */
export function recordSealedSteps(dir, steps, o = {}) {
  if (!steps.length) return { changed: [] };
  const text = readFileSync(join(dir, FILM_FILE), 'utf8'), read = readFilmFile(text);
  const cuesFile = join(dir, CUES_FILE), cuesNow = existsSync(cuesFile) ? readFileSync(cuesFile, 'utf8') : null;
  const changed = steps.map((x) => x.lines ?? ('swap' in x ? `  模板 ${x.swap.template_id}：重新生成` : 'make' in x ? `  模板 ${x.make.template_id}：做出整部片子` : `  ${x.path}`));
  const tracks = read.value?.tracks.length ?? 0;
  const jd = journalDir(dir);
  mkdirSync(jd, { recursive: true });
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${hash(JSON.stringify(steps)).slice(0, 6)}`;
  const filmBefore = o.filmBefore ?? text;
  const files = steps.flatMap((x) => ('swap' in x || 'make' in x ? [] : [x.path]));
  /* 23 11-13 (开放前清单 ⑥ live: 「撤销」 of a September upgrade put the 2.0.3 instance back under the 2.1.1 film): a step
     that also changed the film (a generator's new version placed) says how, clip by clip, so the desktop takes the film
     back with the template */
  let filmDelta = null;
  if (filmBefore !== text) {
    const b = readFilmFile(filmBefore), bd = b.doc ?? b.value, ad = read.doc ?? read.value;
    if (bd && ad) { const cues = cuesNow == null ? { v: 1, cues: [] } : parseCues(cuesNow); filmDelta = { ...editDelta(bd, ad, cues, cues), files }; }
  }
  writeFileSync(join(jd, `${id}.json`), JSON.stringify({ profile: 'adudir.edit/1', id, when: new Date().toISOString(), by: o.by ?? (process.env.ADUDIR_ASSISTANT_NAME?.trim() || 'adu-motion edit'), why: o.why ?? null,
    ops: steps.map((x) => ('swap' in x ? { op: 'templateRegenerate', template: x.swap.template_id } : 'make' in x ? { op: 'templateMake', template: x.make.template_id } : { op: o.op ?? 'fileText', path: x.path })), changed,
    delta: filmDelta ?? { clips: [], cues: [], tracks: { before: tracks, after: tracks }, files },
    sealed: steps.map(({ lines, ...x }) => x),
    before: { film: filmBefore, cues: cuesNow, rev: revOf(filmBefore) }, after: { film: hash(text), cues: cuesNow == null ? null : hash(cuesNow), rev: revOf(text) },
    ...(o.source ? { source: o.source } : {}) }));
  return { changed, id };
}

/**
 * ADuDir C16 (AD-15): media files an assistant made (adu-motion mcp ffmpeg and its presets) kept as a step: each one's
 * path, whether it was new, its size and sha256 (not its bytes), who and why. Taken back by `edit --undo` (a file it made
 * that is still as it made it is removed; one it replaced cannot be put back from here); shown in the desktop's activity.
 * @param {string} dir @param {string[]} files real paths in the project @param {Set<string>} existed those that were there before
 * @param {{ why?: string, by?: string, source?: string, tool?: string }} [o]
 */
export function recordMedia(dir, files, existed, o = {}) {
  if (!files.length) return { changed: [] };
  const text = readFileSync(join(dir, FILM_FILE), 'utf8'), read = readFilmFile(text);
  const cuesFile = join(dir, CUES_FILE), cuesText = existsSync(cuesFile) ? readFileSync(cuesFile, 'utf8') : null;
  const media = files.map((abs) => {
    const path = abs.slice(dir.length + 1).split('\\').join('/'), size = statSync(abs).size;
    return { path, created: !existed.has(abs), size, sha256: createHash('sha256').update(readFileSync(abs)).digest('hex') };
  });
  const mb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const changed = media.map((m) => `${m.created ? '+' : '~'} ${m.path}  (${mb(m.size)})`);
  const jd = journalDir(dir);
  mkdirSync(jd, { recursive: true });
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${hash(media.map((m) => m.sha256).join()).slice(0, 6)}`;
  const tracks = read.value?.tracks.length ?? 0;
  writeFileSync(join(jd, `${id}.json`), JSON.stringify({ profile: 'adudir.edit/1', id, when: new Date().toISOString(), by: o.by ?? (process.env.ADUDIR_ASSISTANT_NAME?.trim() || 'adu-motion'), why: o.why ?? null,
    ops: [{ op: 'media', tool: o.tool ?? 'ffmpeg' }], changed, delta: { clips: [], cues: [], tracks: { before: tracks, after: tracks }, files: media.map((m) => m.path) }, media,
    before: { film: text, cues: cuesText, rev: revOf(text) }, after: { film: hash(text), cues: cuesText == null ? null : hash(cuesText), rev: revOf(text) },
    ...(o.source ? { source: o.source } : {}) }));
  return { changed, id };
}

/** The last edit taken back: refused when the film or its cues changed since it was written, unless `force`. */
export function undoEdit(dir, { force = false } = {}) {
  const jd = journalDir(dir);
  const last = existsSync(jd) ? readdirSync(jd).filter((f) => f.endsWith('.json')).sort().pop() : undefined;
  if (!last) fail('no edit to take back');
  const entry = JSON.parse(readFileSync(join(jd, last), 'utf8'));
  const filmFile = join(dir, FILM_FILE), cuesFile = join(dir, CUES_FILE);
  const now = { film: hash(readFileSync(filmFile, 'utf8')), cues: existsSync(cuesFile) ? hash(readFileSync(cuesFile, 'utf8')) : null };
  if (!force && (now.film !== entry.after.film || now.cues !== entry.after.cues)) {
    fail(`the film changed since that edit (in Studio, or by hand): taking it back would undo that too. --force to take it back anyway`);
  }
  /* 总指挥 11-20: the files it wrote are put back in the project's own folders only — a link on a path now (before anything
     is taken back) refuses the undo, forced or not */
  for (const file of Array.isArray(entry.files) ? entry.files : []) { try { plainProjectFile(dir, file.path); } catch (e) { if (e instanceof LinkedPath) fail(e.message); throw e; } }
  /* the media it made (recordMedia): removed when still as it made them; one it replaced cannot be put back here */
  for (const m of Array.isArray(entry.media) ? entry.media : []) {
    const abs = join(dir, m.path);
    if (!m.created && !force) fail(`${m.path} was replaced by that step and cannot be put back from here (a version of the project can): --force takes the rest back`);
    if (m.created && existsSync(abs) && !force && createHash('sha256').update(readFileSync(abs)).digest('hex') !== m.sha256) fail(`${m.path} changed since that step: --force to remove it anyway`);
  }
  /* a closed template's files and instance (recordSealedSteps): each pointed back, when still as the step left it */
  const sealedSteps = Array.isArray(entry.sealed) ? entry.sealed : [];
  if (sealedSteps.length && !force) {
    const index = readSealedIndex(dir);
    for (const x of sealedSteps) {
      if (x.swap ? index?.active[String(x.swap.template_id)] !== x.swap.after : x.make ? madeNow(dir, x.make) !== 'after' : index?.instances[x.instance]?.files[x.rel]?.blob !== x.after) {
        fail(`${x.swap ? `模板 ${x.swap.template_id}` : x.make ? `模板 ${x.make.template_id}` : x.path} changed since that edit: taking it back would undo that too. --force to take it back anyway`);
      }
    }
  }
  for (const m of Array.isArray(entry.media) ? entry.media : []) if (m.created) rmSync(join(dir, m.path), { force: true });
  /* (a first make — template_make — is taken back to the template waiting for its film: unmakeTemplate) */
  for (const x of [...sealedSteps].reverse()) { if (x.swap) activateInstance(dir, x.swap.template_id, x.swap.before); else if (x.make) unmakeTemplate(dir, x.make); else pointSealedFile(dir, x.instance, x.rel, x.before); }
  /* the files it wrote (writeFiles): each as it was, when it is still as the edit left it */
  for (const file of Array.isArray(entry.files) ? entry.files : []) {
    const abs = join(dir, file.path), current = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
    if (!force && fileRev(current) !== file.afterRev) fail(`${file.path} changed since that edit: taking it back would undo that too. --force to take it back anyway`);
  }
  for (const file of Array.isArray(entry.files) ? entry.files : []) {
    const abs = join(dir, file.path);
    if (file.before == null) rmSync(abs, { force: true }); else { mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, file.before); }
  }
  writeFileSync(filmFile, entry.before.film);
  if (entry.before.cues == null) rmSync(cuesFile, { force: true }); else writeFileSync(cuesFile, entry.before.cues);
  mkdirSync(join(jd, 'undone'), { recursive: true });
  renameSync(join(jd, last), join(jd, 'undone', last));
  return entry;
}

/**
 * 总负责 11-14 (#43: an undo too many took back another good edit, and its report did not say which): what was taken back —
 * when, by whom, why, its operations — first, then what it changed, and which edit an undo would take back next.
 * @param {any} entry the edit taken back @param {number} left the edits still kept
 */
export function undoLines(entry, left) {
  const ops = Array.isArray(entry.ops) ? entry.ops : [];
  const what = ops.length ? `${ops.length} op${ops.length === 1 ? '' : 's'}: ${[...new Set(ops.map((o) => o?.op).filter(Boolean))].join(', ')}` : '';
  return [`taken back: the edit of ${entry.when ?? '?'}${entry.by ? ` by ${entry.by}` : ''}${entry.why ? ` — "${entry.why}"` : ''}${what ? ` (${what})` : ''}`,
    `  id ${entry.id}`, ...(entry.changed ?? []).map((/** @type {string} */ l) => `   ${l}`),
    left ? `${left} earlier edit${left === 1 ? '' : 's'} kept: another --undo takes back the one before (adu-motion edit --log lists them)` : 'no earlier edit kept'];
}

/** The edits kept, newest last. */
export function editLog(dir) {
  const jd = journalDir(dir);
  if (!existsSync(jd)) return [];
  return readdirSync(jd).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const e = JSON.parse(readFileSync(join(jd, f), 'utf8'));
    return { id: e.id, when: e.when, why: e.why, changed: e.changed };
  });
}

export { EditProblem };

/**
 * F11 (阿杜-模板制作 11-13): the declarations a list's param ops need, each page opened headless and its window.film.params
 * read (the properties panel's reading: a table in a variable, imported from the page's modules, built by calls). A page
 * that does not open is left to the reading of its text. `read`: how a page is read (the tool service runs it in a
 * process that serves a closed template's pages).
 * @param {string} dir @param {any[]} ops @param {(root: string, page: string) => Promise<{ params: any[], problems: string[] }>} [read]
 */
export async function liveParamDecls(dir, ops, read = livePageParams) {
  const clips = new Set(ops.filter((op) => op?.op === 'param' && typeof op.clip === 'string').map((op) => op.clip));
  if (!clips.size) return null;
  const doc = readFilmFile(readFileSync(join(dir, FILM_FILE), 'utf8')).doc;
  if (!doc) return null;
  const pages = new Set(doc.tracks.flatMap((t) => t.clips).filter((c) => clips.has(c.id) && kindOf(c) === 'page').map((c) => String(c.src).split(/[?#]/)[0]));
  const out = new Map();
  for (const page of pages) { try { out.set(page, await read(dir, page)); } catch { /* left to its text */ } }
  return out;
}

/** @param {string[]} argv @returns {Promise<{ code: number, lines: string[] }>} */
export async function editCommand(argv) {
  if (argv.includes('--help') || argv.includes('-h') || !argv.length) return { code: argv.length ? 0 : 2, lines: [EDIT_HELP] };
  const { locate } = await import('./shared.mjs');
  let dir;
  try { dir = locate('.').dir; } catch (e) { return { code: 2, lines: [`adu-motion edit: ${/** @type {Error} */ (e).message}`] }; }
  if (!existsSync(join(dir, FILM_FILE))) return { code: 2, lines: [`adu-motion edit: no ${FILM_FILE} here`] };
  try {
    if (argv.includes('--log')) {
      const log = editLog(dir);
      if (!log.length) return { code: 0, lines: ['no edits kept'] };
      return { code: 0, lines: log.flatMap((e) => [`${e.when}  ${e.why ?? ''}`.trimEnd(), ...e.changed.map((l) => `   ${l}`)]) };
    }
    if (argv.includes('--undo')) {
      const entry = undoEdit(dir, { force: argv.includes('--force') });
      return { code: 0, lines: undoLines(entry, editLog(dir).length) };
    }
    let why, body;
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a === '--why') why = argv[++i];
      else if (a.startsWith('--why=')) why = a.slice(6);
      else if (a === '--dry-run' || a === '--force' || a === '--verbose') continue;
      else if (a === '-') body = readFileSync(0, 'utf8');
      else if (body === undefined) body = a;
      else return { code: 2, lines: [`adu-motion edit: one JSON (an op or a list of them); more after it: ${a}`] };
    }
    if (body === undefined) return { code: 2, lines: [EDIT_HELP] };
    let ops;
    try { ops = JSON.parse(body); } catch { return { code: 2, lines: ['adu-motion edit: the edit is JSON: {"op":"move",…} or [ … ]'] }; }
    ops = Array.isArray(ops) ? ops : [ops];
    const dryRun = argv.includes('--dry-run');
    /* who: the assistant that ran it when it says so (ADUDIR_ASSISTANT_NAME), else this command */
    const decls = await liveParamDecls(dir, ops).catch(() => null);
    const { changed } = editFilm(dir, ops, { why, dryRun, decls, verbose: argv.includes('--verbose'), by: outsideAssistant() ?? 'adu-motion edit',
      source: process.env.ADUDIR_ASSISTANT_SOURCE?.trim() || undefined });
    if (!changed.length) return { code: 0, lines: ['nothing changes'] };
    return { code: 0, lines: [...changed, '', dryRun ? 'not written (--dry-run)' : 'written; adu-motion edit --undo takes it back'] };
  } catch (e) {
    if (e instanceof EditProblem || /线索|cue/.test(/** @type {Error} */ (e).message)) return { code: 1, lines: [`adu-motion edit: ${/** @type {Error} */ (e).message}`] };
    throw e;
  }
}
