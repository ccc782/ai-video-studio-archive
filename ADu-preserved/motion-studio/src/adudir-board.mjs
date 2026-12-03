// ADuDir EP41 (report §3.7, c5 11-09; adudir-38's item, taken by 78): the R / F / S task board, in the command line.
// The requests, bugs and suggestions of a project's assistants live in Markdown files the windows keep (the handoff
// file, the assistant's feedback file): every table row that starts with an id (R1, F16b, S3, O1, V1) is an item. The
// board puts each id's rows together (who, what, its state as each file says it) and checks the commits named in them
// against git: on the main line, in the desktop app now running. Internal progress: never shown to a person using the
// app (38, 11-09); the files are named by --from, ADUDIR_BOARD_FILES or <app data>/board.json, never built in.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, join } from 'node:path';

/** An item's id at the start of a table's first cell: R1, F16b, S3, O1, V1 (bold or not). */
const ID = /^\s*(?:\*\*)?([RFSOV]\d{1,3}[a-z]?)(?![\w-])\s*(?:\*\*)?\s*/;
/** A commit's short name: 7–12 hex digits, standing alone. */
const COMMIT = /(?<![\w/.-])[0-9a-f]{7,12}(?![\w-])/g;

/** Where the board's files are named, in order: what was asked, then the environment, then the account's board.json. */
export function boardFiles(from = [], env = process.env) {
  if (from.length) return { files: from, said: '--from' };
  if (env.ADUDIR_BOARD_FILES) return { files: env.ADUDIR_BOARD_FILES.split(delimiter).filter(Boolean), said: 'ADUDIR_BOARD_FILES' };
  const config = env.ADUDIR_APP_DATA_DIR ? join(env.ADUDIR_APP_DATA_DIR, 'board.json')
    : process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'ADuDir', 'board.json') : join(homedir(), '.adudir-motion', 'board.json');
  if (existsSync(config)) {
    try {
      const v = JSON.parse(readFileSync(config, 'utf8'));
      if (Array.isArray(v?.files)) return { files: v.files.filter((f) => typeof f === 'string'), said: config };
    } catch { /* said below */ }
    return { files: [], said: config, problem: `${config} is not { "files": [ … ] }` };
  }
  return { files: [], said: null, config };
}

/** The tables of a Markdown text: each with the heading above it, its header cells and its rows' cells. */
export function readTables(text) {
  const tables = [];
  let heading = '', table = null;
  const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim());
  for (const line of String(text).split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) { heading = line.replace(/^#+\s*/, '').trim(); table = null; continue; }
    if (!line.trim().startsWith('|')) { table = null; continue; }
    if (/^\s*\|?\s*:?-{2,}/.test(line)) continue;
    if (!table) { table = { heading, header: cells(line), rows: [] }; tables.push(table); continue; }
    table.rows.push(cells(line));
  }
  return tables;
}

/** The state a status text says: done (✅ alone), partly (✅ and something still to do, ⚠), shipped (on the main line, to be accepted), open; null when it says none. */
export function stateOf(text) {
  const t = String(text ?? '');
  if (/⏳|❌|✗|在改|在做|已报|未做|没做/.test(t)) return 'open';
  if (/⚠/.test(t)) return 'partly';
  if (/✅|✓/.test(t)) return /待|还没|未(同步|验收|重启)/.test(t) ? 'partly' : 'done';
  if (/已推主线|已上主线|已交付|已完成|全部完成|已修|已上线|验收通过|通过/.test(t)) return /待|还没/.test(t) ? 'shipped' : 'done';
  return /待/.test(t) ? 'open' : null;
}

const col = (header, ...names) => header.findIndex((h) => names.some((n) => h.replace(/\*/g, '').trim() === n || h.includes(n)));
const plain = (s) => String(s ?? '').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
const WINDOW = /\b(?:adudir|adunext|motiongit-com|aripu-com)-[0-9a-z]{2}\b|\bc5\b|总负责/g;

/**
 * The items of these files: `[{ id, title, owner, says: [{ file, heading, state, text }], commits }]`, a file's
 * acceptance (a column headed 状态 in the assistant's own table) put before the others' progress.
 * @param {{ file: string, text: string }[]} sources
 */
export function boardItems(sources) {
  /** @type {Map<string, { id: string, title: string, owner: string, says: { file: string, heading: string, state: string, text: string }[], commits: string[] }>} */
  const items = new Map();
  for (const { file, text } of sources) {
    for (const table of readTables(text)) {
      const titleAt = col(table.header, '需求', '内容', '现象', '流程', '事项'), ownerAt = col(table.header, '负责'), stateAt = col(table.header, '状态'), commitAt = col(table.header, '提交');
      for (const row of table.rows) {
        const m = ID.exec(row[0] ?? '');
        if (!m) continue;
        const id = m[1], rest = plain(row[0].slice(m[0].length));
        const item = items.get(id) ?? { id, title: '', owner: '', says: [], commits: [] };
        const title = plain(titleAt > 0 ? row[titleAt] : rest.replace(/^[✅⏳⚠️\s]+/u, ''));
        if (title && (!item.title || item.title.length < 8)) item.title = title;
        const ownerCell = ownerAt > 0 ? plain(row[ownerAt]) : '';
        const owners = ownerCell.match(WINDOW);
        if (owners && !item.owner) item.owner = [...new Set(owners)].join(' / ');
        /* the state: its column; else what the owner cell says besides who (the handoff's 收尾新增 table) */
        const said = plain(stateAt > 0 ? row[stateAt] : ownerCell);
        const state = stateOf(`${row[0]} ${stateAt > 0 ? said : said.replace(WINDOW, '')}`);
        if (state) item.says.push({ file: basename(file), heading: table.heading, state, text: said });
        for (const c of row.join(' ').match(COMMIT) ?? []) if (!item.commits.includes(c)) item.commits.push(c);
        items.set(id, item);
      }
    }
  }
  return [...items.values()];
}

/** An item's state: what the assistant who asked for it says (the feedback file's), else the latest any file says. */
export function itemState(item, acceptFrom = null) {
  const own = acceptFrom ? item.says.find((s) => s.file === acceptFrom) : null;
  return (own ?? item.says.at(-1))?.state ?? 'open';
}

/**
 * Each commit's place: `main` on the main line, `desktop` in the code the desktop app runs now, `known` (this repository
 * has it). One git call for the names, one list per line followed.
 * @param {string[]} commits @param {{ dir: string, main?: string, desktop?: string | null }} where
 */
export function commitPlaces(commits, { dir, main = 'origin/v2.1-platform-upgrade', desktop = null }) {
  const out = new Map(commits.map((c) => [c, { known: false, main: false, desktop: null }]));
  if (!commits.length) return out;
  const named = spawnSync('git', ['-C', dir, 'cat-file', '--batch-check=%(objectname) %(objecttype)'], { input: commits.map((c) => `${c}\n`).join(''), encoding: 'utf8', timeout: 10_000 });
  if (named.status !== 0) return out;
  const full = named.stdout.trim().split('\n').map((l) => (/^[0-9a-f]{40} commit$/.test(l) ? l.slice(0, 40) : null));
  const list = (ref) => {
    if (!ref) return null;
    const r = spawnSync('git', ['-C', dir, 'rev-list', ref], { encoding: 'utf8', timeout: 20_000, maxBuffer: 256 * 1024 * 1024 });
    return r.status === 0 ? new Set(r.stdout.split('\n')) : null;
  };
  const onMain = list(spawnSync('git', ['-C', dir, 'rev-parse', '--verify', '--quiet', main]).status === 0 ? main : 'HEAD'), onDesktop = list(desktop);
  commits.forEach((c, i) => {
    if (!full[i]) return;
    out.set(c, { known: true, main: Boolean(onMain?.has(full[i])), desktop: onDesktop ? onDesktop.has(full[i]) : null });
  });
  return out;
}

const MARK = { open: '⏳', partly: '⚠', shipped: '→', done: '✓' };
const ORDER = { open: 0, partly: 1, shipped: 2, done: 3 };
const byId = (a, b) => a.id[0].localeCompare(b.id[0]) || parseInt(a.id.slice(1), 10) - parseInt(b.id.slice(1), 10) || a.id.localeCompare(b.id);
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * The board as lines. `places`: commitPlaces' answer. `acceptFrom`: the file whose state counts (the assistant's feedback).
 * @param {ReturnType<typeof boardItems>} items
 */
export function boardLines(items, { places = new Map(), acceptFrom = null, open = false, who = null, files = [] } = {}) {
  const rows = items.map((item) => ({ ...item, state: itemState(item, acceptFrom) }))
    .filter((r) => (!open || r.state !== 'done') && (!who || r.owner.includes(who)))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || byId(a, b));
  const count = (s) => items.filter((i) => itemState(i, acceptFrom) === s).length;
  const lines = [`task board · ${files.map((f) => basename(f)).join(' + ')} · ${items.length} items: ${count('done')} done, ${count('partly')} partly, ${count('shipped')} shipped to be accepted, ${count('open')} open${open || who ? ` (showing ${rows.length})` : ''}`];
  for (const r of rows) {
    const said = (acceptFrom ? r.says.find((s) => s.file === acceptFrom) : null) ?? r.says.at(-1);
    const commits = r.commits.map((c) => {
      const p = places.get(c);
      return !p?.known ? `${c}?` : `${c}${p.main ? '' : ' (not on main)'}${p.desktop === false ? ' (not in the running app yet)' : ''}`;
    });
    lines.push(`${MARK[r.state]} ${r.id.padEnd(4)} ${cut(r.title || '—', 46)}${r.owner ? ` · ${r.owner}` : ''}`);
    if (!said) lines.push('       (no file says its state)');
    else if (said.text && r.state !== 'done') lines.push(`       ${cut(said.text, 110)}`);
    if (commits.length) lines.push(`       ${commits.join('  ')}`);
  }
  lines.push('✓ done (the asker accepted it) · → shipped, to be accepted · ⚠ partly · ⏳ open; a commit with ? is not in this repository (another one\'s, or a typo)');
  return lines;
}

const BOARD_USAGE = `adu-motion board [--from <file.md>]... [--open] [--who <window>] [--json]

  The R / F / S task board (EP41 report §3.7): every table row of these Markdown files that starts with an id (R1,
  F16b, S3, O1, V1), put together by id: what it is, who has it, its state, its commits, each checked against git (on
  the main line; in the code the running ADu Director app started from). The first file is the asker's (an assistant's
  feedback): its state counts; the others say progress.
  Files: --from (in order), else ADUDIR_BOARD_FILES (separated by ${delimiter}), else <app data>/board.json
  ({ "files": [ … ] }). Internal progress: the app never shows it to the person using it.
  --open        what is not done yet          --who adudir-78   one window's items
  --json        the items, their states and commits' places`;

/** `adu-motion board`. @param {string[]} argv @returns {Promise<{ code: number, lines: string[] }>} */
export async function boardCommand(argv) {
  const from = [];
  let open = false, who = null, json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { code: 0, lines: [BOARD_USAGE] };
    if (a === '--open') open = true;
    else if (a === '--json') json = true;
    else if (a === '--from' || a === '--who') {
      const v = argv[++i];
      if (!v) return { code: 2, lines: [`board: ${a} needs a value`, '', BOARD_USAGE] };
      if (a === '--from') from.push(v); else who = v;
    } else return { code: 2, lines: [`board: unexpected ${a}`, '', BOARD_USAGE] };
  }
  const found = boardFiles(from);
  if (found.problem) return { code: 2, lines: [`board: ${found.problem}`] };
  if (!found.files.length) return { code: 2, lines: [`board: no files to read: name them with --from <file.md>, ADUDIR_BOARD_FILES, or ${found.config} ({ "files": [ … ] })`] };
  const sources = [];
  for (const file of found.files) {
    try { sources.push({ file, text: readFileSync(file, 'utf8') }); }
    catch (e) { return { code: 1, lines: [`board: cannot read ${file} (${found.said}): ${/** @type {Error} */ (e).message}`] }; }
  }
  const items = boardItems(sources);
  /* where this checkout is, and the code the running app started from (when the engine answering is the desktop's) */
  const { PACKAGE_DIR } = await import('./adudir-code-identity.mjs');
  let desktop = null;
  try {
    const { engineState } = await import('../studio/adudir-app-status.mjs');
    const state = await engineState();
    if (state?.said?.host === 'adudir-desktop') desktop = state.said.code?.commit ?? null;
  } catch { /* no engine: no app to compare with */ }
  const places = commitPlaces([...new Set(items.flatMap((i) => i.commits))], { dir: PACKAGE_DIR, desktop });
  const acceptFrom = basename(found.files[0]);
  if (json) {
    return { code: 0, lines: [JSON.stringify({ files: found.files, desktop, items: items.map((i) => ({ ...i, state: itemState(i, acceptFrom), commits: i.commits.map((c) => ({ commit: c, ...places.get(c) })) })) }, null, 2)] };
  }
  const lines = boardLines(items, { places, acceptFrom, open, who, files: found.files });
  if (!desktop) lines.push('~ the ADu Director app is not running (or the engine is the command\'s): commits not checked against the code it runs');
  return { code: 0, lines };
}
