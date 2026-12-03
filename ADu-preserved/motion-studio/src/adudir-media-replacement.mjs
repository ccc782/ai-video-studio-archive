// @ts-check
// ADuDir: one pure replacement plan for the native impact preview and the serialized engine writer.
import { clipKind, kindOf, pictureRect } from './film-doc.mjs';
import {planReplacementCaptions} from './adudir-media-captions.mjs';

export const MEDIA_ORIGIN = 'data-adudir-media-origin';
export const MEDIA_INFO_FIELDS = ['kind', 'revision', 'available', 'duration', 'width', 'height', 'audio'];
export function mediaSourcePath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= 4096 && !/[:\\?#%\x00-\x1f]/.test(path)
    && !path.startsWith('/') && path.split('/').every(part => part && part !== '.' && part !== '..' && !/^\.(?:film|git)$/i.test(part))
    && ['still', 'video', 'sound'].includes(clipKind(path));
}
export function originalMedia(clip) {
  try {
    const value = JSON.parse(clip.attrs?.[MEDIA_ORIGIN] ?? 'null');
    return value?.v === 1 && mediaSourcePath(value.src) && Object.keys(value).length === 2 ? value.src : null;
  } catch { return null; }
}

/** No files or derived editor state; `source`/`target` facts are revalidated by the engine before writing. */
export function planMediaReplacement(film, op) {
  const errors = [], notes = [], uses = [], ops = [];
  const all = film.tracks.flatMap((track, index) => track.clips.map(clip => ({ clip, track, index })));
  const selected = all.filter(row => row.clip.id === op.clip);
  if (selected.length !== 1 || selected[0].clip.src !== op.src) return { errors: ['原片段已改变，请重新核对'], notes, uses, ops, total: 0 };
  if (!mediaSourcePath(op.src) || !mediaSourcePath(op.replace) || !['clip', 'source'].includes(op.scope) || !['keep', 'shorten', 'restart'].includes(op.timing)) errors.push('请选择有效的工程素材与替换范围');
  if (!op.source || !op.target) return { errors: ['请重新读取素材信息'], notes, uses, ops, total: 0 };
  if (!op.target?.available) errors.push('替代素材无法读取，请重新选择');
  if (op.source?.kind !== clipKind(op.src) || op.target?.kind !== clipKind(op.replace)) errors.push('素材类型已改变，请重新核对');
  if (op.src === op.replace) errors.push('替代素材与当前素材相同');
  if (op.restore && (op.scope !== 'clip' || originalMedia(selected[0].clip) !== op.replace)) errors.push('原素材记录已改变，请重新核对');
  const referenced = all.filter(row => row.clip.src === op.src);
  const affected = op.scope === 'source' ? referenced : selected;
  if (new Set(all.map(row => row.clip.id)).size !== all.length) errors.push('片段身份重复，请先修复工程');
  for (const { clip, track, index } of affected) {
    const kind = kindOf(clip), name = clip.attrs?.title || clip.src.split('/').pop() || '未命名素材';
    const fail = message => errors.push(`${name}：${message}`);
    if (track.locked || clip.overrides?.some(entry => !entry.at && entry.lock)) fail('轨道或片段已锁定');
    if (!['still', 'video', 'sound'].includes(kind)) { fail('代码场景不在媒体替换范围内'); continue; }
    if (kind === 'still' ? op.target.kind !== 'still' : kind === 'video' ? op.target.kind !== 'video' : !['video', 'sound'].includes(op.target.kind)) fail('替代素材类型不兼容');
    if (kind === 'sound' && !op.target.audio) fail('替代素材没有声音');
    const fields = { src: op.replace };
    const attrs = { ...clip.attrs };
    if (op.restore) delete attrs[MEDIA_ORIGIN];
    else if (!originalMedia(clip)) {
      if (attrs[MEDIA_ORIGIN]) fail('原素材记录无效，未覆盖');
      else attrs[MEDIA_ORIGIN] = JSON.stringify({ v: 1, src: clip.src });
    }
    fields.attrs = Object.keys(attrs).length ? attrs : null;
    if (kind === 'sound') fields.sound = op.target.kind === 'video' ? true : null;
    const speed = kind === 'still' ? 1 : Number(clip.speed ?? 1);
    const from = Number(clip.time?.[0] ?? 0);
    const end = Number(clip.time?.[1] ?? op.source?.duration);
    if (!(Number.isFinite(speed) && speed > 0 && Number.isFinite(from) && from >= 0 && Number.isFinite(end) && end > from)) { fail('原片段时长不可用，请先明确入点和出点'); continue; }
    let nextFrom = from, nextEnd = end;
    if (kind !== 'still') {
      const duration = op.target.duration;
      if (!(Number.isFinite(duration) && duration > 0)) fail('替代素材没有有效时长');
      else if (op.timing === 'restart') { nextFrom = 0; nextEnd = Math.min(end - from, duration); }
      else if (op.timing === 'shorten') {
        nextEnd = Math.min(end, duration);
        if (nextEnd <= from) fail('原入点已超过新素材末尾，可选择从头取片');
      } else if (end > duration + 1e-7) fail('新素材太短，无法保留原裁剪范围');
      // Resolve an implicit end before changing sources; a longer replacement must not lengthen the programme.
      fields.time = [nextFrom, nextEnd];
    }
    if (kind !== 'sound' && clip.box && (clip.box.w == null || clip.box.h == null)) {
      const rect = pictureRect(kind, { w: op.source?.width, h: op.source?.height }, film.stage ?? { w: 1920, h: 1080 }, clip.box);
      fields.box = { ...clip.box, w: rect.w, h: rect.h };
      if (!op.source?.available) notes.push(`${name}：原素材不可读取，缺失尺寸按画布估算；已有位置与旋转保留`);
    }
    const before = (end - from) / speed, after = Math.max(0, (nextEnd - nextFrom) / speed);
    uses.push({ clip: clip.id, name, track: index, start: Number(clip.at ?? 0), before, after, from, to: end, nextFrom, nextTo: nextEnd, kind, locked: Boolean(track.locked) });
    if (after < before - 1e-7) notes.push(`${name}：截短后留下间隙，后续片段不移动；超过新时长的淡入淡出等比例缩短`);
    ops.push({ op: 'fields', clip: clip.id, fields });
  }
  const captions=planReplacementCaptions(film,op);errors.push(...captions.errors);notes.push(...captions.notes);
  if (!op.captions&&affected.some(row => kindOf(row.clip) !== 'still')) notes.push('字幕跟随替代素材；原素材及原字幕文件保留，不自动迁移或重新转写');
  return { errors: [...new Set(errors)], notes: [...new Set(notes)], uses, ops: errors.length ? [] : ops, total: referenced.length, captions };
}
