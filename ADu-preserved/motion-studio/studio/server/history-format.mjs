// @ts-check
import { lstatSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const FORMAT = 1;
const MARKER = 'adudir-history.json';
const PROFILE = 'adudir.motion-history';

/** A missing, unsupported or unsafe marker is never an invitation to migrate history. */
export function formatOf(/** @type {string} */ gitDir) {
  try {
    const file = join(gitDir, MARKER), info = lstatSync(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 4096) return null;
    const value = JSON.parse(readFileSync(file, 'utf8'));
    return value?.profile === PROFILE && value?.version === FORMAT ? FORMAT : null;
  } catch { return null; }
}

export const markFormat = (/** @type {string} */ gitDir) => writeFile(join(gitDir, MARKER), `${JSON.stringify({ profile: PROFILE, version: FORMAT })}\n`, { flag: 'wx' });
