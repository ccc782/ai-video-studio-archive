// ADuDir (EP41 F19, 用户 11-08: 第三方助手开发时，那边的时间线也应该更新): most assistants only write files. The desktop
// app's engine watches the folder projects an assistant has worked in (`adu-motion open`, or look / lint / render: they
// leave `.adudir-motion/opened`) and, when something is written there from outside, tells the app as `/api/working`
// does: the app shows the project when nothing is open, else tells the person once a while (MotionFileOpenBridge).
import { existsSync, watch } from 'node:fs';
import { join } from 'node:path';

/** A written path that is the project's work, not the engine's own (its cache and records) or an editor's leftovers. */
export function assistantWrite(name) {
  if (typeof name !== 'string' || !name) return true;
  const parts = name.split(/[\\/]/);
  if (parts.some((part) => part.startsWith('.') || part === 'node_modules')) return false;
  return !/(\.tmp|\.importing|\.part|\.crdownload|~|\.swp)$/i.test(parts.at(-1) ?? '');
}

/**
 * @param {{ list: () => Promise<{ id: string, name: string, path: string, missing?: boolean }[]>,
 *   tell: (project: { id: string, name: string, path: string }) => void, refreshMs?: number, debounceMs?: number, max?: number }} options
 */
export function watchAssistantProjects({ list, tell, refreshMs = 60_000, debounceMs = 1500, max = 40, warmupMs = 1000 }) {
  /** @type {Map<string, { watcher: import('node:fs').FSWatcher, project: { id: string, name: string, path: string }, timer: NodeJS.Timeout | null, since: number }>} */
  const watched = new Map();
  let closed = false;
  const drop = (path) => { const entry = watched.get(path); if (!entry) return; entry.watcher.close(); if (entry.timer) clearTimeout(entry.timer); watched.delete(path); };
  async function refresh() {
    if (closed) return;
    const projects = (await list()).filter((p) => !p.missing && existsSync(join(p.path, 'composition.html')) && existsSync(join(p.path, '.adudir-motion', 'opened'))).slice(0, max);
    if (closed) return;
    const keep = new Set(projects.map((p) => p.path));
    for (const path of [...watched.keys()]) if (!keep.has(path)) drop(path);
    for (const project of projects) {
      if (watched.has(project.path)) { watched.get(project.path).project = project; continue; }
      let watcher;
      try {
        watcher = watch(project.path, { recursive: true }, (_event, name) => {
          const entry = watched.get(project.path);
          /* macOS reports writes made just before the watch began: those are not news */
          if (!entry || Date.now() - entry.since < warmupMs || !assistantWrite(name == null ? '' : String(name))) return;
          entry.timer ??= setTimeout(() => { entry.timer = null; if (!closed) tell(entry.project); }, debounceMs);
        });
      } catch { continue; }
      watcher.on('error', () => drop(project.path));
      watched.set(project.path, { watcher, project, timer: null, since: Date.now() });
    }
  }
  const interval = setInterval(() => { void refresh().catch(() => {}); }, refreshMs);
  interval.unref?.();
  void refresh().catch(() => {});
  return {
    refresh,
    /** the folders being watched, for tests and status */
    paths: () => [...watched.keys()],
    close() { closed = true; clearInterval(interval); for (const path of [...watched.keys()]) drop(path); },
  };
}
