// A template the person chose is what the film is made with.
//
// Aripu 11-18 (a Windows report, then the code on both systems): a template was chosen and the film was built by
// hand, page by page, with none of the template's components or animation in it. Nothing said the chosen template
// had to be used. The instructions said the opposite of any tool that refused: "换别的做法" (find another way) —
// and the other way always open is write_file. A template tool that could not run (the session not restored, the
// runtime not ready, the package not found) therefore ended, quietly, in a hand-made film.
//
// "Owed": a template is chosen for this project and has not produced anything in it yet. While it is owed, a new
// page is not written by hand without a word: the template's own entry is used first.
//
// 用户 11-20（总指挥转达并定夺）: 「模板引导是一条路线——为了少耗 token、更快出片——但绝不是限制。只要是代码，内置助手和第三方
// 助手都能改」. What 11-18 added after the first half — 「不要改成手写，把原因原样告诉用户，由用户决定」 — is withdrawn: it made
// the assistant stop at every template tool that could not run, and the person had to come back and choose. Now, when a
// step of the template's route does not work, the assistant says which step and why in one sentence and goes on: the
// template's own pages, parameters and data first, a page of its own in the template's style when that does not reach.
// It asks first only before overwriting what the person has made, or running a program out of someone else's package
// (not before spending credits: 用户 11-10 「所有积分扣取，不需要提示、不需要确认」, and nothing about credits is said in
// the conversation — a first wording of this rule had that case in, against it). What 11-18 guarded against was the template dropped WITHOUT A WORD; that is kept: a new page
// while a template is owed is written only with the reason (template_blocked), which goes into the person's edit log.
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { selectedPersonalTemplate } from './adudir-edit-copy-guide.mjs';
import { projectOrigin } from './adudir-project-origin.mjs';
import { activeInstances, readPendingTemplate } from './adudir-sealed.mjs';

/** Signs in the project that a template has produced something there (never the bare fact that one is chosen). */
const PRODUCED = ['template-instance', 'template-instances', 'closed-template', 'template-tools', 'template-page', 'template-render'];
/** The template assistant's stages from a layout onward: its plan, its preview, its film. */
const LAID_OUT = ['planning', 'plan', 'preview', 'rendering', 'rendered'];

/**
 * @param {string} root the project folder
 * @returns {{ name: string, kind: 'pro' | 'personal', how: string } | null} the chosen template still owed its film
 */
export function templateOwed(root) {
  const pending = readPendingTemplate(root);
  if (pending) return { name: String(pending.title ?? '').slice(0, 120), kind: 'pro', how: '先读 template_brief，按它的访谈和素材确定参数，再用 template_make 出片' };
  let selected = null;
  try { selected = selectedPersonalTemplate(root); } catch { /* no production record */ }
  if (!selected) return null;
  try { if (activeInstances(root).length) return null; } catch { /* not a sealed project */ }
  try { if (projectOrigin(root).why.some((/** @type {string} */ sign) => PRODUCED.includes(sign))) return null; } catch { /* decided below */ }
  try {
    const saved = JSON.parse(readFileSync(join(realpathSync(root), 'motion-assistant', 'state.json'), 'utf8'));
    if (saved?.proposal || LAID_OUT.includes(saved?.snapshot?.stage) || saved?.snapshot?.adopted) return null;
  } catch { /* chosen, nothing made */ }
  return { name: `${selected.name} ${selected.version}`.trim(), kind: 'personal', how: '按 status 给出的模板入口制作：模板支持专家编排时用 compose，否则 template_list 找到它、template_start 起步，再按返回的引导做' };
}

/** The one sentence that lets a new page be written while a template is owed: which step of the template's route does
 *  not work, and why. Null when nothing is said. @param {unknown} value */
export function templateBlockedReason(value) {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return [...text].length >= 4 ? [...text].slice(0, 200).join('') : null;
}

/* the rule itself, as status gives it, is each route's own: guidance/adudir-assistant.mjs and guidance/adu-external.mjs (TEMPLATE_FIRST_RULE) */

/** What write_file answers instead of writing a new page while a template is owed and no reason is given. @param {{ name: string, how: string }} owed */
export function templateFirstRefusal(owed) {
  return [
    `这个工程选了模板「${owed.name}」，还没有用它出过片，先走模板的路线：${owed.how}。`,
    '模板路线走不通时不用停下来：先试这套模板自己的页面和参数能不能改到位；要手写新页面，就带上 template_blocked 再写——一句话，模板路线的哪一步走不通、为什么（会记在用户的剪辑动态里），并把这句原因告诉用户。',
  ].join('\n');
}

/** The same for an assistant working through the project's collaboration folder (its `file` op). @param {{ name: string }} owed */
export function templateFirstRefusalOutside(owed) {
  return [
    `这个工程选了模板「${owed.name}」，还没有用它出过片，所以这一单里手写的新页面没有写入。`,
    '先走模板的路线：模板支持自动编排时提交 {"template":{"operation":"compose","goal":"用户的要求"}}，否则按 TEMPLATE-GUIDE.md 的当前路线提交方案（propose）。',
    '模板路线走不通时不用停下来：用一句话告诉用户是哪一步、为什么，先改模板自己的页面和内容；要手写新页面，就在 file 操作里加 "template_blocked":"这一句原因" 再提交。',
  ].join('\n');
}

/** A new page: an .html file that is not there yet. Edits to what exists, and other kinds of file, are never held back. */
export const isNewPage = (/** @type {string} */ path, /** @type {boolean} */ exists) => !exists && /\.html?$/i.test(path);
