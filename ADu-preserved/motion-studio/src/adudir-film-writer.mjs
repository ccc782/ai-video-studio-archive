// ADuDir: a Motion project written from a compiled film (a VLOG's plan compiled by the backend, vlog/film_compiler.py:
// profile `adudir.vlog-film/1`). The film's value goes through this engine's own reader and writer (film-doc), so what
// is written is a composition.html the editor reads strictly; footage is linked, not copied (each file a link in
// assets/footage/, its folder a place the person linked: media-links.mjs), so its words (.vtt) sit beside it in the
// project and nothing is written where the footage is. Used by the CLI script and by the desktop app.
import { copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { filmHtml, readFilmFile } from './film-doc.mjs';
import { addLinkedPlaces } from './media-links.mjs';
import { COMPOSITION_FILE, MANIFEST_FILE, TOOL_DIR, projectManifest } from './project-format.mjs';

/**
 * @typedef {{ profile: 'adudir.vlog-film/1', stage: { w: number, h: number }, fps: number, headCss: string,
 *   value: { stage: { w: number, h: number }, tracks: unknown[] }, links: { project: string, target: string }[],
 *   copies: { project: string, source: string }[], files: { project: string, text: string }[],
 *   subtitleStyle: Record<string, unknown> | null, scenes: { id: string, label: string, startSec: number, durationSec: number, role?: string }[],
 *   notes: string[] }} CompiledFilm
 */

/** A project path the build names: relative, inside the project, in assets/ (but composition.html and the tool folder). */
function inside(root, rel) {
  if (typeof rel !== 'string' || !rel || isAbsolute(rel) || rel.includes('\0')) throw new Error(`not a project path: ${rel}`);
  const abs = normalize(join(root, rel));
  const back = relative(root, abs);
  if (back.startsWith('..') || isAbsolute(back) || back.split(sep)[0] !== 'assets') throw new Error(`a compiled film writes only into assets/: ${rel}`);
  return abs;
}

/**
 * Windows-adapt 11-15: a footage link. A symlink as before; where the system refuses one (Windows without admin rights
 * or Developer Mode: EPERM), a hard link to the same file (same disk, no extra space), else a copy.
 * @param {string} target @param {string} at @param {{ symlink?: typeof symlinkSync, link?: typeof linkSync, copy?: typeof copyFileSync }} [fs]
 */
export function linkFootage(target, at, fs = {}) {
  try { (fs.symlink ?? symlinkSync)(target, at); return 'symlink'; } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOTSUP'].includes(/** @type {any} */ (error)?.code)) throw error;
  }
  try { (fs.link ?? linkSync)(target, at); return 'hardlink'; } catch { /* another disk, or links not allowed there */ }
  (fs.copy ?? copyFileSync)(target, at);
  return 'copy';
}

/**
 * Write `build` as the Motion project in `root` (made when missing). A folder that already holds a film is refused
 * unless `replace`: then its composition.html, links and copied files are written anew (the person's history and
 * settings in the tool folder are kept). Returns what was written.
 * `home`: Studio's home, where the places the person linked are kept (the desktop app's engine home).
 * @param {string} root @param {CompiledFilm} build @param {{ name?: string, replace?: boolean, home?: string }} [opts]
 */
export function writeCompiledFilm(root, build, opts = {}) {
  if (build?.profile !== 'adudir.vlog-film/1') throw new Error('not a compiled film (adudir.vlog-film/1)');
  if (existsSync(join(root, COMPOSITION_FILE)) && !opts.replace) throw new Error(`${root} already holds a film: write it elsewhere, or replace it`);
  /* the film first, read back by the engine's own reader before anything is written */
  const { w, h } = build.stage;
  const before = `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=${w}, height=${h}">\n`
    + `${build.headCss ? `<style>\n${build.headCss.trim()}\n</style>\n` : ''}</head>\n<body>\n</body>\n</html>\n`;
  const html = filmHtml(build.value, before);
  const { problems: wrong, held } = readFilmFile(html);
  /* 用户反馈 B261120-41: a clip that does not read is held back on reading; a film written new holds none */
  const problems = [...wrong, ...(held ?? []).flatMap((h) => h.problems)];
  if (problems.length) throw new Error(`the compiled film does not read: ${problems.slice(0, 8).join('; ')}`);
  for (const p of [...build.links, ...build.copies, ...build.files]) inside(root, p.project);
  mkdirSync(root, { recursive: true });

  /* footage: a link per file, each file's folder a linked place */
  const places = new Set();
  for (const link of build.links) {
    const at = inside(root, link.project);
    if (!existsSync(link.target)) throw new Error(`footage not found: ${link.target}`);
    mkdirSync(dirname(at), { recursive: true });
    let present = false;
    try { present = lstatSync(at).isSymbolicLink() || existsSync(at); } catch { /* none */ }
    if (present) rmSync(at, { force: true });
    linkFootage(link.target, at);
    places.add(dirname(realpathSync.native(link.target)));
  }
  if (places.size) addLinkedPlaces([...places], { home: opts.home });
  for (const copy of build.copies) {
    const at = inside(root, copy.project);
    mkdirSync(dirname(at), { recursive: true });
    copyFileSync(copy.source, at);
  }
  for (const file of build.files) {
    const at = inside(root, file.project);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, file.text);
  }
  const tool = join(root, TOOL_DIR);
  mkdirSync(tool, { recursive: true });
  if (build.subtitleStyle) writeFileSync(join(tool, 'subtitles.json'), `${JSON.stringify(build.subtitleStyle, null, 2)}\n`);
  writeFileSync(join(tool, 'settings.json'), `${JSON.stringify({ fps: build.fps }, null, 2)}\n`);
  writeFileSync(join(tool, 'vlog-scenes.json'), `${JSON.stringify({ v: 1, segments: build.scenes }, null, 2)}\n`);
  if (!existsSync(join(root, MANIFEST_FILE))) writeFileSync(join(root, MANIFEST_FILE), `${JSON.stringify(projectManifest(opts.name ?? 'VLOG'), null, 2)}\n`);
  writeFileSync(join(root, COMPOSITION_FILE), html);
  return { composition: join(root, COMPOSITION_FILE), links: build.links.length, copies: build.copies.length, files: build.files.length, places: [...places] };
}

/** Whether a folder is empty (or missing). @param {string} dir */
export function emptyFolder(dir) {
  try { return readdirSync(dir).filter((n) => n !== '.DS_Store').length === 0; } catch { return true; }
}
