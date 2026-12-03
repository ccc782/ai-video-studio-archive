// @ts-check
/**
 * ADuDir: `adu-motion project [set --fps <n|auto>]`: the project's own settings, in its composition.html. Its frame
 * rate (`<meta name="film-fps">`, adudir-film-fps.mjs) is what render, look and exports make it at when none is named.
 * Run where the project is (or below it). Exit 0 done, 1 it could not be written, 2 not a project or a wrong command.
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILM_FILE, FILM_FPS, filmFpsOf, filmHtml, readFilmFile } from './film-doc.mjs';
import { describeFps } from './adudir-film-fps.mjs';
import { locate } from './shared.mjs';

const HELP = [
  'adu-motion project                      the project\'s settings: its frame rate',
  'adu-motion project set --fps <n|auto>    its frame rate: ' + FILM_FPS.join(', ') + ', or auto (as its footage is: one',
  '                                         rate, that one; several, the highest; none, 30); --fps none takes it away (30)',
  '',
  '  render, look and exports make the film at it when no --fps is named; --fps on them still wins.',
];

/** @param {string[]} argv @returns {Promise<{ code: number, lines: string[] }>} */
export async function projectCommand(argv) {
  if (argv.includes('--help') || argv.includes('-h')) return { code: 0, lines: HELP };
  let where;
  try { where = locate('.'); } catch (e) { return { code: 2, lines: [`adu-motion project: ${/** @type {Error} */ (e).message}`] }; }
  if (!where.isFilm) return { code: 2, lines: ['adu-motion project: not in a project (no composition.html here or above); `adu-motion open` makes one'] };
  const file = join(where.dir, FILM_FILE);
  const text = readFileSync(file, 'utf8');
  const read = readFilmFile(text);
  if (!read.doc || !read.value) return { code: 1, lines: ['adu-motion project: composition.html has problems to fix first:', ...read.problems.map((p) => `  ${p}`)] };
  if (argv.length === 0) {
    return { code: 0, lines: [`project  ${where.root}`, `fps      ${await describeFps(read.doc, where.root)}`, `stage    ${read.doc.stage.w}×${read.doc.stage.h}`] };
  }
  if (argv[0] !== 'set') return { code: 2, lines: [`adu-motion project: unknown ${argv[0]}`, ...HELP] };
  const i = argv.indexOf('--fps');
  const eq = argv.find((a) => a.startsWith('--fps='));
  const raw = eq ? eq.slice(6) : i >= 0 ? argv[i + 1] : undefined;
  if (raw === undefined) return { code: 2, lines: ['adu-motion project set: say what, e.g. --fps 60', ...HELP] };
  const none = raw === 'none' || raw === 'off';
  const fps = none ? undefined : filmFpsOf(raw);
  if (!none && fps === undefined) return { code: 2, lines: [`adu-motion project set: --fps is ${FILM_FPS.join(', ')}, auto or none, not ${raw}`] };
  const value = /** @type {Record<string, unknown>} */ (structuredClone(read.value));
  if (fps === undefined) delete value.fps; else value.fps = fps;
  const next = filmHtml(/** @type {any} */ (value), text);
  if (next !== text) {
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, next);
    renameSync(tmp, file);
  }
  const after = readFilmFile(next).doc;
  return { code: 0, lines: [`fps      ${after ? await describeFps(after, where.root) : '?'}`] };
}
