// ADuDir's native project contract. Third-party .motion template/signature contracts are separate.
export const COMPOSITION_FILE = 'composition.html';
export const MANIFEST_FILE = 'motion.json';
export const PROJECT_PROFILE = 'adudir-motion-project/2';
export const PROJECT_FORMAT = 'adudir-motion-project';
export const RUNTIME_PROFILE = 'adudir.composition/1';
export const TOOL_DIR = '.adudir-motion';

export class ProjectFormatError extends Error {
  constructor(code, message) { super(message); this.name = 'ProjectFormatError'; this.code = code; this.status = 409; }
}

export function projectManifest(name, { previous, source, origin, id = globalThis.crypto.randomUUID(), now = new Date().toISOString() } = {}) {
  const prior = previous?.packageProfile === PROJECT_PROFILE ? previous : undefined;
  /* how the project was made (adudir-project-origin.mjs): carried by every save; made from a template stays so */
  const made = prior?.project?.origin?.made === 'template' ? prior.project.origin : origin ?? prior?.project?.origin;
  return {
    ...(prior ?? {}), format: PROJECT_FORMAT, specVersion: '2.0.0', packageProfile: PROJECT_PROFILE,
    project: { id: prior?.project?.id ?? id, name, createdAt: prior?.project?.createdAt ?? now, updatedAt: now,
      revision: (prior?.project?.revision ?? 0) + 1, ...(source ?? prior?.project?.source ? { source: source ?? prior.project.source } : {}),
      ...(made ? { origin: made } : {}), ...(prior?.project?.kind ? { kind: prior.project.kind } : {}) },
    runtime: { profile: RUNTIME_PROFILE, entry: COMPOSITION_FILE, engine: 'adudir-motion-studio' },
  };
}

/** Old formats are detected only to reject them; this function never converts or opens their contents. */
export function validateProjectFormat(manifest, entries) {
  const names = [...entries], old = names.some(name => name.toLowerCase() === 'film.html'), current = names.includes(COMPOSITION_FILE);
  if (old && current) throw new ProjectFormatError('project_entry_conflict', '工程同时包含旧入口和 composition.html，请按新格式重新建立工程');
  if (old || names.includes('.film') || manifest?.packageProfile === 'adudir-motion-project/1') throw new ProjectFormatError('project_legacy', '此工程使用已停用的旧格式，请按新格式重新建立工程');
  if (!current) throw new ProjectFormatError('project_entry_missing', '工程缺少 composition.html，未创建或覆盖任何入口');
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new ProjectFormatError('project_manifest_missing', '工程缺少有效的 motion.json 格式声明');
  if (manifest.packageProfile !== PROJECT_PROFILE || manifest.format !== PROJECT_FORMAT || manifest.specVersion !== '2.0.0'
    || manifest.runtime?.profile !== RUNTIME_PROFILE || manifest.runtime?.engine !== 'adudir-motion-studio') throw new ProjectFormatError('project_profile_unsupported', '不支持此阿杜 Motion 工程格式版本');
  if (manifest.runtime?.entry !== COMPOSITION_FILE) throw new ProjectFormatError('project_entry_mismatch', 'motion.json 必须声明 composition.html 为唯一工程入口');
  if (!manifest.project || typeof manifest.project.id !== 'string' || !manifest.project.id || typeof manifest.project.name !== 'string'
    || !Number.isSafeInteger(manifest.project.revision) || manifest.project.revision < 1) throw new ProjectFormatError('project_identity_invalid', '工程身份或修订无效');
  return manifest;
}
