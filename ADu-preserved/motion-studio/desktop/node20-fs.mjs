// ADuDir: Pi uses only globSync(pattern, { cwd }); keep it working on Electron 31.
export * from 'node:fs';
import { globSync as glob } from 'tinyglobby';
export const globSync = (pattern, options = {}) => glob(pattern, { ...options, onlyFiles: false, expandDirectories: false })
  .map(path => path.replace(/\/$/, ''));
