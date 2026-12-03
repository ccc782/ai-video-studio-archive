// ADuDir (11-08, c5 / motiongit-com-61): shared libraries a page may import, built into ADu Director at fixed versions.
//
// A released library (MotionGit's @motiongit/motion-primitives first) ships in this package under lib/<name>/: the file
// of each version (<x.y.z>.mjs), its manifest (<x.y.z>.manifest.json: name, version, bytes, sha256, where it is hosted)
// and its LICENSE. Versions are only ever added; none is replaced, and there is no "latest": a page names the version it
// was made with.
//
// Two ways to it, both kept (c5):
//   - the host serves it beside any film at `__film/lib/<name>/<x.y.z>.mjs`, checked against its manifest's sha256 first;
//   - the project always holds its own copy, `vendor/<name>@<x.y.z>.mjs` (the manifest's hosting.projectCopy), with its
//     LICENSE, recorded in `vendor/adudir-libs.json` (name, version, sha256): the project goes anywhere and renders again
//     offline, with no ADu Director at all. The copy is made the first time a page of the project uses the library
//     (served, or named in a page), and never changed after: a copy that differs from its manifest is said, not fixed.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB_DIR = fileURLToPath(new URL('../lib/', import.meta.url));
export const LIBS_RECORD = 'vendor/adudir-libs.json';
const VERSION = /^\d+\.\d+\.\d+$/;
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The libraries built in: `[{ name, versions: [{ version, manifest }] }]`, versions oldest first. */
export function bundledLibs() {
  if (!existsSync(LIB_DIR)) return [];
  return readdirSync(LIB_DIR, { withFileTypes: true }).filter((e) => e.isDirectory() && NAME.test(e.name)).map((e) => {
    const dir = join(LIB_DIR, e.name);
    const versions = readdirSync(dir).filter((f) => f.endsWith('.manifest.json')).map((f) => f.slice(0, -'.manifest.json'.length)).filter((v) => VERSION.test(v))
      .sort((a, b) => a.split('.').map(Number).reduce((d, x, i) => d || x - Number(b.split('.')[i]), 0))
      .map((version) => ({ version, manifest: JSON.parse(readFileSync(join(dir, `${version}.manifest.json`), 'utf8')) }));
    return { name: e.name, versions };
  }).filter((l) => l.versions.length);
}

/** @type {Map<string, { bytes: Buffer, manifest: any, license: Buffer | null }>} */
const verified = new Map();

/**
 * A built-in library's file, checked against its manifest (size and sha256) the first time it is asked for; null when
 * there is no such library or version. Throws when the file does not match its manifest: never served altered.
 * @param {string} name e.g. motion-primitives @param {string} version x.y.z
 */
export function libFile(name, version) {
  if (!NAME.test(String(name)) || !VERSION.test(String(version))) return null;
  const key = `${name}@${version}`;
  const known = verified.get(key);
  if (known) return known;
  const dir = join(LIB_DIR, name), file = join(dir, `${version}.mjs`), manifestFile = join(dir, `${version}.manifest.json`);
  if (!existsSync(file) || !existsSync(manifestFile)) return null;
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')), bytes = readFileSync(file);
  if (manifest.version !== version || bytes.length !== manifest.bytes || sha(bytes) !== manifest.sha256) {
    throw new Error(`${key}: the built-in file does not match its manifest (sha256 ${sha(bytes).slice(0, 12)}…, the manifest says ${String(manifest.sha256).slice(0, 12)}…)`);
  }
  const license = existsSync(join(dir, 'LICENSE')) ? readFileSync(join(dir, 'LICENSE')) : null;
  const entry = { bytes, manifest, license };
  verified.set(key, entry);
  return entry;
}

/** Where a project keeps its copy (the manifest's hosting.projectCopy, else vendor/<name>@<version>.mjs). */
const projectCopy = (name, version, manifest) => {
  const said = manifest?.hosting?.projectCopy;
  return typeof said === 'string' && /^vendor\/[\w.@-]+\.mjs$/.test(said) ? said : `vendor/${name}@${version}.mjs`;
};

/**
 * The project's own copy of a library version: made (with its LICENSE) and recorded when missing; one already there is
 * checked, never overwritten. `{ made, path, problem? }`.
 * @param {string} root @param {string} name @param {string} version
 */
export function vendorLib(root, name, version) {
  const lib = libFile(name, version);
  if (!lib) return { made: false, path: null, problem: `${name}@${version} is not built into this ADu Director (built in: ${bundledLibs().map((l) => `${l.name}@${l.versions.map((v) => v.version).join('/')}`).join(', ') || 'none'})` };
  const rel = projectCopy(name, version, lib.manifest), abs = join(root, ...rel.split('/'));
  let made = false;
  if (existsSync(abs)) {
    const have = readFileSync(abs);
    if (sha(have) !== lib.manifest.sha256) return { made: false, path: rel, problem: `${rel} differs from ${name}@${version} as released (sha256 ${sha(have).slice(0, 12)}…): left as it is; put the released file back, or use another version` };
  } else {
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, lib.bytes);
    made = true;
  }
  if (lib.license) {
    const lic = join(dirname(abs), `${name}.LICENSE`);
    if (!existsSync(lic)) writeFileSync(lic, lib.license);
  }
  /* the record: what the project holds, so it says what it was made with wherever it goes */
  const recordAt = join(root, ...LIBS_RECORD.split('/'));
  let record = {};
  try { record = JSON.parse(readFileSync(recordAt, 'utf8')); } catch { /* none yet */ }
  const libs = record && typeof record === 'object' && record.libs && typeof record.libs === 'object' ? record.libs : {};
  const entry = { name: lib.manifest.name ?? name, version, sha256: lib.manifest.sha256, bytes: lib.manifest.bytes, file: rel, license: lib.manifest.license ?? null, ...(lib.manifest.sourceCommit ? { sourceCommit: lib.manifest.sourceCommit } : {}) };
  if (JSON.stringify(libs[`${name}@${version}`]) !== JSON.stringify(entry)) {
    libs[`${name}@${version}`] = entry;
    mkdirSync(dirname(recordAt), { recursive: true });
    writeFileSync(recordAt, `${JSON.stringify({ about: 'Libraries this project holds its own copy of (adu-motion lib). Do not edit the copies: they are checked against these.', libs }, null, 2)}\n`);
  }
  return { made, path: rel };
}

const LIB_REF = /__film\/lib\/([a-z0-9][a-z0-9-]{0,63})\/(\d+\.\d+\.\d+)\.mjs|vendor\/([a-z0-9][a-z0-9-]{0,63})@(\d+\.\d+\.\d+)\.mjs/g;

/** The library versions the project's pages and scripts name: `[{ name, version }]`. */
export function libsUsed(root) {
  const found = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'vendor' || e.name === 'assets') continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (/\.(html?|m?js)$/i.test(e.name) && statSync(abs).size < 4 * 1024 * 1024) {
        for (const m of readFileSync(abs, 'utf8').matchAll(LIB_REF)) { const name = m[1] ?? m[3], version = m[2] ?? m[4]; found.set(`${name}@${version}`, { name, version }); }
      }
    }
  };
  walk(root);
  return [...found.values()];
}

/** Every library version the project uses, copied into it when missing: lines saying what was done or is wrong. */
export function ensureVendored(root) {
  const lines = [];
  for (const { name, version } of libsUsed(root)) {
    try {
      const r = vendorLib(root, name, version);
      if (r.problem) lines.push(`! ${r.problem}`);
      else if (r.made) lines.push(`+ ${r.path}: ${name}@${version} copied into the project (recorded in ${LIBS_RECORD}), so it renders anywhere, offline too`);
    } catch (e) { lines.push(`! ${e.message}`); }
  }
  return lines;
}

/** `adu-motion lib [list | add <name@x.y.z>]`. */
export const LIB_HELP = `adu-motion lib [list | add <name>@<x.y.z>]

  Shared libraries a page may import, built into ADu Director at fixed versions (MotionGit's motion-primitives, three.js…):
  list            what is built in, and what this project holds (${LIBS_RECORD})
  add <name@v>    copy that version into the project (vendor/<name>@<v>.mjs, with its LICENSE) and record it

  A page imports the project's copy, which goes wherever the project goes and renders offline:
    import { tw, spring } from '../vendor/motion-primitives@0.1.1.mjs';
  or the same file the host serves beside any film (the project still gets its copy the first time it is used):
    import { tw } from './__film/lib/motion-primitives/0.1.1.mjs';
  three@0.170.0 (three.js r170, MIT) is one file: the core and the addons films use (EffectComposer, RenderPass,
  OutputPass, UnrealBloomPass, BokehPass, SMAAPass, ShaderPass and its shaders, RoundedBoxGeometry, TextGeometry,
  FontLoader, GLTFLoader, RGBELoader, SVGLoader, RoomEnvironment, Line2/LineMaterial, SimplexNoise, Sky,
  BufferGeometryUtils…; its manifest lists them all):
    import { Scene, WebGLRenderer, EffectComposer, RoundedBoxGeometry } from '../vendor/three@0.170.0.mjs';
  code written against "three" keeps it, with an import map in the page:
    <script type="importmap">{ "imports": { "three": "../vendor/three@0.170.0.mjs" } }</script>
  Left out: GlitchPass, FilmPass, AfterimagePass (they draw from Math.random or from frames before: a film draws the
  same picture for the same t). adu-motion lint --libs finds a page still loading three from a CDN or its own copy.
  New pages use motion-primitives@0.1.1 (its default scramble glyphs hold no sensitive words; 0.1.0's did, and stays only
  for old pages that pin it: adu-motion audit says so).
  film-motion@0.1.0: a page's motion from data- attributes, one call in frame(t) — entrances and exits (data-in, data-at,
  data-out), children one after another (data-each), text revealed (data-text), emphasis and camera steps on hits or beats
  (data-emph, data-cam, data-hit), ambient texture (data-amb), beat bumps (data-beat); tier standard or ultra:
    import { paint } from './__film/lib/film-motion/0.1.0.mjs';
    window.film = { duration: 8, frame(t) { paint(document.body, t, { tier: 'standard', beats }); } };
  There is no "latest": a page names the version it was made with; newer versions are added, none replaced.`;

/** @param {string[]} args @param {string | null} root */
export function libCommand(args, root) {
  const [action = 'list', what] = args;
  if (action === 'list') {
    const lines = bundledLibs().flatMap((l) => l.versions.map((v) => `${l.name}@${v.version}  ${v.manifest.name ?? ''} · ${v.manifest.license ?? ''} · sha256 ${String(v.manifest.sha256).slice(0, 12)}… · ${v.manifest.hosting?.adudir ?? `__film/lib/${l.name}/${v.version}.mjs`}`));
    if (root) {
      let record = null;
      try { record = JSON.parse(readFileSync(join(root, ...LIBS_RECORD.split('/')), 'utf8')); } catch { /* none */ }
      const held = Object.keys(record?.libs ?? {});
      lines.push('', held.length ? `this project holds: ${held.join(', ')}` : 'this project holds no library copy yet');
    }
    return { ok: true, lines: lines.length ? lines : ['no library is built in'] };
  }
  if (action === 'add') {
    if (!root) return { ok: false, usage: true, lines: ['adu-motion lib add: run it in a project'] };
    const m = /^([a-z0-9][a-z0-9-]*)@(\d+\.\d+\.\d+)$/.exec(String(what ?? ''));
    if (!m) return { ok: false, usage: true, lines: ['adu-motion lib add: name a version, e.g. motion-primitives@0.1.1 (there is no latest)'] };
    const r = vendorLib(root, m[1], m[2]);
    if (r.problem) return { ok: false, lines: [`! ${r.problem}`] };
    return { ok: true, lines: [`${r.made ? '+' : '='} ${r.path} (${m[1]}@${m[2]}, recorded in ${LIBS_RECORD})`, `import it: import { … } from '<relative path to>/${r.path}';`] };
  }
  return { ok: false, usage: true, lines: [LIB_HELP] };
}

