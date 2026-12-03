// @ts-check
// ADuDir (用户 11-12, via 总负责): one way to start every project; what differs is 阿杜's guidance. Starting a template in
// a new project, 阿杜 first settles which kind it is — said as a guess to confirm when the person's words and footage
// tell, else asked (A. B. C. …) — then reads that kind's assistant skill. The kind is kept in the project (motion.json
// project.kind, carried by every save and by the .motion) so it is not asked again; the person may change it later.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** the kinds, as the person reads them (their skills: the assistant_skill contents say which kind each is for) */
export const PROJECT_KINDS = Object.freeze({
  'talking-head': '口播动效',
  'knowledge-explainer': '知识讲解',
  vlog: 'VLOG',
  'product-promo': '产品宣传',
  'visual-creative': '视觉创意',
  other: '其他',
});

/** the project's kind, or null when not settled yet @param {string} root @returns {{ kind: string, label: string, at?: string } | null} */
export function projectKind(root) {
  try {
    const kind = JSON.parse(readFileSync(join(root, 'motion.json'), 'utf8'))?.project?.kind;
    const id = typeof kind === 'string' ? kind : kind?.id;
    return typeof id === 'string' && Object.hasOwn(PROJECT_KINDS, id) ? { kind: id, label: PROJECT_KINDS[/** @type {keyof typeof PROJECT_KINDS} */ (id)], ...(typeof kind?.at === 'string' ? { at: kind.at } : {}) } : null;
  } catch { return null; }
}

/**
 * Keep the kind (the person confirmed it, or a template that says its own). False when the project has no motion.json.
 * @param {string} root @param {string} kind @param {'person' | 'template'} [by]
 */
export function setProjectKind(root, kind, by = 'person') {
  if (!Object.hasOwn(PROJECT_KINDS, kind)) throw new Error(`kind：${Object.keys(PROJECT_KINDS).join(' / ')}`);
  const file = join(root, 'motion.json');
  if (!existsSync(file)) return false;
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  if (!manifest?.project || typeof manifest.project !== 'object') return false;
  manifest.project.kind = { id: kind, by, at: new Date().toISOString() };
  const part = `${file}.${process.pid}.kind`;
  writeFileSync(part, JSON.stringify(manifest, null, 2));
  renameSync(part, file);
  return true;
}
