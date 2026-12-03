// @ts-check
/**
 * 总负责 11-13 (对比窗口 #17): a page naming a file of the project whose name has a space (`assets/3 比 4.PNG`), or a `#`, `%`
 * or `?` — as a URL that is another name: a space breaks an unquoted CSS url(), a `#` or `?` ends the path, a `%` starts
 * an escape. `adu-motion lint --paths` lists each place (file:line), the name, and how to write it (encodeURI, or %20).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const PAGES = /\.(html?|m?js|css)$/i;
const SKIP = new Set(['node_modules', '.git', '.adudir-motion', 'assets']);
const MAX = 2 * 1024 * 1024;
/** what a URL path takes another way */
const AWKWARD = /[ #%?]/;

/** The page files of a project (its pages, their scripts and styles), not its media. @param {string} root @param {Set<string>} [skip] folders left out */
export function pageFiles(root, skip = SKIP) {
  /** @type {string[]} */
  const out = [];
  const walk = (/** @type {string} */ dir, /** @type {number} */ depth) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith('.') || skip.has(name) || depth > 6) continue;
      const abs = join(dir, name);
      let st;
      try { st = statSync(abs); } catch { continue; }
      if (st.isDirectory()) walk(abs, depth + 1);
      else if (PAGES.test(name) && st.size <= MAX) out.push(abs);
    }
  };
  walk(root, 0);
  return out;
}

/**
 * Each place a page names a project file whose name is awkward in a URL, as written (not encoded).
 * @param {string} root @returns {{ file: string, line: number, name: string, unquotedCss: boolean }[]}
 */
export function awkwardPaths(root) {
  /** @type {{ file: string, line: number, name: string, unquotedCss: boolean }[]} */
  const out = [];
  for (const abs of pageFiles(root)) {
    const text = readFileSync(abs, 'utf8'), base = dirname(abs);
    const seen = new Set();
    const consider = (/** @type {string} */ name, /** @type {number} */ index, /** @type {boolean} */ unquotedCss) => {
      if (!AWKWARD.test(name) || /^[a-z][a-z0-9+.-]*:/i.test(name) || name.includes('${') || name.length > 300) return;
      const there = [join(base, name), join(root, name.replace(/^\//, ''))].find((p) => { try { return statSync(p).isFile(); } catch { return false; } });
      if (!there) return;
      const line = text.slice(0, index).split('\n').length, key = `${line}:${name}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ file: relative(root, abs).split(sep).join('/'), line, name, unquotedCss });
    };
    for (const m of text.matchAll(/(["'`])([^"'`\n]{3,300}?\.[A-Za-z0-9]{2,5})\1/g)) consider(m[2], m.index ?? 0, false);
    for (const m of text.matchAll(/url\(\s*([^"')\n][^)\n]*?\.[A-Za-z0-9]{2,5})\s*\)/g)) consider(m[1], m.index ?? 0, true);
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

/** The lint's lines. @param {ReturnType<typeof awkwardPaths>} found */
export function awkwardPathLines(found) {
  if (!found.length) return ['no page names a file whose name a URL takes another way (a space, #, % or ?)'];
  return [`${found.length} place${found.length === 1 ? '' : 's'} where a page names a file whose name has a space, #, % or ? (a URL reads it another way):`,
    ...found.map((f) => `  ${f.file}:${f.line}  ${f.unquotedCss ? 'url() without quotes (broken by the space): ' : ''}「${f.name}」 → ${f.unquotedCss ? `url("${encodeURI(f.name)}")` : `encodeURI('${f.name}')  (or "${encodeURI(f.name)}")`}`),
    'In a page, build a file\'s URL with encodeURI (fetch, new URL, CSS url(), img.src from a string); or name the file without spaces.'];
}
