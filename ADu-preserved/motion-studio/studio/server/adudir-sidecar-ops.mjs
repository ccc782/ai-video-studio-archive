// ADuDir: pure sidecar op validation shared by the browser planner and Node writer.
import { kindOf } from '../../src/film-doc.mjs';
import { parseFilmSubtitleStyle } from './film-subtitle.mjs';
import {captionNotice,captionPath} from '../../src/adudir-media-captions.mjs';
/** Text files fileText may write (ADuDir C16): a page's code, its styles and scripts, data and captions. */
/* 用户 11-20（总指挥定）: 「只要是代码，内置助手和第三方助手都能改，甚至不是我们的 motion 模板也应该支持」 — a web project that
   is not ours has its source in more than .html / .css / .js: the source kinds of a page and of what builds one are
   written too (.ts .tsx .jsx .cjs .vue .svelte .scss .less, and the data and settings beside them: .yaml .yml .toml .xml
   .csv). Not scripts a computer runs by themselves (.sh .py .bat .cmd .ps1 …): a page and its build need none, and a
   project is copied, shared and packed. Writing is only writing: the app runs and loads none of these. */
export const FILE_TEXT_PATH = /\.(?:html?|css|scss|less|m?js|cjs|jsx|tsx?|vue|svelte|json|ya?ml|toml|xml|csv|svg|vtt|txt|md)$/i;
/** @param {new (message: string, kind: 'conflict'|'invalid') => Error} [ErrorType] */
export function checkSidecarOp(film, op, ErrorType = Error, beforeFilm = film) {
  if (op.base !== null && !/^[a-f0-9]{16}$/.test(op.base ?? '')) throw new ErrorType('字幕基线无效', 'invalid');
  if (op.text !== null && (typeof op.text !== 'string' || new TextEncoder().encode(op.text).length > 2 * 1024 * 1024)) throw new ErrorType('字幕文件过大或格式无效', 'invalid');
  // ADuDir: a page clip's own HTML, written whole by its rev (a pasted element, an undo of one). Only a page file
  // of the project that this clip alone shows; a locked clip or track is never written.
  if (op.op === 'pageText') {
    if (op.base === null || typeof op.text !== 'string') throw new ErrorType('页面写入参数无效', 'invalid');
    const clip = film.tracks.flatMap(track => track.clips.map(row => ({ row, track }))).find(({ row }) => row.id === op.clip && row.src === op.src);
    if (!clip) throw new ErrorType('页面对应的片段已改变', 'conflict');
    if (kindOf(clip.row) !== 'page') throw new ErrorType('只能写入代码场景的页面', 'invalid');
    const relative = String(op.src).split(/[?#]/)[0];
    if (!/\.html?$/i.test(relative) || relative.startsWith('/') || relative.split('/').some(part => !part || part === '..' || part === '.' || part.startsWith('.'))) throw new ErrorType('页面路径无效', 'invalid');
    if (clip.track.locked || clip.row.overrides?.some(override => !override.at && override.lock)) throw new ErrorType('片段已锁定，未写入页面', 'conflict');
    const shared = film.tracks.some(track => track.clips.some(row => row.id !== op.clip && String(row.src).split(/[?#]/)[0] === relative));
    if (shared) throw new ErrorType('这个页面还被其他片段使用，暂不能在这里改它', 'invalid');
    return relative;
  }
  // ADuDir (C16 AD-15): a text file of the project written whole by its rev: taking back an assistant's write of a page's
  // code, a style or a script (adu-motion mcp write_file / edit_file keep what it was), as a step of the editor's undo.
  // Not the film or its cues (their own ops), nothing under .adudir-motion, no file a locked clip plays.
  if (op.op === 'fileText') {
    const relative = String(op.path ?? '');
    if (!FILE_TEXT_PATH.test(relative) || relative.startsWith('/') || relative.split('/').some(part => !part || part === '..' || part === '.' || part.startsWith('.'))) throw new ErrorType('文件路径无效（工程里的文本文件）', 'invalid');
    if (relative === 'composition.html' || relative === 'cues.json') throw new ErrorType('工程和线索文件用各自的修改写入', 'invalid');
    const locked = film.tracks.some(track => track.clips.some(row => {
      const src = String(row.src).split(/[?#]/)[0], folder = src.includes('/') ? src.slice(0, src.lastIndexOf('/') + 1) : null;
      return (src === relative || (kindOf(row) === 'page' && folder && relative.startsWith(folder))) && (track.locked || row.overrides?.some(override => !override.at && override.lock));
    }));
    if (locked) throw new ErrorType('这个文件属于锁定的片段，未写入', 'conflict');
    return relative;
  }
  // ADuDir (EP41 P1): the film's cues (cues.json beside composition.html), written whole by the desktop's cue lane so a
  // drag is one step of undo. Its shape here (this module is shared with the browser); every cue is checked by
  // adudir-cues.mjs parseCues where it is written (adudir-sidecars.mjs).
  if (op.op === 'cues') {
    if (op.text != null) {
      let v = null; try { v = JSON.parse(op.text); } catch { /* said below */ }
      if (!v || typeof v !== 'object' || v.v !== 1 || !Array.isArray(v.cues)) throw new ErrorType('线索文件无效（要写成 {"v":1,"cues":[…]}）', 'invalid');
    }
    return 'cues.json';
  }
  if (op.op === 'captionStyle') {
    if (op.text != null) { try { parseFilmSubtitleStyle(JSON.parse(op.text)); } catch { throw new ErrorType('字幕样式无效', 'invalid'); } }
    return '.adudir-motion/subtitles.json';
  }
  // ADuDir: an atomic media+caption inverse can restore a sidecar for the clip's just-replaced source.
  const clip = [film,beforeFilm].flatMap(value=>value.tracks.flatMap(track=>track.clips)).find(clip=>clip.id===op.clip&&clip.src===op.src);
  if (!clip) throw new ErrorType('字幕对应的片段已改变', 'conflict');
  if (!['sound', 'video'].includes(kindOf(clip))) throw new ErrorType('字幕需绑定音频或视频源', 'invalid');
  if (op.language !== undefined && !/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(op.language)) throw new ErrorType('字幕语言无效', 'invalid');
  if (op.text != null && (!/^\uFEFF?WEBVTT(?:\s|$)/.test(op.text) && !/^WEBVTT(?:\s|$)/.test(op.text))) throw new ErrorType('WebVTT 时间无效', 'invalid');
  const relative=captionPath(clip.src,op.language);
  for(const value of[film,beforeFilm])if(value.tracks.some(track=>track.clips.some(row=>['sound','video'].includes(kindOf(row))&&captionNotice(row.src,relative)&&(track.locked||row.overrides?.some(override=>!override.at&&override.lock)))))throw new ErrorType('字幕仍被锁定片段使用，请先解锁','conflict');
  return relative;
}
