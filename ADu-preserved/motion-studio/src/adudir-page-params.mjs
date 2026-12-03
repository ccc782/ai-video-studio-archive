// ADuDir F10/F11 (阿杜-模板制作 11-13): a page clip's declared parameters (window.film.params).
//
// livePageParams: the page opened headless and window.film.params read off it — the same reading as the properties
// panel's (studio pageframes.mjs pageParams) and the template check's, whatever way the page writes its table (a
// variable, a shorthand, an import from its own modules, helper calls). Served as look serves a project (a closed
// template's sealed pages included, under the tool service's sealed environment).
//
// pageParamDecl: read from the page's text when no browser is to hand: the film object's `params` as a literal, a
// variable of the same file (`params: PARAMS`, shorthand `params,`), or one imported from the project's own modules
// (`import { PARAMS } from './core.js'`); where it is written another way, it says where and what (so the assistant
// can write it as an object, or the tool be told).
import { posix } from 'node:path';
import { parse } from 'acorn';
import { filmLiterals, inlineScripts } from './adudir-template-scaffold.mjs';
import { readParamDecl } from './film-params.mjs';

const parseCode = (/** @type {string} */ code) => {
  for (const sourceType of /** @type {const} */ (['module', 'script'])) {
    try { return parse(code, { ecmaVersion: 'latest', sourceType, allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true, allowHashBang: true }); } catch { /* the other */ }
  }
  return null;
};
const keyOf = (/** @type {any} */ p) => (p.type === 'Property' && !p.computed ? (p.key.type === 'Identifier' ? p.key.name : p.key.value) : null);

/** The film object's `params` value node in `ast` (an object with frame and params), or null. @param {any} ast */
function filmParamsNode(ast) {
  /** @type {any} */ let found = null;
  const visit = (/** @type {any} */ node) => {
    if (found || !node || typeof node.type !== 'string') return;
    if (node.type === 'ObjectExpression') {
      const keys = node.properties.map(keyOf);
      if (keys.includes('frame') && keys.includes('params')) { found = node.properties.find((/** @type {any} */ p) => keyOf(p) === 'params').value; return; }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object' && typeof value.type === 'string') visit(value);
    }
  };
  visit(ast);
  return found;
}

/** `const NAME = …` at the top of `ast` (exported or not): its value node. @param {any} ast @param {string} name */
function declared(ast, name) {
  for (const st of ast.body) {
    const decl = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (decl?.type !== 'VariableDeclaration') continue;
    for (const d of decl.declarations) if (d.id?.type === 'Identifier' && d.id.name === name && d.init) return d.init;
  }
  return null;
}
/** where `name` is imported from in `ast`: { from, imported } @param {any} ast @param {string} name */
function importOf(ast, name) {
  for (const st of ast.body) {
    if (st.type !== 'ImportDeclaration') continue;
    for (const s of st.specifiers) if (s.local?.name === name) return { from: String(st.source.value), imported: s.type === 'ImportSpecifier' ? (s.imported.name ?? s.imported.value) : s.type === 'ImportDefaultSpecifier' ? 'default' : null };
  }
  return null;
}

/**
 * @param {string} page the page's project path @param {(rel: string) => string | null} read a project file's text, or null
 * @returns {{ params: any[], problems: string[] } | null} null: the page cannot be read
 */
export function pageParamDecl(page, read) {
  const html = read(page);
  if (html == null) return null;
  /** @type {{ code: string, file: string }[]} */ const scripts = inlineScripts(html).map((code) => ({ code, file: page }));
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"'#?]+)[^"']*["'][^>]*>/gi)) {
    if (/^[a-z][a-z0-9+.-]*:|^\//i.test(m[1])) continue;
    const rel = posix.normalize(posix.join(posix.dirname(page), m[1]));
    const code = rel.startsWith('../') ? null : read(rel);
    if (code != null) scripts.push({ code, file: rel });
  }
  for (const { code, file } of scripts) {
    const lits = filmLiterals(code);
    if (lits?.params) return readParamDecl({ params: lits.params });
    const ast = parseCode(code);
    const node = ast && filmParamsNode(ast);
    if (!node) continue;
    const said = followed(node, { ast, code }, file, read, 0);
    if ('value' in said) return readParamDecl({ params: said.value });
    return { params: [], problems: [said.why] };
  }
  return { params: [], problems: [] };
}

/** the first entry of an object literal that is not a plain value (a call, a variable…), by its path; null: all plain */
function notLiteral(/** @type {any} */ node, at = '') {
  switch (node?.type) {
    case 'Literal': return node.regex ? at || '·' : null;
    case 'TemplateLiteral': return node.expressions.length ? at || '·' : null;
    case 'UnaryExpression': return ['-', '+'].includes(node.operator) && node.argument.type === 'Literal' ? null : at || '·';
    case 'ArrayExpression': for (const [i, e] of node.elements.entries()) { const odd = notLiteral(e, `${at}[${i}]`); if (odd) return odd; } return null;
    case 'ObjectExpression': for (const p of node.properties) {
      if (p.type !== 'Property' || p.computed || p.kind !== 'init' || p.method) return at || '·';
      const odd = notLiteral(p.value, at ? `${at}.${keyOf(p)}` : String(keyOf(p))); if (odd) return odd;
    } return null;
    default: return at || '·';
  }
}
/** a params node as a value: a literal, a same-file const, or one a project module exports @returns {{ value: any } | { why: string }} */
function followed(/** @type {any} */ node, /** @type {{ ast: any, code: string }} */ at, /** @type {string} */ file, /** @type {(rel: string) => string | null} */ read, /** @type {number} */ depth) {
  const { ast, code } = at;
  if (depth > 4) return { why: `参数表在 ${file} 里引用得太深，静态读取没找到` };
  if (node.type === 'ObjectExpression') {
    const odd = notLiteral(node)
    if (odd) return { why: `参数表在 ${file} 里，其中「${odd}」不是直接写出的值（用了函数调用或变量），静态读取读不出；打开页面读取（adu-motion params）可以` };
    const lits = filmLiterals(`({frame(){}, params: ${code.slice(node.start, node.end)}})`);
    if (lits?.params) return { value: lits.params };
    return { why: `参数表在 ${file} 里，静态读取读不出它的值` };
  }
  if (node.type !== 'Identifier') return { why: `参数表在 ${file} 里写成了 ${node.type}，静态读取只认对象字面量、同文件的 const 变量和从工程模块导入的变量` };
  const local = declared(ast, node.name);
  if (local) return followed(local, at, file, read, depth + 1);
  const imp = importOf(ast, node.name);
  if (imp && imp.imported && /^\.\.?\//.test(imp.from)) {
    const rel = posix.normalize(posix.join(posix.dirname(file), imp.from));
    const text = rel.startsWith('../') ? null : read(rel);
    const there = text == null ? null : parseCode(text);
    if (!there) return { why: `参数表 ${node.name} 从 ${rel} 导入，但这个文件读不到` };
    const value = imp.imported === 'default' ? there.body.find((/** @type {any} */ s) => s.type === 'ExportDefaultDeclaration')?.declaration : declared(there, imp.imported);
    if (!value) return { why: `参数表 ${node.name} 从 ${rel} 导入，但那里没有找到 const ${imp.imported} = …` };
    return followed(value, { ast: there, code: /** @type {string} */ (text) }, rel, read, depth + 1);
  }
  return { why: `参数表 ${node.name} 在 ${file} 里定义的方式静态读取没找到（只认同文件的 const 和从工程内相对路径导入的变量）` };
}

/**
 * The page opened headless and its window.film.params read, as the properties panel reads it.
 * @param {string} root the project @param {string} page its project path
 * @returns {Promise<{ params: any[], problems: string[] }>}
 */
export async function livePageParams(root, page) {
  const { serve, launch } = await import('./host.mjs');
  const server = await serve(root);
  let browser = null;
  try {
    browser = await launch();
    const tab = await browser.newPage();
    await tab.goto(`${server.url}/${page.split('/').map(encodeURIComponent).join('/')}`, { waitUntil: 'load', timeout: 30_000 });
    await tab.waitForFunction(() => Boolean(/** @type {any} */ (window).film), null, { timeout: 15_000 }).catch(() => {});
    const raw = await tab.evaluate(() => {
      const declared = /** @type {any} */ (window).film?.params;
      try { return declared && typeof declared === 'object' ? JSON.parse(JSON.stringify(declared)) : null; } catch { return null; }
    });
    return raw ? readParamDecl({ params: raw }) : { params: [], problems: [] };
  } finally {
    await browser?.close().catch(() => {});
    await server.close();
  }
}
