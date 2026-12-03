// @ts-check
// ADuDir: terminate only a process group created and registered by this host, including descendants.
import { execFile } from 'node:child_process';
/** @param {number} ms */
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
/** @param {number} pid */
export function processGroupAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try { process.kill(process.platform === 'win32' ? pid : -pid, 0); return true; }
  catch (error) { return !gone(error); }
}
/* macOS answers EPERM for a group whose members have all exited but are not yet reaped (git's helpers just after git
   ends, 11-12 version restore): a group this host made holds nothing else it may not signal, so that is the group gone. */
/** @param {unknown} error */
const gone = error => ['ESRCH', 'EPERM'].includes(/** @type {NodeJS.ErrnoException} */ (error)?.code ?? '');
/** @param {number} pid @param {{graceMs?:number,forceMs?:number}} [options] */
export async function closeProcessGroup(pid, { graceMs = 300, forceMs = 1500 } = {}) {
  if (!Number.isInteger(pid) || pid <= 1) return;
  if (process.platform === 'win32') {
    /* Windows 真机 11-16「版本记录」一直「正在读取版本…」: every tool is closed this way after it exits by itself, and
       taskkill takes 3–5 s on Windows (it ran into its own 3 s cap here) only to answer "process not found": it walks a
       tree from a live PID only, so a tool already gone has nothing left for it to reach. The version list runs 17 git
       calls, so it took 57 s (0.9 s now). A tool still running is ended as before, with time for taskkill to finish: on
       the same machine it needs ~3.2 s for a live process, so the old 3 s cap cut it off before the kill and a
       cancelled tool was reported as "did not terminate" while it kept running. */
    if (!processGroupAlive(pid)) return;
    await new Promise(resolve => execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 15000 }, () => resolve(undefined)));
    if (processGroupAlive(pid)) throw new Error('Media process did not terminate');
    return;
  }
  /** @param {NodeJS.Signals} name */
  const signal = name => { try { process.kill(-pid, name); } catch (error) { if (!gone(error)) throw error; } };
  if (!processGroupAlive(pid)) return;
  signal('SIGTERM');
  let until = Date.now() + graceMs;
  while (processGroupAlive(pid) && Date.now() < until) await pause(10);
  if (processGroupAlive(pid)) signal('SIGKILL');
  until = Date.now() + forceMs;
  while (processGroupAlive(pid) && Date.now() < until) await pause(10);
  if (processGroupAlive(pid)) throw new Error('Media process group did not terminate');
}
