// ADuDir: semantic source-text operations carry declared identities, never caller-chosen file paths or code.
import { kindOf } from '../../src/film-doc.mjs';
// Source edits affect every reference. Until source objects have precise DOM locators, never cross a layer lock.
export function sourceLockReason(film,src) {
  if (film.tracks.some(track => track.locked && track.clips.some(c => c.src === src))) return '请先解锁场景轨道';
  if (film.tracks.some(track => track.clips.some(c => c.src === src && Array.isArray(c.overrides) && c.overrides.some(o => o?.lock === true)))) return '源页面包含锁定图层，请先解锁再修改源内容';
  return undefined;
}
/** @param {new (...args:any[]) => Error} [ErrorType] */
export function checkSourceTextOp(film, op, ErrorType = Error) {
  const home = film.tracks.find(track => track.clips.some(clip => clip.id === op.clip));
  const clip = home?.clips.find(clip => clip.id === op.clip);
  if (!clip || clip.src !== op.src || kindOf(clip) !== 'page') throw new ErrorType('源文案对应的场景已改变', 'conflict');
  const lock = sourceLockReason(film,op.src); if (lock) throw new ErrorType(lock,'conflict');
  if (typeof op.field !== 'string' || !op.field || op.field.length > 500 || !/^[a-f0-9]{64}$/.test(op.base ?? '')) throw new ErrorType('源文案身份或基线无效', 'invalid');
  if (op.op === 'sourceColor' ? typeof op.value !== 'string' || !/^#[a-f0-9]{6}$/i.test(op.value) : op.op === 'sourceNumber' ? typeof op.value !== 'number' || !Number.isFinite(op.value) : typeof op.text !== 'string' || op.text.length > 16000) throw new ErrorType('源文案格式或长度无效', 'invalid');
  return clip;
}
