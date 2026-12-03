// ADuDir: read-only facts for a completed whole-turn restore, never synthetic edit operations.
import { readProjectFilm } from './film.mjs';
import { readSourceControls } from './adudir-source-text.mjs';

const clips = film => new Map((film?.tracks ?? []).flatMap(track => track.clips ?? []).map(clip => [clip.id, clip]));
const fields = source => new Map(source.groups.flatMap(group => [
  ...group.fields.map(field => ({ ...field, kind: 'text', label: `${group.label} · ${field.label}` })),
  ...(group.objects ?? []).flatMap(object => object.fields.map(field => ({ ...field, kind: field.kind ?? 'number', label: `${group.label} · ${object.label} · ${field.label}` }))),
]).filter(field => field.kind === 'text' ? typeof field.value === 'string'
  : field.kind === 'number' ? field.value === null || typeof field.value === 'number' && Number.isFinite(field.value)
  : field.kind === 'color' && (field.value === null || typeof field.value === 'string' && /^#[a-f0-9]{6}$/i.test(field.value))).map(field => [field.id, field]));
const controls = (root, film, clip) => readSourceControls(root, film, clip).catch(() => null);

/** Snapshot roots are private immutable copies owned by the turn journal. Live
 * bundles must match at both ends, including dependencies untouched by the turn. */
export async function prepareSourceUndoDescription({ root, beforeRoot, afterRoot }) {
  const [before, after, current] = await Promise.all([beforeRoot, afterRoot, root].map(readProjectFilm));
  const desired = clips(before.value), ended = clips(after.value), live = clips(current.value), candidates = [];
  for (const [id, clip] of desired) {
    if (!/\.html?$/i.test(clip.src) || ended.get(id)?.src !== clip.src || live.get(id)?.src !== clip.src) continue;
    const [restored, previous, present] = await Promise.all([
      controls(beforeRoot, before.value, id), controls(afterRoot, after.value, id), controls(root, current.value, id),
    ]);
    if (!restored || !previous || present?.base !== previous.base || restored.base === previous.base) continue;
    const old = fields(previous), changes = [];
    for (const [field, next] of fields(restored)) {
      const was = old.get(field);
      if (!was || was.kind !== next.kind || was.value === next.value) continue;
      changes.push({ clip: id, src: clip.src, field, kind: next.kind, label: next.label,
        before: was.value, after: next.value, beforeBase: previous.base, afterBase: restored.base });
    }
    if (changes.length) candidates.push({ id, src: clip.src, restored, changes });
  }
  return async () => {
    const current = await readProjectFilm(root), live = clips(current.value), facts = [];
    for (const candidate of candidates) {
      if (live.get(candidate.id)?.src !== candidate.src) continue;
      const present = await controls(root, current.value, candidate.id);
      if (present?.base === candidate.restored.base) facts.push(...candidate.changes);
    }
    return facts;
  };
}
