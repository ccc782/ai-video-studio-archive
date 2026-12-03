// @ts-check
// 用户反馈 B261122-06 (总指挥 11-21): a page written with a script that cannot run (「Illegal return statement」: a `return`
// at the top of a classic script) went unnoticed until someone looked at that page. After write_file / edit_file the
// scripts of a page (.html: its inline scripts) or a script file (.js / .mjs) are read with acorn; a problem is only said,
// never stops the write. acorn may not know syntax the browser does: what acorn refuses is asked again of V8 (the
// browser's engine; this process's for a classic script, `node --check` for a module), and said only when V8 refuses it
// too — with V8's words, as the browser says them. When V8 could not be asked it is said as a maybe.
import { parse } from 'acorn';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** @typedef {{ line: number, message: string, sure: boolean }} ScriptProblem */

/** the script types a browser runs: none, JavaScript, a module (JSON, import maps and templates are not scripts) */
const RUNS = /^(?:|text\/javascript|application\/javascript|text\/ecmascript|module)$/i;

/**
 * The scripts of a file: a page's inline scripts (where each starts in the file), or a script file whole. `module`:
 * true / false, or null for a .js that may be either.
 * @param {string} path @param {string} text @returns {{ code: string, line: number, module: boolean | null }[]}
 */
export function scriptsOf(path, text) {
  if (/\.mjs$/i.test(path)) return [{ code: text, line: 1, module: true }];
  if (/\.js$/i.test(path)) return [{ code: text, line: 1, module: null }];
  if (!/\.html?$/i.test(path)) return [];
  const out = [];
  for (const m of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = m[1];
    if (/\ssrc\s*=/i.test(attrs)) continue;
    const type = (/\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1] ?? '').toLowerCase();
    if (!RUNS.test(type)) continue;
    const start = (m.index ?? 0) + m[0].indexOf('>') + 1;
    out.push({ code: m[2], line: text.slice(0, start).split('\n').length, module: type === 'module' });
  }
  return out;
}

/** acorn's refusal: its line (in the code given) and words, or null @param {string} code @param {boolean} module */
function acornRefuses(code, module) {
  try { parse(code, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script', allowHashBang: true }); return null; }
  catch (e) { const err = /** @type {any} */ (e); return { line: Number(err.loc?.line) || 1, message: String(err.message).replace(/\s*\(\d+:\d+\)$/, '') }; }
}

/** V8's word on a classic script: null (it runs), or why not @param {string} code */
function v8Script(code) {
  try { new vm.Script(code); return null; } catch (e) { return e instanceof SyntaxError ? e.message : null; }
}

/** V8's word on a module (`node --check`): null (it runs), why not, or undefined (could not ask) @param {string} code */
function v8Module(code) {
  let dir = '';
  try {
    dir = mkdtempSync(join(tmpdir(), 'adu-syntax-'));
    const file = join(dir, 'page.mjs');
    writeFileSync(file, code);
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', timeout: 10_000, windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    if (r.error) return undefined;
    if (r.status === 0) return null;
    const said = /SyntaxError: (.+)/.exec(String(r.stderr ?? ''));
    return said ? said[1].trim() : undefined;
  } catch { return undefined; } finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}

/**
 * The problems of a file's scripts (at most 3): line in the file, words, and whether V8 confirmed it.
 * @param {string} path @param {string} text
 * @param {{ acorn?: typeof acornRefuses, script?: typeof v8Script, module?: typeof v8Module }} [check] (tests)
 * @returns {ScriptProblem[]}
 */
export function scriptProblems(path, text, check = {}) {
  const refuses = check.acorn ?? acornRefuses, script = check.script ?? v8Script, module = check.module ?? v8Module;
  /** @type {ScriptProblem[]} */
  const out = [];
  for (const s of scriptsOf(path, text)) {
    let first = null, runs = false;
    for (const asModule of s.module === null ? [false, true] : [s.module]) {
      const no = refuses(s.code, asModule);
      if (!no) { runs = true; break; }
      first ??= { ...no, asModule };
    }
    if (runs || !first) continue;
    const v8 = first.asModule ? module(s.code) : script(s.code);
    if (v8 === null) continue;   // the browser's engine reads it: syntax acorn does not know
    out.push({ line: s.line + first.line - 1, message: v8 ?? first.message, sure: v8 !== undefined });
    if (out.length >= 3) break;
  }
  return out;
}
