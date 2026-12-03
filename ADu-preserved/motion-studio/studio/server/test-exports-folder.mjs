// @ts-check
/**
 * ADuDir (11-09): a test that exports does so into a folder of its own, made for the file and taken away after it, with
 * ADUDIR_MOTION_EXPORTS put back as it was. Without it an export with no folder went to the person's Desktop (112
 * 「Curve」 sets); exports.mjs now refuses the home under a test, this keeps the tests from needing that.
 */
import { after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeTree } from '../../src/remove-tree.mjs';

/** Call at the top of a test file: its exports folder, a temporary one. */
export function tempExports() {
  const was = process.env.ADUDIR_MOTION_EXPORTS;
  const folder = mkdtempSync(join(tmpdir(), 'adudir-test-exports-'));
  process.env.ADUDIR_MOTION_EXPORTS = folder;
  after(() => {
    if (was === undefined) delete process.env.ADUDIR_MOTION_EXPORTS; else process.env.ADUDIR_MOTION_EXPORTS = was;
    removeTree(folder);
  });
  return folder;
}
