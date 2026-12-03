// @ts-check
// ADuDir (EP41 R5 F7): `adu-motion captions [style [json]]`: the subtitle style of the project around the current folder,
// read or changed from the command line, for an assistant working without the desktop app. The same file the editors
// and every export read (.adudir-motion/subtitles.json), checked field by field as they check it.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const CAPTIONS_HELP = `adu-motion captions [style [json] | translate <language> | lines | text | split | merge | retime]

  (none)        the film's subtitles: how many lines, the languages they are translated into, the style in short
  style         the subtitle style as JSON (what the editors, look --subtitles and render --subtitles draw)
  lines [a-b] [--words] [--json]
                each line the film plays on the film's clock: its id (<clip>#<n>), film seconds, words; --words: each
                word's film second. A word the clip's in or out point cuts away is marked ✂ (where a cut eats a word)
  text <id> "<words>" [--why "…"]          a line's words, everywhere it is said (its .vtt cue, pages saying it); "" takes the
                                             line out. A line the person typed in ADu Director is left as they wrote it
                                             unless --override-person (only when they asked)
  split <id> <n | after:"…" | t:<s>> [--why] the line in two: at character n, after those words, or at a film second
  merge <id> [--why]                         the line and the next line of the same recording, one line
  retime <id> <from> <to> [--why]            the line to film seconds, its words kept in proportion
  retime <id> word <k> <s> [--why]           its k-th timed word to start at a film second
                A recording cut shorter (sentences taken out of it): adu-motion get asr --src <it> --keep-words times every line
                again from it, their words kept (the person's too), lines cut out taken out — not a .vtt written whole
                Each change is one step in the person's 剪辑动态: adu-motion edit --undo takes it back
  translate <language> [--max-total <credits>] [--yes]
                a first translation of every subtitle (e.g. en), priced first (an estimate); over --max-total it is
                refused. Charges to the linked MotionGit account require approval in ADu Director, even with --yes.
                Kept beside each recording as <name>.<language>.vtt
  style <json>  change it: only the fields given; an object is merged into the one there (font, pos, stroke, shadow,
                box, karaoke, secondary, fonts), null takes a layer away (stroke, shadow, box, karaoke, secondary),
                "look" sets a ready-made look first and keeps the size. Example:

    adu-motion captions style '{"look":"crisp","font":{"weight":600},"bilingual":true,"language":"en",
      "karaoke":{"mode":"color","color":"#ffd400"},
      "secondary":{"sizeRatio":0.68,"weight":600,"fill":"rgba(255,255,255,.88)"},
      "fonts":{"zh":"PingFang SC","en":"Geist"},"pos":{"x":0.5,"y":0.905}}'

  karaoke.mode   color (the word being said takes the accent, said words go back to white; the default audit expects) · fill (every word said so far stays lit) · box · pop
  secondary      the translation line of a bilingual pair: sizeRatio (0.4–1 of the original), weight, fill, strokeWidthEm
                 (its own outline in its own em; a thin Latin face on a light picture wants less than the original's)
  fonts          a typeface per language code; Latin ones set the Latin letters of every line (Chinese typesetting).
                 A family the project's pages declare with @font-face is drawn from the project's file
  looks          outline · bar · bold · yellow · clean · crisp
  lineCells      the longest subtitle in a line with Chinese, in cells (a full-width character 1, the rest ½): 8–24,
                 16 when not set. Lines are cut at punctuation first, then where it costs least (EP41: 13)

  A value out of range is brought into it, and said. With the desktop app open on this project, prefer
  \`adu-motion job setCaptionStyle\`: the change then goes through the app's undo.`;

const OBJECTS = new Set(['font', 'pos', 'stroke', 'shadow', 'box', 'karaoke', 'secondary', 'fonts', 'voices']);

/** The project around `from` (the folder holding composition.html), else null. @param {string} from */
function projectAround(from) {
  for (let up = resolve(from); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) return up;
  return null;
}

/**
 * A patch over a stored style: merged as the editors merge theirs (caption-style.ts patchCaptionStyle).
 * @param {Record<string, unknown>} current the style as parsed @param {Record<string, unknown>} patch
 * @param {Record<string, unknown>} looks FILM_SUBTITLE_LOOKS
 */
export function mergeCaptionStyle(current, patch, looks) {
  /** @type {Record<string, unknown>} */
  let next = { ...current };
  if ('look' in patch) {
    const look = /** @type {Record<string, any>} */ (looks[/** @type {string} */ (patch.look)]);
    const font = /** @type {Record<string, unknown>} */ (current.font);
    next = { ...next, ...structuredClone(look), font: { ...look.font, sizePct: font.sizePct } };
  }
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'look') continue;
    const was = next[key];
    next[key] = OBJECTS.has(key) && value && typeof value === 'object' && !Array.isArray(value)
      ? { ...(was && typeof was === 'object' ? was : {}), ...value }
      : value;
  }
  return next;
}

/** What a patch asked for that the style did not keep as given (out of range, unknown). @param {unknown} asked @param {unknown} kept @param {string} at */
function differences(asked, kept, at) {
  /** @type {string[]} */
  const out = [];
  if (asked && typeof asked === 'object' && !Array.isArray(asked)) {
    for (const [k, v] of Object.entries(asked)) {
      const there = kept && typeof kept === 'object' ? /** @type {Record<string, unknown>} */ (kept)[k] : undefined;
      if (v === null && there === undefined) continue;
      out.push(...differences(v, there, at ? `${at}.${k}` : k));
    }
    return out;
  }
  if (JSON.stringify(asked) !== JSON.stringify(kept)) out.push(`${at}: ${JSON.stringify(asked)} → ${JSON.stringify(kept ?? null)}`);
  return out;
}

/**
 * The subtitle band of the film at `root`, said in its page px: from BAND_ABOVE over the highest line to the frame's
 * bottom (look --subtitles calls words in it 「subtitle band」), and where the lines themselves are. Null-safe: a film
 * that cannot be opened says so.
 * @param {string} root @returns {Promise<string>}
 */
async function subtitleBand(root) {
  try {
    const { look } = await import('./look.mjs');
    const r = /** @type {any} */ (await look([root], { subtitles: true, bandOnly: true }));
    if (!r.band) return 'subtitle band: not measured (the film did not open: adu-motion look says why)';
    const { top, bottom, linesTop, linesBottom, above } = r.band;
    return `subtitle band (page px, ${r.stage.w}×${r.stage.h}): y ${top}–${bottom}; the lines y ${linesTop}–${linesBottom} (the band starts ${above} px above the highest line); keep the picture's words above y ${top}`;
  } catch (e) { return `subtitle band: not measured (${/** @type {Error} */ (e).message})`; }
}

/** @param {string[]} argv @param {{ cwd?: string, band?: boolean, ask?: (root: string, offer: import('../studio/server/providers/contract.mjs').Spend) => Promise<'allow' | 'deny' | 'timeout' | null> }} [opts] @returns {Promise<{ code: number, lines: string[] }>} */
export async function captionsCommand(argv, opts = {}) {
  if (argv.includes('--help') || argv.includes('-h')) return { code: 0, lines: [CAPTIONS_HELP] };
  /* 阿杜-模板制作 11-14（宣传片实测 #10）: the app's own call (electron/deep-agent/tool-get.ts) writes --max-total=<n>; it fell
     through to the usage line, so no translation the assistant asked for ever ran — both forms are one */
  /* …and its runner (tool-get.ts runGet) adds --events=<file> --job=<id> to every paid command: not this one's, left out */
  const [what, json, ...extra] = argv.filter((a) => !/^--(?:events|job)=/.test(a)).flatMap((a) => /^--max-total=/.test(a) ? ['--max-total', a.slice('--max-total='.length)] : [a]);
  /* ADuDir (EP41 report): a first translation of every subtitle into a language, by the translation service (the
     linked MotionGit account when none is chosen): kept as each recording's <name>.<language>.vtt, the person's to read
     and correct in the editor; a line translated before and not changed since is kept */
  if (what === 'translate') {
    const root = projectAround(opts.cwd ?? '.');
    if (!root) return { code: 2, lines: [`adu-motion captions translate: ${resolve(opts.cwd ?? '.')} is not in a project (no composition.html around it)`] };
    /* C16 (c5): --max-total <credits> and --yes, as a paid get */
    const at = extra.indexOf('--max-total'), rest = extra.filter((a, i) => a !== '--yes' && (at < 0 || i !== at && i !== at + 1));
    if (!json || rest.length || (at >= 0 && extra[at + 1] === undefined)) return { code: 2, lines: ['adu-motion captions translate <language> [--max-total <credits>] [--yes]   e.g. adu-motion captions translate en --max-total 20'] };
    const [{ translateFilmSubtitles }, { subtitleTranslator }] = await Promise.all([import('../studio/server/captions.mjs'), import('../studio/server/get.mjs')]);
    const ask = opts.ask ?? (await import('../studio/client.mjs')).askForSubtitleCredits;
    const translate = await subtitleTranslator(root, offer => ask(root, offer));
    if (!translate) return { code: 1, lines: ['adu-motion captions translate: no service translates here: link the MotionGit account in ADu Director, or connect one that translates in Studio (Settings → Providers)'] };
    /* priced first (c5: chat is not quoted, so an estimate, said to be one): a dry pass asks the very lines a run would
       translate (each request refused at once, nothing kept), then the cap */
    const { maxTotal, overMax, translatePrice } = await import('../studio/server/adudir-paid-gets.mjs');
    let max;
    try { max = maxTotal(at >= 0 ? extra[at + 1] : undefined); } catch (e) { return { code: 2, lines: [`adu-motion captions translate: ${/** @type {Error} */ (e).message}`] }; }
    /** @type {string[]} */
    const wanted = [];
    const dry = Object.assign(async (/** @type {{ lines: string[] }} */ job) => { wanted.push(...job.lines); throw Object.assign(new Error('priced, not sent'), { requestRejected: true }); },
      { translationPolicy: translate.translationPolicy, checkConfiguration: translate.checkConfiguration });
    await translateFilmSubtitles(root, json, { translate: /** @type {any} */ (dry) }).catch(() => null);
    if (wanted.length) {
      const price = translatePrice(wanted);
      const refused = overMax(price.credits, max, true);
      if (refused) return { code: 1, lines: [`adu-motion captions translate: ${refused}`] };
    }
    try {
      const done = await translateFilmSubtitles(root, json, { translate });
      return { code: done.failed.length ? 1 : 0, lines: [
        `translated into ${json}: ${done.translated.length} recording${done.translated.length === 1 ? '' : 's'}${done.already ? `; ${done.already} already were` : ''}${done.same ? `; ${done.same} already in ${json}` : ''}`,
        ...done.translated.map((src) => `  ${src}`),
        ...done.failed.map((f) => `✗ ${f.src}: ${f.error}`),
        'A first draft: read it in the editor (更多 → 字幕语言), or show it under the original: adu-motion captions style \'{"bilingual":true,"language":"' + json + '"}\'',
      ] };
    } catch (e) { return { code: 1, lines: [`adu-motion captions translate: ${/** @type {Error} */ (e).message}`] }; }
  }
  /* 总负责 11-13 (对比窗口 #1, #6): the lines on the film's clock, and a line changed without editing a .vtt */
  if (what === 'lines' || ['text', 'split', 'merge', 'retime'].includes(what)) {
    const root = projectAround(opts.cwd ?? '.');
    if (!root) return { code: 2, lines: [`adu-motion captions ${what}: ${resolve(opts.cwd ?? '.')} is not in a project (no composition.html around it)`] };
    const { filmLines, filmLinesText, lineEdit } = await import('./adudir-caption-edit.mjs');
    const args = argv.slice(1);
    const flag = (/** @type {string} */ name) => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
    try {
      if (what === 'lines') {
        const words = args.includes('--words'), asJson = args.includes('--json');
        const range = args.find((a) => /^\d+(\.\d+)?-\d+(\.\d+)?$/.test(a));
        const [from, to] = range ? range.split('-').map(Number) : [];
        const lines = filmLines(root, { ...(range ? { from, to } : {}) });
        if (asJson) return { code: 0, lines: [JSON.stringify(lines, null, 1)] };
        return { code: 0, lines: [lines.length ? filmLinesText(lines, { words }) : 'no subtitle line plays there'] };
      }
      const why = flag('--why');
      /* aicode-22 11-15: a line the person typed in ADu Director is left alone unless this */
      const overridePerson = args.includes('--override-person');
      if (overridePerson) args.splice(args.indexOf('--override-person'), 1);
      const [id, a, b, c] = args;
      if (!id) return { code: 2, lines: [`adu-motion captions ${what} <id> …  (ids: adu-motion captions lines)`] };
      /** @type {any} */
      let change;
      if (what === 'text') {
        if (a === undefined) return { code: 2, lines: ['adu-motion captions text <id> "<words>"   ("" takes the line out)'] };
        change = { op: 'text', id, text: String(a), overridePerson };
      }
      else if (what === 'merge') change = { op: 'merge', id };
      else if (what === 'split') {
        if (a === undefined) return { code: 2, lines: ['adu-motion captions split <id> <n | after:"…" | t:<film second>>'] };
        change = /^\d+$/.test(a) ? { op: 'split', id, at: Number(a) } : a.startsWith('after:') ? { op: 'split', id, after: a.slice(6) } : a.startsWith('t:') ? { op: 'split', id, time: Number(a.slice(2)) } : null;
        if (!change) return { code: 2, lines: ['adu-motion captions split <id> <n | after:"…" | t:<film second>>'] };
      } else if (a === 'word') change = { op: 'retime', id, word: Number(b), at: Number(c) };
      else change = { op: 'retime', id, from: Number(a), to: Number(b) };
      const { files, said } = lineEdit(root, change);
      if (!files.length) return { code: 0, lines: said };
      const { writeFiles } = await import('./adudir-edit.mjs');
      const step = writeFiles(root, files, { why: why ?? `captions ${what} ${id}`, by: 'cli' });
      return { code: 0, lines: [...said, ...step.changed, 'one step in 剪辑动态: adu-motion edit --undo takes it back'] };
    } catch (e) { return { code: 1, lines: [`adu-motion captions ${what}: ${/** @type {Error} */ (e).message}`] }; }
  }
  if ((what && what !== 'style') || extra.length) return { code: 2, lines: [`adu-motion captions: ${what && what !== 'style' ? `no such part: ${what}` : 'one JSON argument (quote it)'}`, '', CAPTIONS_HELP] };
  const root = projectAround(opts.cwd ?? '.');
  if (!root) return { code: 2, lines: [`adu-motion captions: ${resolve(opts.cwd ?? '.')} is not in a project (no composition.html around it)`] };
  const [{ readSubtitleStyle, writeSubtitleStyle, filmCaptions }, subtitle] = await Promise.all([
    import('../studio/server/captions.mjs'), import('../studio/server/film-subtitle.mjs'),
  ]);
  const stored = (await readSubtitleStyle(root)) ?? subtitle.parseFilmSubtitleStyle(null);
  if (!what) {
    const { cues, languages, sourceLanguage } = await filmCaptions(root);
    const k = stored.karaoke ? `${stored.karaoke.mode} ${stored.karaoke.color}` : 'off';
    /* adudir-66 11-13 (#20): where the subtitle band is, in the film's page px, each line laid out as look --subtitles lays
       it out (no more working it back from 「move it up ≈13 px」) */
    const band = cues.length && opts.band !== false ? await subtitleBand(root) : null;
    return { code: 0, lines: [
      `${cues.length} lines${sourceLanguage ? ` in ${sourceLanguage}` : ''}; translated into: ${languages.join(', ') || 'none'}`,
      `style: ${stored.on ? 'on' : 'off'} · look ${subtitle.matchFilmSubtitleLook(stored) ?? 'custom'} · ${stored.font.sizePct}% · weight ${stored.font.weight}`
        + ` · karaoke ${k} · ${stored.language ? `${stored.bilingual ? 'bilingual ' : ''}${stored.language}` : 'original'}`
        + `${stored.fonts ? ` · fonts ${Object.entries(stored.fonts).map(([c, f]) => `${c}=${f}`).join(' ')}` : ''}`,
      ...(band ? [band] : []),
      `(adu-motion captions style: the whole style as JSON)`,
    ] };
  }
  if (json === undefined) return { code: 0, lines: [JSON.stringify(stored, null, 2)] };
  /** @type {unknown} */
  let patch;
  try { patch = JSON.parse(json); } catch (e) { return { code: 2, lines: [`adu-motion captions style: not JSON: ${/** @type {Error} */ (e).message}`] }; }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { code: 2, lines: ['adu-motion captions style: give an object, e.g. {"look":"crisp"}'] };
  const fields = new Set([...Object.keys(subtitle.FILM_SUBTITLE_DEFAULT), 'look', 'fonts', 'voices', 'lineCells']);
  const unknown = Object.keys(patch).filter((k) => !fields.has(k));
  if (unknown.length) return { code: 2, lines: [`adu-motion captions style: no such field: ${unknown.join(', ')}; fields: ${[...fields].join(', ')}`] };
  const p = /** @type {Record<string, unknown>} */ (patch);
  if ('look' in p && !(typeof p.look === 'string' && p.look in subtitle.FILM_SUBTITLE_LOOKS)) return { code: 2, lines: [`adu-motion captions style: look is one of ${subtitle.FILM_SUBTITLE_LOOK_IDS.join(', ')}`] };
  const merged = mergeCaptionStyle(/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (stored)), p, subtitle.FILM_SUBTITLE_LOOKS);
  const written = await writeSubtitleStyle(root, merged);
  const { look: _look, ...asked } = p;
  const changed = differences(asked, written, '');
  return { code: 0, lines: [
    ...(changed.length ? [`kept differently (out of range or not understood): ${changed.join('; ')}`] : []),
    JSON.stringify(written, null, 2),
  ] };
}
