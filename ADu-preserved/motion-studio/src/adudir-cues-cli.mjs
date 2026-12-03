// ADuDir (EP41 P1): `adu-motion cues`: the film's cues (cues.json, adudir-cues.mjs): where each falls now and whether
// it needs a look; set, confirm, take off.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CUES_FILE, checkCue, cueFacts, cueFilmTime, cueRound, parseCues, rowPlace } from './adudir-cues.mjs';
import { FILM_FILE, readFilmFile } from './film-doc.mjs';
import { locate } from './shared.mjs';

export const CUES_HELP = `adu-motion cues [--json]                     where each cue falls now, and which to check
adu-motion cues set <name> '<anchor json>'   add or change one (its place worked out and kept)
adu-motion cues confirm [<name> …]           what each is anchored to now is right (all when none named)
adu-motion cues rm <name> …

  A cue is a named moment of the film, kept in ${CUES_FILE} beside composition.html; a page reads it, in its own seconds,
  as its script starts: \`window.filmHost.cue('burst')\` (and a voice clip's words: \`filmHost.line('vo-o8')\` →
  { at, end, text, chars: [{ c, at }] }, punctuation's at null). Anchors:

    {"word":"偷偷","clip":"vo-o8","n":1}     the nth time a word is said in the part of the recording the clip plays (its .vtt, word by word)
    {"bar":76,"beat":1,"clip":"music-3"}    a bar (and beat) of a music clip (its .beats.json: adu-motion beats)
    {"clip":"sfx-sting","edge":"start"}     where a clip starts (or "end")
    {"at":101.2}                            a film second, set by hand

  and "offset": seconds after it. A cue follows its clip when the clip moves, is trimmed or sped up. When a voice line
  is rewritten, its cues are to be checked (\`check\`): the word is looked for again; one no longer said is \`lost\` and
  stays where it was. \`confirm\` takes them as they are now. look and render say which need a look.`;

const fmt = (s) => (s == null ? '—' : `${Math.floor(s / 60)}:${(s % 60).toFixed(3).padStart(6, '0')}`);
const anchorText = (c) => c.word !== undefined ? `「${c.word}」${c.n > 1 ? `(第 ${c.n} 次)` : ''} in ${c.clip}`
  : c.bar !== undefined ? `bar ${c.bar}${c.beat > 1 ? ` beat ${c.beat}` : ''} of ${c.clip}`
    : c.edge !== undefined ? `${c.edge} of ${c.clip}` : 'set by hand';

/** The project's film, its cues file and what they say now. */
function state(root) {
  const read = readFilmFile(readFileSync(join(root, FILM_FILE), 'utf8'));
  if (!read.doc) throw new Error(`${FILM_FILE} does not read: ${read.problems.join('; ')}`);
  const rows = new Map(read.doc.tracks.flatMap((t) => t.clips).filter((c) => c.id).map((c) => [c.id, c]));
  const file = join(root, CUES_FILE);
  const cues = existsSync(file) ? parseCues(readFileSync(file, 'utf8')) : { v: 1, cues: [] };
  const readRel = (rel) => { const f = join(root, rel); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
  const facts = cueFacts(cues, rows, readRel);
  const at = (f) => cueRound(cueFilmTime(f, f.clip ? (rows.get(f.clip) ? rowPlace(rows.get(f.clip)) : null) : null));
  return { cues, facts, at, file, rows, readRel };
}

const write = (file, cues) => writeFileSync(file, `${JSON.stringify({ v: 1, cues: cues.cues }, null, 2)}\n`);

/** @param {string[]} argv @returns {Promise<{ code: number, lines: string[] }>} */
export async function cuesCommand(argv) {
  if (argv.includes('--help') || argv.includes('-h')) return { code: 0, lines: [CUES_HELP] };
  let root;
  try { root = locate('.').dir; } catch (e) { return { code: 2, lines: [`adu-motion cues: ${/** @type {Error} */ (e).message}`] }; }
  if (!existsSync(join(root, FILM_FILE))) return { code: 2, lines: [`adu-motion cues: no ${FILM_FILE} here: cues are a film's`] };
  const [verb, ...rest] = argv.filter((a) => a !== '--json');
  const json = argv.includes('--json');
  try {
    const s = state(root);
    if (verb === undefined) {
      const rows = s.facts.map((f, i) => ({ name: f.name, at: s.at(f), status: f.status, anchor: anchorText(s.cues.cues[i]), ...(f.why ? { why: f.why } : {}) }));
      if (json) return { code: 0, lines: [JSON.stringify({ cues: rows }, null, 2)] };
      if (!rows.length) return { code: 0, lines: [`no cues yet: adu-motion cues set <name> '{"word":"…","clip":"…"}' (adu-motion cues --help)`] };
      const width = Math.max(...rows.map((r) => r.name.length));
      const lines = rows.map((r) => `${r.status === 'ok' ? ' ' : r.status === 'check' ? '?' : '✗'} ${r.name.padEnd(width)}  ${fmt(r.at)}  ${r.anchor}${r.why ? `  — ${r.why}` : ''}`);
      const open = rows.filter((r) => r.status !== 'ok').length;
      return { code: 0, lines: [...lines, '', open ? `${open} to look at: ? its line was rewritten (confirm it, or set it again); ✗ its anchor is gone (it stays where it was)` : 'all where they are anchored'] };
    }
    if (verb === 'set') {
      const [name, body] = rest;
      if (!name || !body) return { code: 2, lines: [`adu-motion cues set <name> '<anchor json>'\n\n${CUES_HELP}`] };
      let anchor;
      try { anchor = JSON.parse(body); } catch { return { code: 2, lines: ['adu-motion cues set: the anchor is JSON, e.g. \'{"word":"偷偷","clip":"vo-o8"}\''] }; }
      const { name: _ignored, ...fields } = anchor ?? {};
      const cue = checkCue({ name, ...fields });
      const [fact] = cueFacts({ cues: [cue] }, s.rows, s.readRel);
      if (fact.status === 'lost' && cue.at === undefined) return { code: 1, lines: [`adu-motion cues set: ${fact.why}`] };
      const at = fact.status === 'lost' ? undefined : s.at(fact);
      if (at == null && cue.at === undefined) {
        const row = s.rows.get(cue.clip), p = row && rowPlace(row);
        return { code: 1, lines: [`adu-motion cues set: ${anchorText(cue)} is not where the clip plays${p ? ` (it plays its file's ${p.from.toFixed(3)}–${Number.isFinite(p.length) ? (p.from + p.length * p.speed).toFixed(3) : 'end'} s)` : ''}`] };
      }
      const kept = { ...cue, ...(at != null ? { at } : {}), ...(fact.said !== undefined ? { said: fact.said } : {}) };
      if (cue.word === undefined) delete kept.said;
      const i = s.cues.cues.findIndex((c) => c.name === name);
      if (i >= 0) s.cues.cues[i] = kept; else s.cues.cues.push(kept);
      write(s.file, s.cues);
      return { code: 0, lines: [`${name}  ${fmt(kept.at)}  ${anchorText(kept)}${i >= 0 ? '  (changed)' : ''}`] };
    }
    if (verb === 'confirm') {
      const names = new Set(rest.length ? rest : s.cues.cues.map((c) => c.name));
      const unknown = [...names].filter((n) => !s.cues.cues.some((c) => c.name === n));
      if (unknown.length) return { code: 2, lines: [`adu-motion cues confirm: no cue ${unknown.join(', ')}`] };
      const said = [];
      s.cues.cues = s.cues.cues.map((c, i) => {
        if (!names.has(c.name)) return c;
        const f = s.facts[i];
        if (f.status === 'lost') { said.push(`${c.name}: ${f.why}; still at ${fmt(c.at)} (set it again, or give it an "at")`); return c; }
        const next = { ...c, at: s.at(f), ...(f.said !== undefined ? { said: f.said } : {}) };
        if (f.status === 'check' || c.at !== next.at) said.push(`${c.name}  ${fmt(next.at)}${c.at !== next.at ? `  (was ${fmt(c.at)})` : ''}`);
        return next;
      });
      write(s.file, s.cues);
      return { code: 0, lines: [...said, `${names.size} confirmed`] };
    }
    if (verb === 'rm') {
      if (!rest.length) return { code: 2, lines: ['adu-motion cues rm <name> …'] };
      const before = s.cues.cues.length;
      s.cues.cues = s.cues.cues.filter((c) => !rest.includes(c.name));
      if (s.cues.cues.length === before) return { code: 2, lines: [`adu-motion cues rm: no cue ${rest.join(', ')}`] };
      write(s.file, s.cues);
      return { code: 0, lines: [`${before - s.cues.cues.length} taken off`] };
    }
    return { code: 2, lines: [`adu-motion cues: no ${verb}\n\n${CUES_HELP}`] };
  } catch (e) { return { code: 1, lines: [`adu-motion cues: ${/** @type {Error} */ (e).message}`] }; }
}

/**
 * The cues to look at (check / lost), as lines for look and render to say: [] when all are where they are anchored.
 * @param {string} root
 */
export function cueWarnings(root) {
  if (!existsSync(join(root, CUES_FILE))) return [];
  try {
    const s = state(root);
    return s.facts.filter((f) => f.status !== 'ok').map((f) => `cue ${f.name}: ${f.why} (adu-motion cues)`);
  } catch (e) { return [`${CUES_FILE}: ${/** @type {Error} */ (e).message}`]; }
}
