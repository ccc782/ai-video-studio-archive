// @ts-check
/**
 * 总指挥 11-16 (教程 #910): a template's own `setup`, run by the desktop app outside its deep production's sandbox (it has
 * the network there), into the dependency cache the app keeps for that template. Started by the app's main process with
 * the toolchain's real Node (electron/deep-agent/template-setup.ts), as a process of its own: the main process never
 * loads the template tools (they reach playwright-core, which its bundle cannot hold).
 *
 *   node template-setup.mjs '{"file":"…/x.motion","instance":"…/instance","cache":"…/template-deps/910/<version>","helperCache":"…"}'
 *
 * Only these four, and the guide's workflow name ("workflow", checked here again); nothing else the agent says is passed
 * to the template's setup. Prints the helper's JSON answer on stdout,
 * its progress lines on stderr; exits 0 when the setup says ok, 1 otherwise.
 *
 * 总指挥 11-16 (教程 #621): a protected template's step (template-app-run.mjs APP_RUN_OPERATIONS), the same way:
 *
 *   node template-setup.mjs '{…the four…, "op":"check-params", "args":[…], "project":"…"}'
 *
 * its arguments checked again here (only paths in the instance or the project, the language, @vault), run with the
 * account's key file the app names in this process's environment. Prints the helper's answer, or {error:{code,message}}
 * when the step failed (exit 1).
 */
import fs from 'node:fs';
import path from 'node:path';
import { helperCommand, recheckIncompleteSetup } from '../src/adudir-mcp/tools-template.mjs';
import { appRunArgs, WORKFLOW_NAME } from '../src/adudir-mcp/template-app-run.mjs';

const given = JSON.parse(process.argv[2] ?? '{}');
for (const name of ['file', 'instance', 'cache', 'helperCache']) {
  if (typeof given[name] !== 'string' || !given[name]) { console.error(`template-setup: ${name} is missing`); process.exit(2); }
}
/** the answer written out before the process ends (stdout is a pipe: an exit right after a write can lose it) */
const finish = (/** @type {unknown} */ value, /** @type {number} */ code) => process.stdout.write(JSON.stringify(value), () => process.exit(code));
const ctx = { node: process.execPath, cacheDir: given.helperCache, progress: (/** @type {number} */ _n, /** @type {number | undefined} */ _total, /** @type {string | undefined} */ line) => { if (line) console.error(line); } };
/** a protected template's step: its arguments checked again here, then run once */
async function step() {
  let args;
  try { args = appRunArgs({ op: given.op, args: given.args, instance: given.instance, project: given.project }); }
  catch (error) { return finish({ error: { code: 'TEMPLATE_ARGS_INVALID', message: error instanceof Error ? error.message : String(error) } }, 1); }
  try {
    const result = await helperCommand(ctx, given.file, ['run', given.file, '--instance', given.instance, given.op, ...args, '--cache', given.cache], { timeoutMs: 60 * 60_000 });
    return finish(result ?? null, 0);
  } catch (error) {
    const said = /** @type {{ code?: unknown, message?: unknown }} */ (error ?? {});
    return finish({ error: { code: typeof said.code === 'string' ? said.code : 'TEMPLATE_COMMAND_FAILED', message: String(said.message ?? error).slice(0, 2000) } }, 1);
  }
}
/**
 * the template's own setup. Windows 11-16 (607 竖屏, measured with template-02-expanded@2.7.21-alpha.17, helper
 * 1.0.0-rc.57): a cache is filled once and then used by every instance; set up again, the runtime refuses it
 * (「Dependency cache exists; choose a new cache」, a workflow's 「…; use a fresh cache or doctor」), a new instance too.
 * So a cache that holds its record (dependencies.json, written last) is not set up again. A workflow the guide names
 * (`--workflow motion-kit`) has a cache of its own beside it (<cache>-kit), set up after; without it check-params said
 * 「Run setup --workflow motion-kit once in a fresh dependency cache」.
 */
async function setup() {
  const workflow = given.workflow;
  if (workflow !== undefined && (typeof workflow !== 'string' || !WORKFLOW_NAME.test(workflow))) {
    console.error('TEMPLATE_ARGS_INVALID: --workflow 只能是模板说明里的工作流名字'); process.exit(1);
  }
  const run = (/** @type {string[]} */ more) => helperCommand(ctx, given.file, ['run', given.file, '--instance', given.instance, 'setup', ...more, '--cache', given.cache], { timeoutMs: 20 * 60_000 });
  // 用户 11-19 (898 卡通讲解风): everything installed, its own last check timed out on the first launch: checked once more
  const doctor = () => helperCommand(ctx, given.file, ['run', given.file, '--instance', given.instance, 'doctor', '--cache', given.cache], { timeoutMs: 5 * 60_000 });
  try {
    /** @type {any} */
    let result = fs.existsSync(path.join(given.cache, 'dependencies.json')) ? { ok: true, status: 'dependencies-ready', reused: given.cache }
      : await run([]).catch(error => recheckIncompleteSetup(error, doctor));
    if (result?.ok === false) return finish(result, 1);
    if (workflow) {
      try { result = await run(['--workflow', workflow]); }
      catch (error) {
        // its cache was filled before (by another instance): used as it is
        if (!/Dependency cache exists/.test(String(/** @type {any} */ (error)?.message ?? error))) throw error;
        result = { ok: true, status: 'dependencies-ready', workflow, reused: true };
      }
    }
    return finish(result ?? null, result?.ok === false ? 1 : 0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
await (given.op !== undefined ? step() : setup());
