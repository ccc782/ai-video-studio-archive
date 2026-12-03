// @ts-check
/**
 * 总指挥 11-16 (教程 #621 空间画廊: check-params and doctor said API_REQUEST_UNAVAILABLE in the deep production): a
 * protected template's steps reach MotionGit with the person's account, and the deep production reaches nothing. Those
 * steps are run by the app, outside, as its own template films are (desktop/template-setup.mjs, started by
 * electron/deep-agent/template-setup.ts), on this fixed list only, with only these arguments: the paths the guide's
 * commands take (each checked inside the instance or the project, `..` and symbolic links leading out refused), the
 * language, and the guide's literal `@vault`. Nothing else the agent says — a flag of its own, free text, an
 * environment — goes to a process that has the network and the account's key. Pure (fs and path only): the engine's
 * template_run and the app's own process both check with it.
 */
import fs from 'node:fs';
import path from 'node:path';

/** the steps run by the app (setup has its own way: no arguments at all) */
/* 用户反馈 B261121-36（总指挥 11-21）: capabilities too — the same boundary as the others (encrypted templates only, the
   arguments checked here, run by the app with this computer's linked account); it was the one step left in the sandbox */
export const APP_RUN_OPERATIONS = Object.freeze(['check-params', 'plan', 'prepare', 'preview', 'render', 'doctor', 'compose', 'capabilities']);
/** flags whose value is a path the step writes: in the instance only */
const OUTPUT_FLAGS = new Set(['--out', '--plan']);
/**
 * Flags whose value is a path the step reads: in the instance or the project.
 * 用户反馈 B261120-06 (「活力海报 · 口播讲解 · 竖屏」#624，深度制作: check-params and plan said 「这个参数不能交给模板：--timeline」):
 * the poster templates' own route (623 / 624 guide: `plan --workflow poster-kit --timeline <timeline>`, later steps
 * `--timeline @vault`, and render's `--preview-review <the inspected preview>`).
 */
const INPUT_FLAGS = new Set(['--inputs', '--timeline', '--preview-review']);
const LANGUAGES = new Set(['zh', 'en']);
/** @type {Set<unknown>} */
const LITERALS = new Set(['@vault']);
const MOST = 24;
/** Windows 11-16 (607 竖屏: check-params said 「Run setup --workflow motion-kit once in a fresh dependency cache」): the
 *  guide's `--workflow <name>` (a word, never a path or a URL), for setup (template-setup.mjs) and the steps */
export const WORKFLOW_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Windows 11-16 (607 竖屏, 19:46: preview said 「the following arguments are required: --times」, render 「Inspect
 *  unchanged preview before render」): the guide's `preview <project> --times <actual-times>`, seconds only, comma
 *  separated (`1.5,60,140`): at most 64 of them, each at most 24 hours */
const TIMES = /^\d{1,5}(?:\.\d{1,3})?(?:,\d{1,5}(?:\.\d{1,3})?){0,63}$/;
function timesArg(/** @type {unknown} */ value) {
  if (typeof value !== 'string' || !TIMES.test(value) || value.split(',').some(t => Number(t) > 86_400)) {
    throw refuse('--times 只能是逗号隔开的秒数（例如 1.5,60,140），最多 64 个');
  }
  return value;
}

const refuse = (/** @type {string} */ message) => Object.assign(new Error(message), { code: 'TEMPLATE_ARGS_INVALID' });
const within = (/** @type {string} */ dir, /** @type {string} */ target) => {
  const rel = path.relative(dir, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};
/** where a path really is: the real path of its nearest existing folder, the rest as written (a link leading out shows) */
function realOf(/** @type {string} */ target) {
  const rest = [];
  for (let at = path.resolve(target); ; at = path.dirname(at)) {
    try { return path.join(fs.realpathSync(at), ...rest.reverse()); } catch { /* not there yet */ }
    if (path.dirname(at) === at) return path.resolve(target);
    rest.push(path.basename(at));
  }
}

/**
 * The arguments a protected template's step is run with by the app, or an error (code TEMPLATE_ARGS_INVALID).
 * `args` are template_run's after mapArgs: absolute paths (project:<path> made absolute) and instance-relative ones.
 * @param {{ op: string, args: unknown, instance: string, project: string }} o
 * @returns {string[]}
 */
export function appRunArgs({ op, args, instance, project }) {
  if (!APP_RUN_OPERATIONS.includes(op)) throw refuse(`阿杜导演只替深度制作运行这些模板步骤：${APP_RUN_OPERATIONS.join('、')}`);
  if (!Array.isArray(args) || args.length > MOST) throw refuse(`参数必须是最多 ${MOST} 个字符串`);
  const home = fs.realpathSync(instance), work = fs.realpathSync(project);
  /** @param {unknown} token @param {'out' | 'in'} kind */
  const pathArg = (token, kind) => {
    if (typeof token !== 'string' || !token || token.length > 1024 || /[\0-\x1f]/.test(token)) throw refuse('路径参数不合法');
    if (token.startsWith('-')) throw refuse(`这里要一个路径：${token}`);
    if (token.split(/[\\/]/).includes('..')) throw refuse(`路径不能含 ..：${token}`);
    const at = realOf(path.isAbsolute(token) ? token : path.join(home, token));
    const ok = within(home, at) || (kind === 'in' && within(work, at));
    if (!ok) throw refuse(kind === 'out' ? `输出只能写在模板实例里：${token}` : `路径不在模板实例或工程里：${token}`);
    // what a step reads is there already: a sentence of the agent's is no file (and so goes nowhere)
    if (kind === 'in' && !fs.existsSync(at)) throw refuse(`找不到这个文件或文件夹：${token}`);
    return token;
  };
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (typeof token !== 'string') throw refuse('参数必须是字符串');
    if (token === '--language') {
      const value = args[++i];
      if (typeof value !== 'string' || !LANGUAGES.has(value)) throw refuse('--language 只能是 zh 或 en');
      out.push(token, value);
    } else if (token === '--workflow') {
      const value = args[++i];
      if (typeof value !== 'string' || !WORKFLOW_NAME.test(value)) throw refuse('--workflow 只能是模板说明里的工作流名字（小写字母、数字和 -）');
      out.push(token, value);
    } else if (token === '--times') out.push(token, timesArg(args[++i]));
    else if (token.startsWith('--times=')) out.push('--times', timesArg(token.slice('--times='.length)));
    else if (INPUT_FLAGS.has(token) && typeof args[i + 1] === 'string' && LITERALS.has(args[i + 1])) {
      // the guide's `prepare @vault --inputs @vault` (19:45: 「找不到这个文件或文件夹：@vault」): the literal, not a path
      out.push(token, args[++i]);
    } else if (OUTPUT_FLAGS.has(token) || INPUT_FLAGS.has(token)) {
      out.push(token, pathArg(args[++i], OUTPUT_FLAGS.has(token) ? 'out' : 'in'));
    } else if (LITERALS.has(token)) out.push(token);
    else if (token.startsWith('-')) throw refuse(`这个参数不能交给模板：${token}`);
    else out.push(pathArg(token, 'in'));
  }
  return out;
}
