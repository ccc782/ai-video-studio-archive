// @ts-check
/**
 * A project's composition.html as Studio changes it: read with its revision, edited by clip id, written atomically over what
 * it was (what an edit leaves alone keeps its text).
 *
 * The agent and the person edit the same file. Studio never addresses a clip by its place (a track index and a clip
 * index move whenever the agent rewrites the file); every operation names the clip by its id. An edit carries the
 * revision it was made against; when the file changed since, the operations are replayed on the newer file, and any
 * that names a clip no longer there fails the whole edit instead of landing on another clip.
 */
// ADuDir: VTT/style changes share the edit endpoint, clip validation, baseline and undo receipts.
import { prepareSidecars } from './adudir-sidecars.mjs';
import { notePersonCaptions } from './adudir-caption-person.mjs';
// ADuDir: source, its declaration and runtime plan share the same serialized edit and undo receipt.
import { prepareSourceText } from './adudir-source-text.mjs';
import { prepareMediaReplacements } from './adudir-media-replacement.mjs';
import {prepareSceneLibrary,SceneLibraryError} from './adudir-scene-library.mjs';
import {verifySceneSequence} from './adudir-scene-sequence.mjs'; // ADuDir: validate source and film before/after planning.
import { revOf, FilmDocumentWitnesses, validFilmDocumentRequest } from './adudir-film-document.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { heldClipsNote, FILM_FILE, filmHtml, readFilm, readFilmFile } from '../../src/film-doc.mjs';
import { EditError, applyOps } from './ops.mjs';
import { writeAtomic } from './atomic.mjs';

export { EditError };

/** @typedef {import('./ops.mjs').FilmValue} FilmValue @typedef {import('./ops.mjs').Op} Op */

/** What a folder starts as: one 1920×1080 stage and no clips. */
export const EMPTY_FILM = Object.freeze({ stage: Object.freeze({ w: 1920, h: 1080 }), fps: 'auto', tracks: Object.freeze([]) }); // ADuDir: a new film's frame rate is its footage's (adudir-film-fps.mjs)

/** The revision of a composition.html text: what an edit is made against. */
export { revOf };
const documents = new FilmDocumentWitnesses();

/**
 * The film as it is on disk: its text, revision, the raw value (clips named, see readFilm) and the checked edit, or the
 * problems that keep it from being one. A folder without composition.html reads as an empty film.
 * @param {string} root
 */
export async function readProjectFilm(root) {
  let text;
  try { text = await readFile(join(root, FILM_FILE), 'utf8'); }
  catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'ENOENT') throw e;
    text = '';
  }
  const rev = revOf(text);
  if (!text.trim()) return { text, rev, value: null, doc: null, problems: [`${FILM_FILE} is empty`] };
  const { value, doc, problems, held } = readFilmFile(text);
  /* 用户反馈 B261120-41: clips held back (the rest open), and what to tell the person */
  return { text, rev, value: doc ? value : null, doc, problems, ...(held?.length ? { held, heldNote: heldClipsNote(held) } : {}) };
}

/**
 * A clip's overrides (SPEC §1), by its id, as composition.html has them now: what its thumbnails are drawn with. Null when it
 * has none, or no clip has that id.
 * @param {string} root @param {string} id
 */
export async function clipOverrides(root, id) {
  const { value } = await readProjectFilm(root);
  for (const track of value?.tracks ?? []) {
    for (const clip of track.clips ?? []) if (clip.id === id) return clip.overrides?.length ? clip.overrides : null;
  }
  return null;
}

/**
 * composition.html as Studio writes it: over `before` (its text as read), so what did not change stays as it was, through a
 * temporary file so no reader sees half.
 * @param {string} root @param {FilmValue} value @param {string} [before]
 */
export async function writeProjectFilm(root, value, before = '') {
  const text = filmHtml(value, before);
  return writeFilmText(root,text);
}
/** @param {string} root @param {string} text */
async function writeFilmText(root,text) {
  const path = join(root, FILM_FILE);
  await writeAtomic(path, text);
  return { text, rev: revOf(text) };
}

/**
 * Apply an edit to the film on disk. `base` is the revision the edit was made against; a newer file gets the same
 * operations by clip id. Returns the new text, revision, the value written and the checked edit. Throws EditError:
 * `conflict` when an operation names a clip that is gone, `invalid` when the result is not a film.
 * @param {string} root @param {string | null} base @param {Op[]} ops
 */
// ADuDir: serialize engine writers per workspace, while still detecting direct external file changes.
const edits = new Map();
// ADuDir: source readers do not observe the middle of a local three-file commit.
/** @param {string} root */
export async function waitForFilmEdits(root) { await edits.get(root)?.catch(() => {}); }
/** ADuDir: whole-version writes share the existing source/film writer queue.
 * @template T @param {string} root @param {()=>Promise<T>} task @returns {Promise<T>} */
export async function withFilmWriter(root, task) {
  const run=(edits.get(root)??Promise.resolve()).catch(()=>{}).then(task);
  edits.set(root,run);
  try{return await run;}finally{if(edits.get(root)===run)edits.delete(root);}
}
// ADuDir: retain the public edit signature after introducing the serialized writer.
/** @param {string} root @param {string|null} base @param {Op[]} ops @param {{strict?:boolean,document?:import('./adudir-film-document.mjs').FilmDocumentRequest,beforePublish?:()=>Promise<void>}} [options] */
export async function editProjectFilm(root, base, ops, options = {}) {
  return withFilmWriter(root,()=>editProjectFilmLocked(root, base, ops, options));
}
/** @param {string} root @param {string|null} base @param {Op[]} ops @param {{strict?:boolean,document?:import('./adudir-film-document.mjs').FilmDocumentRequest,beforePublish?:()=>Promise<void>}} [options] */
async function editProjectFilmLocked(root, base, ops, { strict = false, document, beforePublish } = {}) {
  if(!Array.isArray(ops))throw new EditError('an edit needs an operation array','invalid');
  if(document!==undefined&&!validFilmDocumentRequest(document,strict))throw new EditError('原始文档恢复参数无效，请重新读取后重试','invalid');
  const current = await readProjectFilm(root);
  // ADuDir: an inverse delta was checked against a specific graph; it is never rebased onto a newer film.
  if(ops.some(op=>op.op==='sceneHistory')&&base!==current.rev)throw new EditError('场景历史基线已有新修改，请刷新后重试','conflict');
  if(ops.some(op=>op.op==='sceneSequence')){
    if(base!==current.rev)throw new EditError('场景时间线已有新修改，请刷新后重新编排','conflict');
    await verifySceneSequence(root,current.value,ops,EditError);
  }
  // ADuDir: a selective undo was planned from this exact value; a newer edit is kept, never overwritten.
  if (strict && base !== current.rev) throw new EditError('film changed while undo was being prepared; refresh and retry', 'conflict');
  /* a composition.html that does not read is the agent's to fix: Studio never writes over it */
  if (!current.value && current.text.trim()) throw new EditError(current.problems.join('\n'), 'invalid');
  const media = await prepareMediaReplacements(root, ops, strict, EditError, /** @type {FilmValue} */(current.value ?? EMPTY_FILM));
  const prepared=media.ops??ops;
  const library=await prepareSceneLibrary(root,current.value??EMPTY_FILM,prepared).catch(error=>{if(!(error instanceof SceneLibraryError))throw error;const conflict=new EditError(error.message,'conflict');conflict.cause=error;throw conflict;});
  const baseline=/** @type {FilmValue} */ (structuredClone(current.value ?? EMPTY_FILM));
  const value = document && !prepared.length ? baseline : applyOps(baseline, prepared,{sceneLibrary:library.entry});
  const { doc, problems } = readFilm(value);
  if (!doc) throw new EditError(problems.join('\n'), 'invalid');
  const sidecars = await prepareSidecars(root, value, prepared, EditError, /** @type {FilmValue} */(current.value ?? EMPTY_FILM));
  const sources = await prepareSourceText(root, value, prepared, EditError);
  await sidecars.write();
  let written;
  try {
    await library.write(value);
    await sources.write();
    if ((await readProjectFilm(root)).rev !== current.rev) throw new EditError('film changed during edit; refresh and retry', 'conflict');
    await media.verify();
    await verifySceneSequence(root,current.value,ops,EditError);
    await library.verify();
    if ((await readProjectFilm(root)).rev !== current.rev) throw new EditError('film changed during final edit validation; refresh and retry', 'conflict');
    const proposed=filmHtml(value,current.text);
    const original=documents.restore(root,document,current.rev,readFilmFile(proposed).value);
    if (beforePublish) {
      if ((await readProjectFilm(root)).rev !== current.rev) throw new EditError('film changed during host authorization; refresh and retry', 'conflict');
      await media.verify();
      await beforePublish();
      if ((await readProjectFilm(root)).rev !== current.rev) throw new EditError('film changed during host authorization; refresh and retry', 'conflict');
    }
    // An expired document-only witness must remain a true no-op.
    written=await writeFilmText(root,original??(!ops.length&&document?current.text:proposed));
  } catch (error) { await sources.rollback(); await sidecars.rollback(); await library.rollback();if(error instanceof SceneLibraryError){const conflict=new EditError(error.message,'conflict');conflict.cause=error;throw conflict;} throw error; }
  // ADuDir: history in the native editor records the value actually edited, including any agent rebase.
  // ADuDir: history compares the authored graph that really round-trips, including omitted default at=0 on undo/redo.
  const receiptValue=readFilmFile(written.text).value;
  /* aicode-22 11-15: the subtitles the person typed in the desktop app, remembered line by line (adudir-caption-person.mjs) */
  await notePersonCaptions(root, sidecars.changes);
  if(current.value)documents.remember(root,current.text,current.value);
  if(receiptValue)documents.remember(root,written.text,receiptValue);
  return { ...written, beforeRev:current.rev, fileChanges: [...sidecars.changes, ...sources.changes],
    // Semantic fields can name one representative file while updating several actual style copies.
    filePaths: [...new Set([...sidecars.changes.filter(change => change.before !== change.after).map(change => change.path), ...sources.filePaths, ...library.filePaths])],
    fileVersions: { ...sidecars.fileVersions, ...sources.fileVersions, ...library.fileVersions }, before: current.value ?? EMPTY_FILM, value:receiptValue, doc, rebased: base != null && base !== current.rev };
}

