#!/usr/bin/env node
import '../src/adudir-windows-hide.mjs'; // first: no console window for what a command starts (W0061)
import { parseArgs } from 'node:util';
import { frameRate } from '../src/frame-rate.mjs';

const USAGE = `adu-motion — a film is a function of time: given t, it draws that moment

  adu-motion open   [folder | url]      start or open a project; the ADu Director desktop app shows it to the person
  adu-motion look   [what] [t | a-b]    check the film and draw it: a contact sheet with its sound and loudness
  adu-motion render [a-b]               the MP4, saved beside composition.html
  adu-motion lint   --subtitle-overlap [a-b]   every time words in the picture run into a subtitle line
  adu-motion lint   --subtitle-fragments      subtitles a cut left as scraps (under 1 s or 2 characters) not joined to a neighbour
  adu-motion lint   --subtitle-cuts           subtitle lines a cut runs through (one source line shown by two clips)
  adu-motion compare [--mark | t … | a-b]  the film now against the film as it was marked: what else a change changed
  adu-motion preview-check [--from a --to b]   ADuDir: how the preview plays the film, measured (late, frozen, cuts; --latency)
  adu-motion board  [--from <file.md>] [--open]   ADuDir: the R / F / S task board of a project's assistants: each item's state, who has it, its commits on the main line
  adu-motion lib    [list | add <name@x.y.z>]   ADuDir: shared libraries built in at fixed versions (motion-primitives, three…), copied into the project
  adu-motion audit  [--rules] [--video <f>]   ADuDir: check the project against the rules of what may show (other companies' tools, addresses, words, music, faces)
  adu-motion version <commit>          read a native Motion version (no writes)
  adu-motion mcp [--project <folder>] serve the project's tools to an agent over stdio (MCP); see adu-motion mcp --help
  adu-motion status                    the engine and the ADu Director app: their code, unsaved projects; background engines started (EP41)
  adu-motion cache  [--clean a,b|all]  the project's cache, part by part: how big, what it holds, whether it is made again; --clean empties those parts
  adu-motion app restart [--save-all | --snapshot]   restart the app without losing unsaved work
  adu-motion studio stop [--all]       stop a background engine a command started (it stops by itself after 10 unused minutes)
  adu-motion queue  [limit <n> | run …]  the machine's one render queue: who holds its browsers; a cap; a command that holds some
  adu-motion engine [pin | compare …]  the engines that drew the project; one kept for it; two compared on it, shot by shot
  adu-motion get    [what] [--options]  voice-over, music, sound effects, transcripts, images, video, from a connected service
  adu-motion beats  <audio>             a song's BPM, beats, bars, sections and accents (JSON beside it in a project)
  adu-motion reverse analyze|build|describe   ADuDir: a reference film as a template of its rhythm (cuts, sections, titles,
                                      captions, dissolves): measured into a blueprint, built with your own footage
  adu-motion duck   [--bake]            what the music ducking under the voice does (data-adudir-duck); --bake: as points
  adu-motion cues   [set|confirm|rm]    the film's named moments (cues.json) pages time to: filmHost.cue('burst')
  adu-motion edit   '<op json>'         change the film by what it holds (move, trim, fade, words, cues, shift…), with --undo
  adu-motion captions [style [json]]    the subtitle style (bilingual, word color, fonts…): read it, or change it
  adu-motion job    <action> [json]     ADuDir: direct Adu on the person's open project (adu-motion job --help; contract: adu-motion jobs)
  adu-motion project [set --fps <n|auto>]  ADuDir: the project's settings: its frame rate (render, look and exports take it)
  adu-motion template <pack|check|publish>  ADuDir: the project's own template (template/): checked, packed, published to MotionGit

  Run with no arguments for the manual; \`adu-motion <command> --help\` for one command's options; --version for the version.
  look, render and get work on the project around the current folder.
  Exit status: 0 done, 1 the film or the command failed (the output says why), 2 not a project or a wrong command.`;

/* one command's help: what it does, what it takes, where its output goes */
const COMMAND_HELP = {
  open: `adu-motion open [folder | url] [--keep]

  folder   a new film: a folder named after it (made if missing); or an existing project
           An empty new folder gets composition.html and motion.json. Existing projects must declare the current
           ADuDir format; old entries, missing entries and conflicting entries are rejected. Not a code project
           (package.json, Cargo.toml, go.mod, pyproject.toml…): the film gets a folder of its own inside it.
  --keep   shown in the desktop app at once and put in 我的工程 (the home page's project list) by its own name, so the
           person finds it there again after a restart (without it an opened folder is a preview until they keep it)
  url      a film on GitHub or GitLab: a repository (https://github.com/owner/repo) or a folder in one
           (…/tree/main/<folder>), copied into the projects library without its git history, then opened
  without  the project around the current folder, else the one opened last, else none (the person opens or starts
           one in the app). The current folder is never made a project: name it (.) for that.
  --eval <file.motion | folder>   an evaluation instance only (a development build run with ADUDIR_PURPOSE=eval): a saved
           .motion opened as a person opening the file would, or a project folder opened in place and shown at once
           (not only a notice, whatever project is on screen). Any other app refuses it.

  Shows the project in the ADu Director desktop app, which edits the folder in place and shows every change you write.
  When the app is closed it is started (as it was last started on this computer) and waited for. Nothing opens in a
  browser: there is no web version.`,
  look: `adu-motion look [what] [t | a-b]

  what   the project (default), a web page (.html), or a media file (video, image, sound)
  t      one frame at full size, e.g. 4.5
  a-b    a dense sheet of a stretch, e.g. 3-6
         without either: a contact sheet of the whole thing, its sound and loudness, and a check that
         the same t draws the same picture

  Writes PNGs under .adudir-motion/cache/look/ of the project and prints their paths. With the desktop app running, the
  person's own film stays on their screen: the app opens this one when nothing is open there, else tells them you are
  working on it. A project the app has never shown is opened there first when the app is closed (it is started).

  --count <n>     frames in a sheet (12)
  --subtitles     the film's subtitles over each frame, in the person's style, as an export burns them in; words in the
                  picture that run into the subtitle line are boxed and said, with how far to move them
  --checks        the skill's checks measured on the rendered film (<folder>.mp4 beside composition.html, or --film <file>),
                  nothing drawn: 动态 (定格, 缓慢漂移, 单次运动过长, 纯滚动过长; ten frames a second, the subtitle band and
                  the presenter's window left out), 画面 (叠化: a frame that is two pictures mixed, held against the
                  summary; 主色突变: the dominant colour switching for good, said only), 可读性 (密字, 字不停: a frame a
                  second read by Vision), 口播兑现 (a number a line says and the picture does not show), and a last line:
                  still share and dead lines against the limits. A page drawing the presenter itself says where with
                  window.__filmPresenterRect(t) → { x, y, w, h } in its px (or null): left out as a presenter's window.
                  A stretch right as it is goes in look-exempt.json beside composition.html:
                  [{ "from": 56, "to": 60, "why": "片尾收束", "checks": ["定格"] }] — then said as exempt
  --seams         each seam of the main picture track, half a second each side, a frame every four (seams.png); a frame
                  0.1–0.3 s after a cut flatter than both sides (a dissolve's grey where a cut was meant) is said`,
  lint: `adu-motion lint --subtitle-overlap [a-b] | --subtitle-fragments | --subtitle-cuts | --paths | --libs | --rules

  --paths: each place a page names a file of the project whose name has a space, #, % or ? as written (a URL reads it
  another way: an unquoted CSS url() breaks at the space): file:line, the name, and encodeURI(…) to write instead.
  --libs: each place a page takes a library ADu Director has built in (three.js…) from the network (a CDN) or from a copy
  of its own (vendor/three/three.module.js, addons one file each): file:line, and the adu-motion lib add and import to
  write instead (the project's checked copy, vendor/three@0.170.0.mjs: the core and its addons in one file).

  Every moment a subtitle line is up (its start, every 0.25 s, its end; a range: only there): words in the picture (a
  page's text, or detail a canvas draws under the line) that run into it, as stretches of time, each with what it is,
  how much it covers, how far to move it up (in the page's px), and a picture of its worst moment with the subtitle
  line (dashed yellow) and what runs into it (red) boxed. Nothing is drawn but those pictures; the film is not changed.

  The picture as composited is measured too (macOS, its Vision framework; nothing sent anywhere), a moment a second
  of each line: words painted on a canvas, burned into a video or a picture (named by the element that draws them),
  a face under the subtitle line (a person's window), words over a face, and words past the title-safe frame when the
  person turned it on (an upright film with 安全框 or 竖屏遮挡区 among its guides; the rules' layout.safe). Words the pages write as text are said once, from their DOM; words under a dark layer, read but
  faint, are not said. ADUDIR_PICTURE_CHECK=0 leaves the picture unmeasured (and says so).`,
  render: `adu-motion render [a-b]

  Render the project around the current folder to video.
  The whole film goes to <project>/<folder name>.mp4, beside composition.html; a range (a-b) goes to .adudir-motion/cache/render/.
  A project the desktop app has never shown is opened there first (as for look).

  --out <file>    another path; .webm or .mov with --alpha
  --overwrite     replace the film at that path once the new one is made (without it, one there already is said
                  before anything is drawn)
  --fps <n>       frame rate: decimal or fraction, e.g. 29.97, 30000/1001, 12.5 (the project's; 30 when it names none)
  --4k            3840 px wide              --scale <n>     any device pixel ratio
  --blur          motion blur (8 samples)   --samples <n>   --shutter <0..1>
  --verify        check the film once made: each cut against its moment drawn afresh (a missing clip, two shots
                  averaged), black flashes, decoding, loudness; a report beside it (<film>.verify.json); exit 1
                  when a check fails: the film is not ready to deliver
  --report        a delivery report beside the film (<film>.report.html), checked as --verify checks it: its size,
                  length, rate, loudness, every check, a picture of each shot, every file it took and where it came
                  from (the built-in libraries' licenses), MotionGit credits, the engine and project versions.
                  Made by default for a whole film (most often a delivery); --no-report leaves it out; for a stretch
                  (a-b) only with --report
  --wait-for-workers <s>  wait up to s seconds for all --workers browsers before starting (then starts with what is
                     free, no error); without it a render starts with what is free and takes more as others end
  --frame-quality <n>  the frames' JPEG quality as drawn (default 90; 95: frame for frame as before 90 was the default,
                  and footage from full-size copies)
  --verify-full   as --verify, and the film decoded whole once more before it is published (by default each chunk is
                  decoded whole as it is made, one kept from before checked by its bytes, and the joined film decoded
                  around its joins)
  --check <film>  draw nothing: check a film made before (of the same stretch, --subtitles and --loudness as it was
                  made with) as --verify does
  --stack <n>     with --blur: moments drawn at once in one page, averaged by the browser (default 4 of 8; a stretch
                  where footage plays is drawn one at a time; 1: one capture each everywhere, the pictures exactly
                  as before, about 2 times slower)
  --alpha         transparent background    --workers <n>   parallel browsers
  --layered       footage by FFmpeg (VideoToolbox on a Mac), pages by the browser as transparent layers
  --hdr           with --layered: keep HLG (HEVC 10-bit)   --software  with --layered: no VideoToolbox
  --subtitles     burn the film's subtitles in, drawn as the editor shows them (its style: bilingual, word color…)
  --loudness=<n>  the sound at n LUFS (-70 to -5; -14 for online video), true peaks under -1 dBTP; the
                  picture is not touched. Write it with = so the minus sign is read as the value

  The film is drawn in chunks of up to 5 s, one browser per chunk, --workers at a time (default: one for every two
  cores, 3 GB of memory each, 8 GB with --blur's stacking, at most 8). Without a terminal it says every 5 s how many
  frames are drawn, how fast, and how long is left. A render that stopped (Ctrl-C, cancelled, a crash, the app quit) is resumed by the same
  render again: only the chunks it had not finished are drawn. Its chunks wait in .adudir-motion/cache/render/ for
  two weeks.

  Before a frame is drawn it looks at the room on the disks it writes (the film, and its chunks while they wait to be
  joined): too little is said at once, with how much is missing and what of the project's cache can be cleaned
  (adu-motion cache); --no-space-check does not look. A disk that fills up meanwhile is said as such: which disk,
  where the chunks are; the same command goes on from them.

  --status        draw nothing: what each stopped render kept (with a range or --out, that render's), each chunk
                  checked (a damaged one is removed, so it is drawn again), what is being drawn now, and whether
                  the next render can use them`,
};

/* `adu-motion` alone: the manual, the whole of what an agent needs to know. `get` takes any options its verb has,
   so it goes to Studio (studio/client.mjs) before the fixed options below are parsed. */
const RAW = process.argv.slice(2);
/* the command as the agent can type it here: the one that ran it when it says so (ADUDIR_MOTION_RUN: the development
   checkout's .dev/bin/adu-motion), through npx always the newest (npx keeps the first one it fetched for a bare name),
   else `adu-motion` where it is installed */
const RUN = process.env.ADUDIR_MOTION_RUN || 'adu-motion';
/**
 * A newer engine, said once in a line before what the command prints (upstream's npm check; off in ADu Director): looked up on npm (at most daily, briefly) when
 * a session starts (the manual, open), else only as learnt before, so look, render and get never wait for it.
 */
// ADuDir: this command updates with the desktop host; never advertise or fetch upstream packages.
const updateNotice = async () => {};
// ADuDir C16 (AD-15): the tool bridge of Aripu 深度制作, a stdio MCP server over one project (src/adudir-mcp/server.mjs).
// Before anything prints: its stdout is the MCP channel.
if (RAW[0] === 'mcp') {
  if (RAW.includes('--help') || RAW.includes('-h')) {
    process.stderr.write(`${RUN} mcp [--project <folder>]   serve the project's tools to an agent over stdio (MCP): look, render, edit, write_file…\n`
      + '  every write says why and is kept in the person\'s activity log as 「Aripu 深度制作」, to be taken back one by one\n');
    process.exit(0);
  }
  const at = RAW.indexOf('--project');
  const project = at >= 0 ? RAW[at + 1] : RAW.find((a) => a.startsWith('--project='))?.slice(10) ?? process.cwd();
  if (!project) { process.stderr.write(`${RUN} mcp: --project <the project's folder>\n`); process.exit(2); }
  const { serveStdio } = await import('../src/adudir-mcp/server.mjs');
  try { await serveStdio({ project }); } catch (e) { process.stderr.write(`${RUN} mcp: ${e instanceof Error ? e.message : e}\n`); process.exit(2); }
} else {
/* ADuDir C19 phase 2: a project with a closed template's instance is made by the desktop's own expert (阿杜): another
   assistant's commands in it get one sentence (the commands 阿杜's tools run carry the desktop's way in: ADUDIR_DEEP_HOST) */
if (RAW.length && !['open', 'status', 'queue', 'studio', 'app', 'version', '--version', '-v', '--help', '-h'].includes(RAW[0]) && !(process.env.ADUDIR_DEEP_HOST && process.env.ADUDIR_DEEP_HOST_TOKEN)) {
  const { closedProjectAt, CLOSED_REFUSAL } = await import('../src/adudir-sealed.mjs');
  if (closedProjectAt(process.cwd())) { console.error(CLOSED_REFUSAL); process.exit(3); }
}
if (RAW.length === 0) {
  const { readFileSync } = await import('node:fs');
  await updateNotice(true);
  // ADuDir (EP41 R7): which ADu Director profile this command belongs to, when the app wrote it (two can be installed)
  if (process.env.ADUDIR_APP_DATA_DIR) console.log(`> 这个 adu-motion 属于阿杜导演的配置：${process.env.ADUDIR_APP_DATA_DIR}\n`);
  console.log(readFileSync(new URL('../MANUAL.md', import.meta.url), 'utf8'));
  process.exit(0);
}
// ADuDir 阿杜接活：给外部助手看的合同(由 contracts/adu-jobs 生成，与 MCP adudir_guide 同一份)。
if (RAW.length === 1 && RAW[0] === 'jobs') {
  const { readFileSync } = await import('node:fs');
  console.log(readFileSync(new URL('../ASSISTANT_JOBS.md', import.meta.url), 'utf8'));
  process.exit(0);
}
// ADuDir 阿杜接活：命令行派活。转给 App 写好的接活启动脚本(adudir-mcp job …)，与 MCP 工具同一套实现；
// 令牌只在 App 私有目录的 runtime.json 里，这里不碰。
if (RAW[0] === 'job') {
  const { existsSync } = await import('node:fs');
  const { spawn } = await import('node:child_process');
  const { homedir } = await import('node:os');
  const { join } = await import('node:path');
  const data = process.env.ADUDIR_APP_DATA_DIR || (process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'ADuDir')
    : process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'ADuDir')
      : join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'ADuDir'));
  const launcher = process.env.ADUDIR_ASSISTANT_LAUNCHER
    || join(data, 'assistant-gateway', 'bin', process.platform === 'win32' ? 'adudir-mcp.cmd' : 'adudir-mcp');
  if (!existsSync(launcher)) {
    console.error(`${RUN} job: 没找到阿杜的接活入口(${launcher})。请用户打开一次阿杜导演桌面版(启动时会生成)，再重试。`);
    process.exit(2);
  }
  const child = spawn(launcher, ['job', ...RAW.slice(1)], { stdio: 'inherit', shell: process.platform === 'win32' });
  child.on('error', (error) => { console.error(`${RUN} job: ${error.message}`); process.exit(1); });
  child.on('exit', (code) => process.exit(code ?? 1));
  await new Promise(() => {});
}
if (RAW.length === 1 && (RAW[0] === '--version' || RAW[0] === '-v')) {
  const { readFileSync } = await import('node:fs');
  console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  process.exit(0);
}
if (RAW[0] === 'version') {
  const result = await (await import('../studio/native-version-client.mjs')).nativeVersionCommand(RAW.slice(1));
  // ADuDir: a source page can exceed the pipe buffer; await flushing before exiting Electron's Node20.
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
await updateNotice(RAW[0] === 'open');
/* ADuDir 内测资格 (用户 11-15; 总指挥 11-16 Mac 1.3.1, 用户: 「必须有内测验证码才能使用所有功能」): without it only what
   looks and reads runs — anything that makes, changes, brings in, translates, packs or exports a film waits for a 邀请码,
   as in the app (src/adudir-beta.mjs). Help alone (`<command> --help`) is free; a flag inside the arguments is not (an
   option's value can be `--status`). `mcp` and `job` start: their tools ask on their own (adudir-mcp/server.mjs; the app) */
const BETA_FREE = new Set(['jobs', 'status', 'app', 'studio', 'queue', 'cache', 'params', 'board', 'lint', 'audit', 'preview-check', 'compare', 'engine', 'look', 'mcp', 'job', 'help']);
const betaMaking = Boolean(RAW[0]) && !RAW[0].startsWith('-')
  && !(RAW.length === 2 && (RAW[1] === '--help' || RAW[1] === '-h'))
  && (!BETA_FREE.has(RAW[0]) || (RAW[0] === 'app' && RAW.includes('--record')))
  && !(RAW[0] === 'template' && RAW[1] === 'check');
if (betaMaking) {
  const beta = await import('../src/adudir-beta.mjs');
  /* 总指挥 11-21: by the feature each command is (src/adudir-cli-features.mjs) — 内测资格, or that feature opened to everyone
     by the signed policy, as 阿杜's tools and the engine's exports */
  const { commandAllowed } = await import('../src/adudir-cli-features.mjs');
  if (!commandAllowed(RAW, (features) => beta.betaAllowedFor(features))) {
    console.error(`${RUN} ${RAW[0]}: ${beta.BETA_REFUSAL}`);
    process.exit(3);
  }
}
/* EP41 (F6 + 版本可见): the engine and the app it runs in — their code, unsaved projects, a restart that loses nothing */
/* EP41 (report P1): a project kept on an engine (adu-motion engine pin): render and look run that engine's command,
   once, unless --any-engine */
if ((RAW[0] === 'render' || RAW[0] === 'look') && !process.env.ADUDIR_ENGINE_PINNED) {
  const any = RAW.includes('--any-engine');
  if (any) RAW.splice(RAW.indexOf('--any-engine'), 1);
  else {
    const { locate } = await import('../src/shared.mjs');
    let root = null;
    /* the project named right after the command (render [folder] a-b …), else the one around the current folder */
    const named = RAW[1] && !RAW[1].startsWith('-') && !/^\d/.test(RAW[1]) ? RAW[1] : '.';
    try { root = locate(named).root; } catch { /* not a project: said by the command */ }
    const { readPin, engineNow, engineBin } = await import('../src/adudir-engine-pin.mjs');
    const pin = root ? readPin(root) : null;
    if (pin && pin.commit !== engineNow().commit) {
      let bin = null;
      try { bin = engineBin(pin.commit); } catch (e) { console.error(`${RUN}: the engine this project is pinned to (${pin.commit.slice(0, 9)}) could not be taken out: ${/** @type {Error} */ (e).message}`); process.exit(1); }
      if (!bin) { console.error(`${RUN}: this project is pinned to engine ${pin.commit.slice(0, 9)}, which this install cannot run (no repository): \`${RUN} engine unpin\`, or --any-engine`); process.exit(1); }
      console.error(`${RUN}: this project is pinned to engine ${pin.commit.slice(0, 9)}: drawn by it (\`${RUN} engine unpin\` to use this one, ${String(engineNow().commit ?? 'installed').slice(0, 9)})`);
      /* its browsers taken from the machine's queue for it (an engine older than the queue would not ask) */
      const { runEngine } = await import('../src/adudir-engine-pin.mjs');
      process.exit(await runEngine(bin, RAW, { env: { ...process.env, ADUDIR_ENGINE_PINNED: pin.commit } }));
    }
  }
}
/* EP41 (report P1): the engines that drew this project; one kept for it; two compared on it */
if (RAW[0] === 'engine') {
  const e = await import('../src/adudir-engine-pin.mjs');
  const { locate, outDir } = await import('../src/shared.mjs');
  const rest = RAW.slice(1);
  const usage = `${RUN} engine                         this engine, the project's pin, the engines its last renders were drawn by
${RUN} engine pin <commit|current>    render and look use that engine for this project; ${RUN} engine unpin
${RUN} engine compare <A> [B|current] [a-b] [--fps n]
                                   the project drawn by both engines (a film either already made is used), frame by frame:
                                   where they differ, and the shots there`;
  let root;
  try { root = locate('.').root; } catch { console.log(`${RUN} engine: run it in a project`); process.exit(2); }
  const short = (/** @type {string | null | undefined} */ c) => (c ? c.slice(0, 9) : 'installed');
  let code = 0;
  if (!rest.length) {
    const now = e.engineNow(), pin = e.readPin(root);
    console.log(`engine   ${short(now.commit)}${now.subject ? ` ${now.subject.slice(0, 70)}` : ''} · code ${now.digest}`);
    console.log(`pin      ${pin ? `${short(pin.commit)} (since ${pin.at}): render and look use it${pin.commit === now.commit ? ', this one' : ''}` : 'none: render and look use this engine'}`);
    const last = e.renders(root).slice(0, 5);
    if (last.length) { console.log('renders'); for (const r of last) console.log(`         ${r.at} · engine ${short(r.engine?.commit)} · ${r.range ? `${r.range[0]}–${r.range[1]} s` : 'whole film'} · ${r.seconds} s · ${r.out}`); }
  } else if (rest[0] === 'unpin') { e.writePin(root, null); console.log('pin removed: render and look use this engine'); }
  else if (rest[0] === 'pin' && rest[1]) {
    const commit = e.fullCommit(rest[1]);
    if (!commit) { console.log(`${RUN} engine pin: no commit ${rest[1]} here`); process.exit(2); }
    e.writePin(root, commit); console.log(`pinned to ${short(commit)}: render and look use it for this project`);
  } else if (rest[0] === 'compare' && rest[1]) {
    const names = rest.slice(1).filter((a) => !a.startsWith('-') && !/^\d+(\.\d+)?-\d+(\.\d+)?$/.test(a));
    const range = rest.find((a) => /^\d+(\.\d+)?-\d+(\.\d+)?$/.test(a)) ?? null;
    const fpsAt = rest.indexOf('--fps');
    const { defaultFps } = await import('../src/adudir-film-fps.mjs');
    const fps = fpsAt >= 0 ? Number(rest[fpsAt + 1]) : frameRate(await defaultFps(root)).fps;
    const commits = [names[0], names[1] ?? 'current'].map((n) => e.fullCommit(n));
    if (commits.some((c) => !c)) { console.log(`${RUN} engine compare: no such commit (${names.join(', ')})`); process.exit(2); }
    const { existsSync, rmSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { spawnSync } = await import('node:child_process');
    const span = range ? range.split('-').map(Number) : null;
    const films = [];
    for (const commit of commits) films.push(await (async () => {
      const made = e.renders(root).find((r) => r.engine?.commit === commit && JSON.stringify(r.range ?? null) === JSON.stringify(span) && Math.abs(Number(String(r.fps).split('/')[0]) / Number(String(r.fps).split('/')[1] ?? 1) - fps) < 1e-6 && existsSync(r.out));
      if (made) { console.error(`  ${short(commit)}: its film of ${range ?? 'the whole film'} is there (${made.out})`); return made.out; }
      const out = join(outDir(root, 'render'), `engine-${short(commit)}-${range ?? 'film'}-${fps}.mp4`);
      if (existsSync(out)) return out;
      console.error(`  ${short(commit)}: drawing ${range ?? 'the whole film'} with it…`);
      const bin = /** @type {string} */ (e.engineBin(/** @type {string} */ (commit)));
      /* only what every engine knows: a range, the rate, where to */
      /* frames as every engine drew them before 90 was the default (one that does not take --frame-quality: left out) */
      const status = await e.runEngine(bin, ['render', ...(range ? [range] : []), '--fps', String(fps), '--frame-quality', '95', '--out', out], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ADUDIR_ENGINE_PINNED: String(commit) } });
      if (status !== 0) { rmSync(out, { force: true }); console.log(`${RUN} engine compare: ${short(commit)} could not draw it (exit ${status})`); process.exit(1); }
      return out;
    })());
    const result = e.compareFilms(films[0], films[1], { fps, from: span?.[0] ?? 0, shots: e.shotsOf(root) });
    console.log(`${short(commits[0])} and ${short(commits[1])}: ${result.frames} frames, ${result.differing ? `${result.differing} differ (under 40 dB)` : 'the same (every frame 40 dB or closer)'}`);
    for (const s of result.stretches) console.log(`  ${s.from.toFixed(2)}–${s.to.toFixed(2)} s · ${s.frames} frames · worst ${s.worst.toFixed(1)} dB · shots ${s.shots.join(', ') || '?'}`);
    code = result.differing ? 1 : 0;
  } else { console.log(usage); code = rest.some((a) => a === '--help' || a === '-h') ? 0 : 2; }
  process.exit(code);
}
/* EP41 (c5): the machine's one render queue (adudir-machine-queue.mjs) */
if (RAW[0] === 'queue') {
  const q = await import('../src/adudir-machine-queue.mjs');
  const rest = RAW.slice(1);
  const usage = `${RUN} queue                          the machine's browsers: who holds them, what is free (every render, export,
                                   test instance and evaluation takes them from here, and waits while none are)
${RUN} queue limit <n> [--for 90m|2h] [--reason …]   at most n browsers on the machine for a while; ${RUN} queue limit off
${RUN} queue run --browsers <n> [--memory <GB>] [--label …] -- <command…>
                                   a command that runs browsers of its own (an evaluation) holds n while it runs; the renders
                                   it starts take theirs from what it holds
                                   --browsers 0 --memory <GB>: heavy work with no browser (tsc, a whole test suite, a build)
                                   holds that much memory while it runs (4 GB if not said), so renders meanwhile take fewer
                                   --priority test|assistant|user (test): what the person starts in the desktop app (preview,
                                   export, preparing a project) never waits for a test, and pauses it while it runs
${RUN} queue hold --pid <pid> --memory <GB> [--label …]
                                   memory a long-lived process holds (the deep-production agent's serve), in its name, at
                                   once, until it ends
${RUN} queue history [n]               the last n leases (50): who held the machine, how many browsers, from when to when`;
  const flag = (/** @type {string} */ name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  const span = (/** @type {string | undefined} */ v) => { const m = /^(\d+(?:\.\d+)?)(m|h)$/.exec(v ?? ''); return m ? Number(m[1]) * (m[2] === 'h' ? 3600e3 : 60e3) : undefined; };
  let code = 0;
  if (!rest.length) for (const line of q.queueLines()) console.log(line);
  else if (rest[0] === 'hold') {
    /* ADuDir (C16 AD-17): a long-lived process's memory (the agent's serve), held in its name while it runs */
    const pid = Number(flag('--pid')), memory = Number(flag('--memory'));
    try { q.hold({ pid, bytes: memory * 2 ** 30, label: flag('--label') ?? `process ${pid}` }); console.log(`held ${memory} GB for pid ${pid} while it runs`); }
    catch (e) { console.error(e.message); code = 2; }
  }
  else if (rest[0] === 'history') {
    const t = (/** @type {number} */ ms) => new Date(ms).toLocaleString('sv').slice(5, 19);
    const list = q.history(undefined, Number(rest[1]) > 0 ? Number(rest[1]) : 50);
    if (!list.length) console.log('no leases kept yet');
    for (const l of list) console.log(`${t(l.started)} → ${t(l.ended).slice(6)}  ${String(Math.round((l.ended - l.started) / 1000)).padStart(5)} s  ${l.browsers} browser${l.browsers === 1 ? ' ' : 's'}  ${l.label} · pid ${l.pid}${l.how === 'gone' ? ' · ended without letting go' : ''} · ${l.cwd}`);
  }
  else if (rest[0] === 'limit' && rest[1] === 'off') { q.setLimit(null); console.log('the machine has no limit now'); }
  else if (rest[0] === 'limit' && /^\d+$/.test(rest[1] ?? '')) {
    const l = q.setLimit(Number(rest[1]), { forMs: span(flag('--for')), reason: flag('--reason') });
    console.log(`at most ${l?.browsers} browsers on the machine${l?.until ? ` until ${new Date(l.until).toLocaleTimeString()}` : ''}${l?.reason ? ` (${l.reason})` : ''}`);
  } else if (rest[0] === 'run' && rest.includes('--')) {
    const cmd = rest.slice(rest.indexOf('--') + 1);
    const browsers = Number(flag('--browsers') ?? 1), memory = Number(flag('--memory') ?? (browsers === 0 ? 4 : 3 * browsers));
    if (!cmd.length || !(Number.isInteger(browsers) && browsers >= 0) || !(memory > 0)) { console.log(usage); process.exit(2); }
    /* 总负责 11-14: a command run in the queue is a window's or a test's (test, unless --priority says): the person's work
       in the desktop app never waits for it, and pauses it while it runs; what it starts is of the same priority */
    const priority = /** @type {any} */ (['user', 'assistant', 'test'].includes(flag('--priority') ?? '') ? flag('--priority') : 'test');
    process.env.ADUDIR_QUEUE_PRIORITY = priority;
    /* ADuDir (c5 11-09): --browsers 0: memory only (tsc, a test suite, a build), so renders take fewer browsers meanwhile */
    const lease = browsers === 0
      ? await q.acquire({ label: flag('--label') ?? cmd.join(' ').slice(0, 60), browsers: 0, bytes: memory * 2 ** 30, kind: 'heavy', priority, say: (line) => console.error(line) })
      : await q.acquire({ label: flag('--label') ?? cmd.join(' ').slice(0, 60), browsers, least: browsers, perBrowser: (memory / browsers) * 2 ** 30, kind: 'other', priority, say: (line) => console.error(line) });
    const { spawnSync } = await import('node:child_process');
    /* memory only: renders it starts (a test suite's) take browsers from the queue as their own, counted as any */
    const r = spawnSync(cmd[0], cmd.slice(1), { stdio: 'inherit', env: browsers === 0 ? process.env : { ...process.env, ADUDIR_MACHINE_LEASE: '1', ADUDIR_MACHINE_BROWSERS: String(lease.browsers) } });
    lease.release();
    code = r.status ?? 1;
  } else { console.log(usage); code = rest.some((a) => a === '--help' || a === '-h') ? 0 : 2; }
  process.exit(code);
}
/* EP41: the Studios commands started (each stops after 10 unused minutes): this home's, or every one on the machine */
if (RAW[0] === 'studio') {
  const rest = RAW.slice(1);
  const usage = `${RUN} studio stop [--all]   stop the background engine a command started for this home (--all: every one on this machine;
                                   the desktop app's engine is never stopped); one exporting or making media is kept`;
  let result;
  if (rest[0] === 'stop' && rest.slice(1).every((a) => a === '--all')) {
    const { studioStopCommand } = await import('../studio/adudir-studios.mjs');
    result = await studioStopCommand({ all: rest.includes('--all'), run: RUN });
  } else result = { code: rest.some((a) => a === '--help' || a === '-h') ? 0 : 2, lines: [usage] };
  for (const line of result.lines) console.log(line);
  process.exit(result.code);
}
if (RAW[0] === 'status' || RAW[0] === 'app') {
  const { statusCommand, restartCommand, shotCommand } = await import('../studio/adudir-app-status.mjs');
  const rest = RAW.slice(1);
  const usage = `${RUN} status                       the engine and app: their code (behind the files?), unsaved projects, recovery copies,
                                   and every background engine a command started on this machine (\`${RUN} studio stop [--all]\`)
${RUN} app restart [--save-all | --snapshot] [--no-wait]
                                   restart the ADu Director app without asking anyone: every unsaved project is saved
                                   first (--save-all; one never saved gets a recovery copy) or kept as a recovery copy
                                   (--snapshot), opened again once the app is back. Without either, it restarts only
                                   when nothing is unsaved. A protected template's unsaved edits stop it.
${RUN} app shot [<project>] [--at <s>] [--clip <id>] [--preview] [--out <file.png>]
                                   a clean picture of the ADu Director window (not the menu bar, the Dock or other
                                   apps): a project opened at a moment (--at seconds of the film, or of --clip), its
                                   program picture alone (--preview); saved in <project>/shots/ and checked for other
                                   companies' tools, addresses and faces (the rules, as audit reads them)
                                   --inspect <clip>: that clip selected, the side panel on 属性 showing it (its page's
                                   parameters drawn), in the project open now unless <project> is named; --panel 属性 | 阿杜
                                   (properties | assistant): the side panel's page. Put back as it was after the picture
${RUN} app shot [<project>] [--at <s>] [--preview] --record <s> [--fps <n>] [--out <file.mp4>]
                                   the same window recorded for <s> seconds (1–300, --fps 5–60, 30): what is done in it
                                   meanwhile is seen (the stage's selection and guides stay, the pointer is drawn);
                                   an mp4 in <project>/shots/, checked a frame a second as a picture is
                                   --scrub <a-b>: the playhead goes from a to b s evenly over the recording, the picture
                                   following (head to tail of the timeline: --scrub 0-166 --record 6); --play: the film
                                   plays from --at. The playhead is put back after
                                   --no-captions: the preview drawn without its subtitles (a picture or recording that has
                                   its own, or zooms out from full screen); the project's subtitle style is not changed`;
  let result;
  if (RAW[0] === 'status' && rest.every((a) => a === '--help' || a === '-h') && rest.length) result = { code: 0, lines: [usage] };
  else if (RAW[0] === 'status' && !rest.length) result = await statusCommand(RUN);
  else if (RAW[0] === 'app' && rest[0] === 'status' && rest.length === 1) result = await statusCommand(RUN);
  else if (RAW[0] === 'app' && rest[0] === 'restart' && rest.slice(1).every((a) => ['--save-all', '--snapshot', '--no-wait'].includes(a))
    && !(rest.includes('--save-all') && rest.includes('--snapshot'))) {
    result = await restartCommand({ mode: rest.includes('--save-all') ? 'save-all' : rest.includes('--snapshot') ? 'snapshot' : null,
      wait: !rest.includes('--no-wait'), say: (line) => console.error(line), run: RUN });
  } else if (RAW[0] === 'app' && rest[0] === 'shot') {
    const { resolve: abs } = await import('node:path');
    const flags = { at: undefined, clip: undefined, out: undefined, inspect: undefined, panel: undefined, record: undefined, fps: undefined, scrub: undefined, play: false, captions: true, preview: false, project: null, bad: null };
    for (let i = 1; i < rest.length; i++) {
      const a = rest[i];
      if (a === '--preview') flags.preview = true;
      else if (a === '--play') flags.play = true;
      else if (a === '--no-captions') flags.captions = false;
      else if (a === '--scrub') { const v = rest[++i]; const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(v ?? ''); if (!m || Number(m[1]) === Number(m[2])) flags.bad = '--scrub is a range of seconds, a-b (0-166)'; else flags.scrub = [Number(m[1]), Number(m[2])]; }
      else if (['--at', '--clip', '--out', '--inspect', '--panel', '--record', '--fps'].includes(a)) { const v = rest[++i]; if (v === undefined) flags.bad = `${a} needs a value`; else flags[a.slice(2)] = ['--at', '--record', '--fps'].includes(a) ? Number(v) : v; }
      else if (!a.startsWith('--') && !flags.project) flags.project = abs(a);
      else flags.bad = `unexpected ${a}`;
    }
    if (flags.at !== undefined && !(Number.isFinite(flags.at) && flags.at >= 0)) flags.bad = '--at is seconds (0 or more)';
    if (flags.panel !== undefined) flags.panel = { 属性: 'properties', properties: 'properties', 阿杜: 'assistant', assistant: 'assistant' }[flags.panel] ?? (flags.bad = '--panel is 属性 (properties) or 阿杜 (assistant)', undefined);
    if (flags.inspect && flags.panel === 'assistant') flags.bad = '--inspect shows the clip on 属性: not with --panel 阿杜';
    if (flags.record !== undefined && !(Number.isFinite(flags.record) && flags.record >= 1 && flags.record <= 300)) flags.bad = '--record is seconds (1–300)';
    if (flags.fps !== undefined && !(Number.isInteger(flags.fps) && flags.fps >= 5 && flags.fps <= 60)) flags.bad = '--fps is a whole number, 5–60';
    if (flags.fps !== undefined && flags.record === undefined) flags.bad = '--fps is for --record';
    if ((flags.scrub || flags.play) && flags.record === undefined) flags.bad = '--scrub and --play are for --record';
    if (flags.scrub && flags.play) flags.bad = '--scrub or --play, not both';
    if (flags.scrub && flags.at !== undefined) flags.bad = '--scrub starts at its own first second: not with --at';
    result = flags.bad ? { code: 2, lines: [`${RUN} app shot: ${flags.bad}`, '', usage] }
      : await shotCommand({ project: flags.project, at: flags.at, clip: flags.clip, preview: flags.preview, inspect: flags.inspect, panel: flags.panel, out: flags.out, record: flags.record, fps: flags.fps, scrub: flags.scrub, play: flags.play, captions: flags.captions, run: RUN });
} else result = { code: rest.some((a) => a === '--help' || a === '-h') ? 0 : 2, lines: [usage] };
  for (const line of result.lines) console.log(line);
  process.exit(result.code);
}
/* ADuDir C17 §5: the project's own template (template/): check, pack, publish to MotionGit with the linked account */
if (RAW[0] === 'template') {
  const { templateCommand } = await import('../src/adudir-template-cli.mjs');
  const result = await templateCommand(RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
if (RAW[0] === 'board') {
  const { boardCommand } = await import('../src/adudir-board.mjs');
  const result = await boardCommand(RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
/* 总指挥 11-16 (「最新的工程为什么在阿杜导演的列表没有显示」): a project this command made or wrote goes into the desktop
   app's project list (the person's own profile only: src/adudir-desktop-recent.mjs). Reads (--log, --dry-run, help) and
   anything not a project put nothing there. */
async function registerWritten(/** @type {string} */ tool, /** @type {string[]} */ argv, target = '.') {
  if (argv.some((a) => ['--help', '-h', '--log', '--dry-run', '--status'].includes(a))) return;
  try {
    const { locate } = await import('../src/shared.mjs');
    const { registerDesktopRecent } = await import('../src/adudir-desktop-recent.mjs');
    const found = locate(target);
    if (found.isFilm) registerDesktopRecent(found.root);
  } catch { /* not a project: nothing to list (${tool}) */ }
}
if (RAW[0] === 'edit') {
  const { editCommand } = await import('../src/adudir-edit.mjs');
  const result = await editCommand(RAW.slice(1));
  if (result.code === 0) await registerWritten('edit', RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
if (RAW[0] === 'cues') {
  const { cuesCommand } = await import('../src/adudir-cues-cli.mjs');
  const result = await cuesCommand(RAW.slice(1));
  if (result.code === 0) await registerWritten('cues', RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
if (RAW[0] === 'duck') {
  const { duckCommand } = await import('../src/adudir-duck-cli.mjs');
  const result = await duckCommand(RAW.slice(1));
  if (result.code === 0) await registerWritten('duck', RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
if (RAW[0] === 'captions') {
  const { captionsCommand } = await import('../src/adudir-captions-cli.mjs');
  const result = await captionsCommand(RAW.slice(1));
  if (result.code === 0) await registerWritten('captions', RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
/* ADuDir (adudir-83): video → template: a reference film measured into a blueprint, built with the person's own footage
   (backend/video_reverse through the app's Python; src/adudir-reverse.mjs) */
if (RAW[0] === 'reverse') {
  const { reverseCommand } = await import('../src/adudir-reverse.mjs');
  /* c5 11-12: an analysis peaks near 3.2 GB (its worker processes, 52 s portrait): it takes 4 GB of the machine's queue
     while it runs (no browser), so renders and builds wait for room instead of running the machine out of memory */
  const lease = RAW[1] === 'analyze' && !process.env.ADUDIR_MACHINE_LEASE
    ? await (await import('../src/adudir-machine-queue.mjs')).acquire({ label: 'reverse analyze', browsers: 0, bytes: 4 * 2 ** 30, kind: 'heavy', say: (line) => console.error(line) })
    : null;
  const result = await reverseCommand(RAW.slice(1)).finally(() => lease?.release());
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
if (RAW[0] === 'beats') {
  const { beatsCommand } = await import('../src/adudir-beats.mjs');
  const result = await beatsCommand(RAW.slice(1));
  await new Promise((resolve, reject) => process.stdout.write(result.lines.join('\n') + '\n', error => error ? reject(error) : resolve()));
  process.exit(result.code);
}
/* ADuDir: the project's own settings (its frame rate), read and set in its composition.html */
if (RAW[0] === 'project') {
  const result = await (await import('../src/adudir-project-cli.mjs')).projectCommand(RAW.slice(1));
  for (const line of result.lines) console.log(line);
  process.exit(result.code);
}
if (RAW[0] === 'get') {
  /* EP41: an engine running older code makes media the old way (R1's first test): said before anything is asked of it */
  const stale = await (await import('../studio/adudir-app-status.mjs')).staleNotice(RUN).catch(() => null);
  if (stale) console.error(stale);
  let result;
  try { result = await (await import('../studio/client.mjs')).getMedia(RAW.slice(1), (line) => console.error(line)); }
  catch (e) { result = { code: 1, lines: [`adu-motion get: ${e.message}`] }; }
  for (const line of result.lines) console.log(line);
  process.exit(result.code);
}

/* ADuDir (track B, 11-12): how the preview plays the film, measured (src/adudir-preview-check.mjs) */
if (RAW[0] === 'preview-check') {
  const m = await import('../src/adudir-preview-check.mjs');
  const rest = RAW.slice(1);
  if (rest.includes('--help') || rest.includes('-h')) { console.log(m.PREVIEW_CHECK_HELP); process.exit(0); }
  try {
    const result = await m.previewCheck(rest);
    for (const line of result.lines) console.log(line);
    process.exit(result.ok ? 0 : result.usage ? 2 : 1);
  } catch (e) {
    const usage = e instanceof (await import('../src/shared.mjs')).UsageError;
    console.error(`${RUN} preview-check: ${e.message}${usage ? `\n\n${m.PREVIEW_CHECK_HELP}` : ''}`);
    process.exit(usage ? 2 : 1);
  }
}

/* ADuDir AD-19 (C16 deep production): the film now against the film as it was marked (src/adudir-compare.mjs) */
if (RAW[0] === 'compare') {
  const m = await import('../src/adudir-compare.mjs');
  const rest = RAW.slice(1);
  if (rest.includes('--help') || rest.includes('-h')) { console.log(m.COMPARE_HELP); process.exit(0); }
  const at = rest.indexOf('--name'), name = at >= 0 ? rest[at + 1] : undefined;
  const unknown = rest.find((a, i) => a.startsWith('-') && !['--mark', '--name'].includes(a) && !(i === at + 1 && at >= 0));
  if (unknown || (at >= 0 && !name)) { console.error(`${RUN} compare: ${unknown ? `no option ${unknown}` : '--name wants a name'}\n\n${m.COMPARE_HELP}`); process.exit(2); }
  const args = rest.filter((a, i) => !a.startsWith('--') && !(at >= 0 && i === at + 1));
  try {
    const result = await m.compare(args, { mark: rest.includes('--mark'), name });
    for (const line of result.lines) console.log(line);
    process.exit(result.ok ? 0 : result.usage ? 2 : 1);
  } catch (e) {
    console.error(`${RUN} compare: ${e.message}`);
    process.exit(e instanceof (await import('../src/shared.mjs')).UsageError ? 2 : 1);
  }
}

/* the help speaks the name this was run as */
const named = (text) => text.replace(/^( {2})?adu-motion(?= )/gm, `$1${RUN}`).replace('`adu-motion <command>', `\`${RUN} <command>`);
let parsed;
try {
  parsed = parseArgs({
    allowPositionals: true,
    options: {
      count: { type: 'string' }, out: { type: 'string', short: 'o' }, '4k': { type: 'boolean' }, scale: { type: 'string' },
      blur: { type: 'boolean' }, verify: { type: 'boolean' }, 'frame-quality': { type: 'string' }, 'wait-for-workers': { type: 'string' }, events: { type: 'string' }, job: { type: 'string' }, 'any-engine': { type: 'boolean' }, 'verify-full': { type: 'boolean' }, report: { type: 'boolean' }, 'no-report': { type: 'boolean' }, check: { type: 'string' }, overwrite: { type: 'boolean' }, samples: { type: 'string' }, stack: { type: 'string' }, shutter: { type: 'string' }, alpha: { type: 'boolean' },
      fps: { type: 'string' }, workers: { type: 'string' }, help: { type: 'boolean', short: 'h' },
      layered: { type: 'boolean' }, hdr: { type: 'boolean' }, software: { type: 'boolean' }, keep: { type: 'boolean' }, subtitles: { type: 'boolean' }, 'subtitle-overlap': { type: 'boolean' }, paths: { type: 'boolean' }, libs: { type: 'boolean' }, 'subtitle-fragments': { type: 'boolean' }, 'subtitle-cuts': { type: 'boolean' },
      loudness: { type: 'string' }, status: { type: 'boolean' }, eval: { type: 'string' }, json: { type: 'boolean' }, frames: { type: 'boolean' },
      rules: { type: 'boolean' }, video: { type: 'string' }, 'no-pictures': { type: 'boolean' }, 'whole-files': { type: 'boolean' }, step: { type: 'string' }, mosaic: { type: 'string' }, look: { type: 'boolean' },
      checks: { type: 'boolean' }, seams: { type: 'boolean' }, film: { type: 'string' },
      'no-space-check': { type: 'boolean' }, clean: { type: 'string' },
    },
  });
} catch (e) {
  /* an option no command has: say which, and what there is, rather than Node's stack */
  console.error(`${RUN}: ${e.message.replace(/\. To specify a positional argument.*$/s, '')}\n\n${named(USAGE)}`);
  process.exit(2);
}
const { values: o, positionals } = parsed;
const [cmd, ...args] = positionals;
/* 总负责 11-14 (第三方助手): who runs this command — an outside assistant's terminal (Claude Code, Codex …) — named for the
   steps it writes into the project's activity (剪辑动态), and for the app's status line while it renders or looks */
if (cmd !== 'mcp' && !process.env.ADUDIR_ASSISTANT_NAME) {
  const who = (await import('../src/adudir-assistant-name.mjs')).outsideAssistant();
  if (who) process.env.ADUDIR_ASSISTANT_NAME = who;
}
const HELP = named(USAGE);
if (o.help && cmd === 'lib') { console.log(named((await import('../src/adudir-libs.mjs')).LIB_HELP)); process.exit(0); }
if (o.help && cmd === 'audit') { console.log(named((await import('../src/adudir-audit.mjs')).AUDIT_HELP)); process.exit(0); }
if (o.help && COMMAND_HELP[cmd]) { console.log(named(COMMAND_HELP[cmd])); process.exit(0); }
if (o.help || !cmd) { console.log(HELP); process.exit(0); }
const num = (v) => (v == null ? undefined : Number(v));
const opts = { ...o, frameQuality: num(o['frame-quality']), waitForWorkers: num(o['wait-for-workers']), loudness: num(o.loudness), count: num(o.count), scale: num(o.scale), samples: num(o.samples), stack: num(o.stack), shutter: num(o.shutter), fps: o.fps, workers: num(o.workers),
  ...(o.software ? { hardware: false } : {}) };
if (opts.fps !== undefined) {
  try { opts.fps = frameRate(opts.fps).ffmpeg; }
  catch (error) { console.error(`${RUN}: --${error.message}`); process.exit(2); }
}
/* a number option out of its range is a wrong command (2), said before anything starts */
const RANGES = { frameQuality: [50, 100, true], count: [1, 200, true], scale: [0.1, 8, false], samples: [1, 64, true], stack: [1, 8, true], shutter: [0, 1, false], workers: [1, 64, true], loudness: [-70, -5, false] };
for (const [name, [lo, hi, whole]] of Object.entries(RANGES)) {
  const v = opts[name];
  if (v === undefined || (Number.isFinite(v) && v >= lo && v <= hi && (!whole || Number.isInteger(v)))) continue;
  console.error(`${RUN} ${cmd ?? ''}: --${name} is ${whole ? 'a whole number' : 'a number'} from ${lo} to ${hi}, not ${o[name]}`.replace(' :', ':'));
  process.exit(2);
}
/** a render stopped by Ctrl-C or TERM: exits 130 or 143, as a shell expects */
let interrupted = null;
const commands = {
  open: async () => {
    /* 总负责 11-13: an evaluation instance (a development build, ADUDIR_PURPOSE=eval) opens a saved .motion as a person's
       double-click would; the app refuses it anywhere else (the person chooses every .motion opened) */
    if (o.eval !== undefined) {
      const { openMotionForEval } = await import('../studio/client.mjs');
      const { resolve } = await import('node:path');
      try { const r = await openMotionForEval(resolve(o.eval)); return { ok: true, lines: [`asked     ${r.file}`, '          the app opens it as a person opening the file would; adu-motion status shows it once open'] }; }
      catch (e) { return { ok: false, lines: [`${RUN} open --eval: ${/** @type {Error} */ (e).message}`] }; }
    }
    const result = await open(args[0] ?? null, { keep: o.keep !== undefined && o.keep !== false });
    /* EP41: the engine it reached runs older code than the files: said, with how to run the new */
    const stale = result.ok ? await (await import('../studio/adudir-app-status.mjs')).staleNotice(RUN).catch(() => null) : null;
    if (stale) result.lines.push(stale);
    return result;
  },
  look: () => import('../src/look.mjs').then((m) => m.look(args, opts)),
  /* 总负责 11-14 (对比窗口 #36): the project's cache part by part, and the parts the engine makes again cleaned */
  cache: async () => {
    const { locate } = await import('../src/shared.mjs');
    const { cacheParts, cacheUsers, cleanCache, gb } = await import('../src/adudir-disk-space.mjs');
    let root;
    try { root = locate(args[0] ?? '.').dir; } catch (e) { return { ok: false, lines: [`${RUN} cache: ${/** @type {Error} */ (e).message}`] }; }
    if (o.clean !== undefined) {
      try {
        /* 23 11-14: not while a render, an export or the desktop's preview reads it */
        const { realpathSync } = await import('node:fs');
        const real = (/** @type {string} */ p) => { try { return realpathSync.native(p); } catch { return p; } };
        const open = (await (await import('../studio/adudir-app-status.mjs')).appOpenFolders()).some((f) => real(f) === real(root))
          ? ['阿杜导演正开着这个工程（预览和导出会读这些缓存）'] : [];
        const freed = cleanCache(root, String(o.clean).split(',').map((x) => x.trim()).filter(Boolean), { users: cacheUsers(root, { open }) });
        const total = freed.reduce((n, x) => n + x.bytes, 0);
        return { ok: true, lines: [...freed.map((x) => `cleaned  ${x.name.padEnd(10)} ${gb(x.bytes)}`), `freed    ${gb(total)}（用到时会重新生成）`] };
      } catch (e) { return { ok: false, lines: [`${RUN} cache: ${/** @type {Error} */ (e).message}`] }; }
    }
    const parts = cacheParts(root);
    if (!parts.length) return { ok: true, lines: ['这个工程还没有缓存'] };
    const again = parts.filter((p) => p.again).reduce((n, p) => n + p.bytes, 0), total = parts.reduce((n, p) => n + p.bytes, 0);
    return { ok: true, lines: [
      ...parts.map((p) => `${p.name.padEnd(11)} ${gb(p.bytes).padStart(7)}  ${p.again ? '可清' : '保留'}  ${p.what}`),
      `total       ${gb(total).padStart(7)}  其中能重新生成的 ${gb(again)}：${RUN} cache --clean ${parts.filter((p) => p.again && p.bytes > 0).map((p) => p.name).join(',') || 'all'}`,
    ] };
  },
  /* F11 (阿杜-模板制作 11-13): a page's declared parameters as the properties panel reads them (the page opened headless) */
  params: async () => {
    const { locate } = await import('../src/shared.mjs');
    const { livePageParams } = await import('../src/adudir-page-params.mjs');
    const { describeParams } = await import('../src/film-params.mjs');
    const page = args[0];
    if (!page) return { ok: false, usage: true, lines: [`${RUN} params <page.html>: the page's declared parameters (window.film.params), read off it as the properties panel reads them`] };
    let root;
    try { root = locate('.').dir; } catch (e) { return { ok: false, lines: [`${RUN} params: ${/** @type {Error} */ (e).message}`] }; }
    const decl = await livePageParams(root, page.replace(/^\.\//, ''));
    if (o.json) { process.stdout.write(JSON.stringify(decl)); return { ok: true, lines: [] }; }
    return { ok: true, lines: decl.params.length ? describeParams(decl.params, []).map((p) => `${p.name}  ${p.type}  ${p.label}  default ${JSON.stringify(p.default)}`).concat(decl.problems.map((x) => `⚠ ${x}`))
      : [`${page} declares no parameters (window.film.params)`, ...decl.problems.map((x) => `⚠ ${x}`)] };
  },
  /* ADuDir EP41 O1: the whole film's subtitle lines checked for words in the picture running into them */
  lint: async () => {
    if (opts.rules && !opts['subtitle-overlap']) return import('../src/adudir-audit.mjs').then((m) => m.audit(args, { ...opts, rules: false }));
    /* ADuDir (对比窗口 #5): subtitles a cut left as scraps — shorter than a second or two characters — that could not be
       joined to a neighbour (another recording, a gap, too long together); the film's subtitles as shown */
    /* 总负责 11-13 (对比窗口 #17): a page naming a file whose name has a space, #, % or ?, not encoded */
    if (opts.paths) {
      const { existsSync } = await import('node:fs');
      const { dirname, join, resolve } = await import('node:path');
      let root = null;
      for (let up = resolve('.'); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) { root = up; break; }
      if (!root) return { ok: false, usage: true, lines: [`${RUN} lint --paths: run it inside a project`] };
      const { awkwardPaths, awkwardPathLines } = await import('../src/adudir-lint-paths.mjs');
      const found = awkwardPaths(root);
      return { ok: true, lines: awkwardPathLines(found) };
    }
    /* 总负责 11-13 (对比窗口 #27): a built-in library (three.js) taken from a CDN or a copy of the project's own */
    if (opts.libs) {
      const { existsSync } = await import('node:fs');
      const { dirname, join, resolve } = await import('node:path');
      let root = null;
      for (let up = resolve('.'); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) { root = up; break; }
      if (!root) return { ok: false, usage: true, lines: [`${RUN} lint --libs: run it inside a project`] };
      const { libsElsewhere, libsElsewhereLines } = await import('../src/adudir-lint-libs.mjs');
      return { ok: true, lines: libsElsewhereLines(libsElsewhere(root)) };
    }
    if (opts['subtitle-fragments']) {
      const { existsSync } = await import('node:fs');
      const { dirname, join, resolve } = await import('node:path');
      let root = null;
      for (let up = resolve('.'); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) { root = up; break; }
      if (!root) return { ok: false, usage: true, lines: [`${RUN} lint --subtitle-fragments: run it inside a project`] };
      const { filmCaptions, subtitleScrap } = await import('../studio/server/captions.mjs');
      const cues = (await filmCaptions(root)).cues;
      // 和显示时拼碎片用同一个判断：按句切过、整句播出的短字幕是有意分的，不报成碎片
      const scraps = cues.filter(subtitleScrap);
      const at = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(2)}s`;
      return { ok: true, lines: scraps.length
        ? [`${scraps.length} subtitle scraps (under 1 s or 2 characters) left on the film:`, ...scraps.map((c) => `  ${at(c.startMs)} (${at(c.durMs)}) 「${c.text}」 ${c.clip ?? ''}`), `join them in the subtitles (the source lines), or change the cut`]
        : [`no subtitle scraps: ${cues.length} subtitles, each a second or longer and more than two characters (or joined to a neighbour)`] };
    }
    /* 总负责 11-14 (#40): subtitle lines a cut runs through, one source line shown by two clips */
    if (opts['subtitle-cuts']) {
      const { existsSync } = await import('node:fs');
      const { dirname, join, resolve } = await import('node:path');
      let root = null;
      for (let up = resolve('.'); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) { root = up; break; }
      if (!root) return { ok: false, usage: true, lines: [`${RUN} lint --subtitle-cuts: run it inside a project`] };
      const { filmCaptions, cutCrossings } = await import('../studio/server/captions.mjs');
      const cues = (await filmCaptions(root)).cues, found = cutCrossings(cues);
      const at = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(2)}s`;
      return { ok: true, lines: found.length
        ? [`${found.length} subtitle line${found.length === 1 ? '' : 's'} a cut runs through (one source line shown by two clips; each word shown once, on the side that plays most of it):`,
          ...found.map((x) => `  ${at(x.atMs)} 「${x.text}」 ${x.clips.join(' → ')} (${x.src} ${x.cueId})`),
          `if what the cut took away was said in that line, end it at the cut: ${RUN} captions retime (or split it there)`]
        : [`no subtitle line runs through a cut: ${cues.length} subtitles`] };
    }
    if (!opts['subtitle-overlap']) return { ok: false, usage: true, lines: [`${RUN} lint: say what to check: --subtitle-overlap, --subtitle-fragments, --subtitle-cuts, --paths, --libs, or --rules (the same as audit)`] };
    return import('../src/look.mjs').then((m) => m.look(args, { ...opts, subtitles: true, overlapScan: true }));
  },
  /* ADuDir (11-08): shared libraries built in at fixed versions, the project's own copies */
  lib: async () => {
    const { existsSync } = await import('node:fs');
    const { dirname, join, resolve } = await import('node:path');
    let root = null;
    for (let up = resolve('.'); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) { root = up; break; }
    return (await import('../src/adudir-libs.mjs')).libCommand(args, root);
  },
  /* ADuDir EP41 (a4 report P0): the project against the rules of what may show in a film; `lint --rules` is the same */
  audit: () => import('../src/adudir-audit.mjs').then((m) => m.audit(args, opts)),
  render: async () => {
    /* ADuDir R8: --status looks at the chunks kept, and draws nothing */
    if (opts.status) return import('../src/adudir-render-status.mjs').then((m) => m.renderStatus(args, opts));
    /* EP41: a whole film is most likely a delivery: its report is made unless --no-report; a stretch (a try, a check) is
       quick, and has one only with --report */
    opts.report = opts['no-report'] ? false : opts.report ?? !args.some((a) => /^\d/.test(a));
    delete opts['no-report'];
    /* EP41 (c5): the film decoded whole at its end, as before, instead of each chunk once and the joins */
    if (opts['no-space-check']) opts.spaceCheck = false;
    delete opts['no-space-check'];
    if (opts['verify-full']) { opts.verify = true; opts.fullDecode = true; }
    delete opts['verify-full'];
    /* R8: Ctrl-C or a TERM (an agent's time limit, the shell closing) stops it as a cancel does: the browsers and
       encoders closed, the chunks drawn kept, and the line says how much is kept. A second one ends it at once */
    const stop = new AbortController();
    const onSignal = (/** @type {NodeJS.Signals} */ name) => {
      if (stop.signal.aborted) process.exit(name === 'SIGINT' ? 130 : 143);
      interrupted = name;
      stop.abort(new Error('cancelled'));
    };
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);
    /* --subtitles: the film's cues and the person's style, as an export's burnSubtitles takes them */
    if (opts.subtitles) {
      const { locate, outDir, parseTarget } = await import('../src/shared.mjs');
      const { subtitlesForExport } = await import('../studio/server/captions.mjs');
      const { root } = locate(args.find((a) => !/^\d/.test(a)) ?? '.');
      opts.subtitles = await subtitlesForExport(root);
      /* ADuDir (EP41 R5): the browser way too, not only --layered: the film inside the page an export burns subtitles
         with, drawn by the editor's own subtitle function (exports.mjs burnedForRender), named as the film itself */
      if (!opts.layered) {
        const subtitles = opts.subtitles;
        delete opts.subtitles;
        const { burnedForRender } = await import('../studio/server/exports.mjs');
        const burn = await burnedForRender(root, subtitles);
        if (burn) {
          const { basename, join, resolve } = await import('node:path');
          const { range } = parseTarget(args);
          const name = basename(root);
          const out = resolve(opts.out ?? (range ? join(outDir(root, 'render'), `${name}-${range[0]}-${range[1]}.mp4`) : join(root, `${name}.mp4`)));
          const rest = args.filter((a) => /^\d/.test(a));
          /* ADuDir (EP41 F11): the burn page is made in a new folder each time and taken away after, so its chunks wait
             with the project's renders, named by the film it makes: a stopped render resumes, and `render --status`
             finds it. Ctrl-C/TERM stop it as a cancel, as any render */
          /* EP41 S1: the burn page has no rate of its own: the project's, unless --fps says one */
          const { defaultFps } = await import('../src/adudir-film-fps.mjs');
          const fps = opts.fps ?? frameRate(await defaultFps(root)).ffmpeg;
          try { return await import('../src/render.mjs').then((m) => m.render([burn.dir, ...rest], { ...opts, burned: true, burnSubtitles: subtitles, fps, fpsSaid: opts.fps != null ? 'as asked' : 'the project\'s', root, out, signal: stop.signal, resume: { dir: outDir(root, 'render'), key: out } })); }
          finally { await burn.remove(); }
        }
      }
    } else delete opts.subtitles;
    return import('../src/render.mjs').then((m) => m.render(args, { ...opts, signal: stop.signal }));
  },
};
/**
 * Show a project in Studio; `.adudir-motion/opened` marks a project Studio has shown. A folder named is made a project when it is
 * not one; with none, the project around the current folder, else the one opened last: the current folder (a code
 * repository, the home folder) is never made a project unasked.
 * @param {string | null} folder
 */
async function open(folder, { keep = false } = {}) {
  /* a film on GitHub: copied into the library first, then opened as any folder */
  if (folder != null && /^(https?:\/\/|(www\.)?(github|gitlab)\.com\/)/i.test(folder)) {
    const fetched = await fetchFilm(folder);
    if (!fetched.ok) return fetched;
    folder = fetched.path;
  }
  const { openInStudio } = await import('../studio/client.mjs');
  const { existsSync, mkdirSync, statSync, writeFileSync } = await import('node:fs');
  const { dirname, join, resolve } = await import('node:path');
  /** the project `from` is in (it, or a folder above it), if any */
  const around = (from) => { for (let up = from; up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) return up; return null; };
  let asked = folder == null ? around(process.cwd()) : resolve(folder);
  if (asked && existsSync(asked) && !statSync(asked).isDirectory()) return { ok: false, usage: true, lines: [`${RUN} open: ${asked} is a file; a project is a folder`] };
  /* a folder inside a project (scenes/, assets/) is the project around it, as look and render take it */
  if (asked && existsSync(asked) && !existsSync(join(asked, 'composition.html'))) asked = around(asked) ?? asked;
  /* a code project is not a film: the film gets a folder of its own (a folder of media kept in git is fine) */
  const MANIFESTS = ['package.json', 'Cargo.toml', 'go.mod', 'pyproject.toml', 'requirements.txt', 'Gemfile', 'pom.xml', 'build.gradle', 'composer.json', 'Package.swift'];
  const code = (dir) => MANIFESTS.some((name) => existsSync(join(dir, name)));
  if (asked && existsSync(asked) && !existsSync(join(asked, 'composition.html')) && code(asked)) {
    return { ok: false, usage: true, lines: [`${RUN} open: ${asked} is a code project, not a film; give the film a folder of its own: \`${RUN} open <name>\` makes <name>/ here`] };
  }
  try {
    const { project } = await openInStudio(asked, { say: (line) => console.error(line), keep });
    if (project) {
      mkdirSync(join(project.path, '.adudir-motion'), { recursive: true });
      writeFileSync(join(project.path, '.adudir-motion', 'opened'), '');
      // 总指挥 11-16: made or opened here, it is in the desktop app's project list too (the person's own profile only)
      (await import('../src/adudir-desktop-recent.mjs')).registerDesktopRecent(project.path);
    }
    /* ADuDir (EP41 R7; 11-09 用户：不用网页版): the desktop app shows it, as it is (a folder edited in place); no browser */
    return { ok: true, lines: [project ? `project  ${project.path}` : 'project  none yet', ...(project && keep ? ['kept     in 我的工程 (the home page\'s project list), by its own name'] : []),
      `app      阿杜导演桌面版${process.env.ADUDIR_APP_DATA_DIR ? `（配置 ${process.env.ADUDIR_APP_DATA_DIR}）` : ''}`,
      project ? '         opened in the app the person watches; it edits this folder in place and shows every change you write. Open no browser'
        : '         no project yet: the person opens or starts one in the app, or you name a folder: `' + RUN + ' open <folder>`. Open no browser'] };
  } catch (e) { return { ok: false, lines: [`${RUN} open: ${e.message}`] }; }
}
/**
 * `adu-motion open <url>`: the repository or folder fetched into the projects library (studio/server/fetch-repo.mjs),
 * its progress on stderr.
 * @param {string} url
 */
async function fetchFilm(url) {
  const { FetchError, fetchFilm: fetchInto, parseRepoUrl } = await import('../studio/server/fetch-repo.mjs');
  const { libraryRoot } = await import('../studio/server/projects.mjs');
  let source;
  try { source = parseRepoUrl(url); } catch (e) { return { ok: false, usage: true, lines: [`${RUN} open: ${e.message}`] }; }
  const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  let said = '';
  try {
    const path = await fetchInto(source, {
      library: libraryRoot(),
      onProgress: ({ phase, bytes }) => {
        const line = phase === 'lookup' ? `Looking up ${source.web}…` : phase === 'copy' ? `Fetched ${mb(bytes)}` : null;
        if (line && line !== said) console.error((said = line));
      },
    });
    return { ok: true, path };
  } catch (e) {
    return { ok: false, usage: e instanceof FetchError && ['url', 'host'].includes(e.code), lines: [`${RUN} open: ${e.message}`] };
  }
}
if (!commands[cmd]) { console.error(`${RUN}: no command ${cmd}\n\n${HELP}`); process.exit(2); }

if (cmd === 'look' || cmd === 'lint' || cmd === 'audit' || (cmd === 'render' && !opts.status)) {
  const { existsSync } = await import('node:fs');
  const { dirname, join, resolve } = await import('node:path');
  /* a project is made by \`open\`: look and render work in one (the one around here, or around what they look at) */
  const around = (from) => { for (let up = resolve(from); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, 'composition.html'))) return up; return null; };
  const target = args.find((a) => !/^\d+(\.\d+)?(-\d+(\.\d+)?)?$/.test(a));
  const project = around('.') ?? (target ? around(target) : null);
  if (!project) { console.error(`${RUN} ${cmd}: ${resolve('.')} is not in a project; \`${RUN} open <folder>\` makes one and shows it in the desktop app`); process.exit(2); }
  /* 用户反馈 B261121-44（996）: a 专业版 template's page asked for by its path is not on disk (it is opened inside the app
     only): said as what to do, never 「no such file or folder」 */
  if (target && !existsSync(resolve(target))) {
    const { sealedPagePath } = await import('../src/adudir-sealed.mjs');
    const page = sealedPagePath(project, resolve(target));
    // the route of whoever runs it (深度制作: its host in the environment), as the tool service picks it
    const { guidanceText, routeForServe } = await import('../src/guidance/route.mjs');
    if (page) { console.error(`${RUN} ${cmd}: ${guidanceText(routeForServe(process.env)).sealedPageUnseen(page)}`); process.exit(2); }
  }
  /* ADuDir: a library a page uses is in the project itself (vendor/), so the film renders anywhere, offline too */
  for (const line of (await import('../src/adudir-libs.mjs')).ensureVendored(project)) console.error(`${RUN} ${cmd}: ${line}`);
  const { running, studioIsPersonsDesktop, tellWorking } = await import('../studio/client.mjs');
  const desktop = studioIsPersonsDesktop(await running().catch(() => null));
  /* EP41 F19 (用户 11-08: 第三方助手开发时，那边的时间线也应该更新): in the desktop app the person watches the
     project an assistant works on: the app opens it when nothing is open there, else tells the person (F13: their own
     open work is never taken off the screen) */
  if (desktop) {
    const told = await tellWorking(project).catch((e) => { console.error(`${RUN} ${cmd}: could not tell the desktop app (${e.message})`); return null; });
    if (told?.project) console.error(`${RUN} ${cmd}: the desktop app shows this project when nothing else is open there; if the person has another one open, they are told you are working on it`);
  }
  /* 总指挥 11-15 (模板制作: a look on a project the app never showed started a whole isolated instance — vite, Electron,
     opencode — and left it running): look and render never start the app. With the desktop app open, it is told
     (above); without it, they work alone and say how the person can watch */
  if (!desktop && cmd !== 'lint' && cmd !== 'audit' && !existsSync(join(project, '.adudir-motion', 'opened'))) {
    console.error(`${RUN} ${cmd}: ADu Director is not showing this project; \`${RUN} open\` shows it there when the person wants to watch`);
  }
}

/** The first run on a machine has no browser yet: fetch Playwright's Chromium once, then run the command again. */
async function installChromium() {
  const { createRequire } = await import('node:module');
  const { spawnSync } = await import('node:child_process');
  const { dirname, join } = await import('node:path');
  const cli = join(dirname(createRequire(import.meta.url).resolve('playwright-core/package.json')), 'cli.js');
  console.error(`${RUN}: first run on this machine, downloading the browser films are drawn in (about 100 MB, once)`);
  const r = spawnSync(process.execPath, [cli, 'install', 'chromium-headless-shell'], { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
  if (r.status !== 0) throw new Error('could not download the browser; run `npx playwright-core install chromium-headless-shell` and try again');
}

const FFMPEG_HELP = 'macOS: brew install ffmpeg · Debian/Ubuntu: sudo apt install ffmpeg · Windows: winget install ffmpeg';
const noFfmpeg = async () => {
  const { spawnSync } = await import('node:child_process');
  return ['ffmpeg', 'ffprobe'].some((bin) => spawnSync(bin, ['-version'], { stdio: 'ignore', windowsHide: true }).error);
};
if ((cmd === 'look' || cmd === 'render' || cmd === 'lint') && await noFfmpeg()) {
  console.error(`${RUN} ${cmd}: needs ffmpeg and ffprobe on the PATH (${FFMPEG_HELP})`);
  process.exit(2);
}
if (cmd === 'open') {
  /* Studio draws pages' pictures in the headless browser: have it before Studio starts, not after its first try */
  const { launch } = await import('../src/host.mjs');
  try { await (await launch()).close(); }
  catch (e) { if (/Executable doesn't exist/.test(e.message)) await installChromium(); }
  if (await noFfmpeg()) console.error(`${RUN} ${cmd}: the engine needs ffmpeg for video pictures, sound waves and exports; install it (${FFMPEG_HELP})`);
}

/* ADuDir (C16 AD-17): an assistant's render or look, its progress as events (adudir-progress-events.mjs): --events
   <file> for the caller, the project's .adudir-motion/jobs for the desktop's panel; --job names it. 总负责 11-14 (第三方
   助手): every render and look keeps its job there, asked for or not — the desktop's status line says one run from
   outside (「Claude Code 正在渲染 0–3 秒 · 45%」) */
let events = null;
if ((cmd === 'render' || cmd === 'look') && !opts.status) {
  const { progressEvents } = await import('../src/adudir-progress-events.mjs');
  const { locate } = await import('../src/shared.mjs');
  const { dirname, resolve } = await import('node:path');
  const target = args.find((a) => !/^\d/.test(a)) ?? '.';
  let root, project = true;
  try { root = locate(target).root; } catch { root = dirname(resolve(target)); project = false; }
  /* what runs it again: this command without its job's own names */
  const argv = RAW.filter((a, i) => !['--events', '--job'].includes(a) && !['--events', '--job'].includes(RAW[i - 1]) && !/^--(events|job)=/.test(a));
  const what = args.find((a) => /^\d/.test(a)) ?? null;
  /* not asked for, and not a project (a page looked at alone): no jobs folder put beside it */
  if (project || opts.events || opts.job) try { events = progressEvents({ tool: cmd, job: opts.job, root, what, file: opts.events ? resolve(opts.events) : null, resume: cmd === 'render' ? { tool: 'render', argv } : null }); }
  catch (e) { console.error(`${RUN} ${cmd}: ${e.message}`); process.exit(2); }
  if (events) opts.events = events;
  delete opts.job;
  /* a look is stopped by a TERM at once: said cancelled first (a render says it as its cancel ends) */
  if (cmd === 'look') for (const sig of /** @type {const} */ (['SIGTERM', 'SIGINT'])) process.once(sig, () => { events?.emit('cancelled', { resumable: false }, '已停止'); process.exit(sig === 'SIGINT' ? 130 : 143); });
}
const ended = async (/** @type {any} */ result, /** @type {any} */ error) => {
  if (!events || events.ended) return;
  if (error) {
    const stopped = !!interrupted || /cancelled/.test(String(error?.message));
    const resumable = cmd === 'render';
    events.emit(stopped ? 'cancelled' : 'failed', stopped ? { resumable, ...(resumable ? { resume: events.resume } : {}) }
      : { error: String(error?.message ?? error).slice(0, 2000), code: error?.code ?? null, resumable, ...(resumable ? { resume: events.resume } : {}) },
      stopped ? (resumable ? '已停止，画好的段已保存，可以续跑' : '已停止') : `出错：${String(error?.message ?? error).split('\n')[0].slice(0, 120)}`);
    return;
  }
  if (cmd === 'render') {
    const v = result.verified;
    const failedChecks = v ? (v.checks ?? []).filter((c) => !c.ok).map((c) => ({ check: c.check, at: c.at ?? null, detail: c.said ?? null })) : [];
    events.emit(result.ok === false ? 'failed' : 'done', { out: result.out, seconds: result.seconds ?? null, verify: v ? { ok: v.ok, failed: failedChecks } : null, report: result.reportFile ?? null, lanes: result.workersOverTime ?? [],
      ...(result.ok === false ? { error: 'verify failed', code: 'verify_failed', resumable: false } : {}) },
      result.ok === false ? `完成，但成片解码有问题（${failedChecks.length} 项）` : `完成 · ${(await import('../src/adudir-progress-events.mjs')).saidSeconds(result.seconds ?? 0)}${v ? (v.ok ? ' · 自检通过' : ` · 自检有 ${failedChecks.length} 处可以看一眼`) : ''}`);
  } else {
    const count = (/** @type {string} */ mark) => result.lines.filter((l) => l.startsWith(mark)).length;
    const [errors, warnings, notes] = [count('✗'), count('!'), count('~')];
    events.emit('done', { ok: result.ok !== false, errors, warnings, notes, files: result.files ?? [], lines: result.lines },
      errors ? `看完：${errors} 个错误、${warnings} 个提醒` : warnings ? `看完：${warnings} 个提醒` : '看完：没有问题');
  }
};

try {
  let result;
  try { result = await commands[cmd](); }
  catch (e) {
    if (!/Executable doesn't exist/.test(e.message)) throw e;
    await installChromium();
    result = await commands[cmd]();
  }
  /* aicode-22 11-15: a subtitle the person typed in ADu Director that something wrote over since, said by every check */
  if ((cmd === 'lint' || cmd === 'look' || cmd === 'render') && result?.lines) {
    try {
      const { locate } = await import('../src/shared.mjs');
      const { personCaptionLines } = await import('../studio/server/adudir-caption-person.mjs');
      const said = await personCaptionLines(locate(args.find((a) => !/^\d/.test(a)) ?? '.').root);
      if (said.length) result.lines.push('', 'Subtitles the person typed in ADu Director:', ...said);
    } catch { /* not a project: nothing kept */ }
  }
  await ended(result, null);
  if (cmd === 'render' && result?.ok !== false && !opts.status) await registerWritten('render', RAW.slice(1), args.find((a) => !/^\d/.test(a)) ?? '.');
  for (const line of result.lines) console.log(line);
  if (events) console.log(`job ${events.job}`);
  if (result.ok === false) process.exitCode = result.usage ? 2 : 1;
} catch (e) {
  await ended(null, e);
  console.error(`${RUN} ${cmd}: ${e.message}`);
  if (interrupted) process.exit(interrupted === 'SIGINT' ? 130 : 143);
  const { UsageError } = await import('../src/shared.mjs');
  process.exit(e instanceof UsageError ? 2 : 1);
}
}
