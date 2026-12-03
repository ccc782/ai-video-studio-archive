// @ts-check
/**
 * 总负责 11-13 (对比窗口 #27): `adu-motion lint --libs`: a page that takes a library ADu Director has built in (three.js…)
 * from the network (a CDN: a render offline, or with the network down, draws nothing) or from a copy of its own
 * (vendor/three/three.module.js, its addons one file each: every project its own, different, copy). Each place
 * (file:line) and what to write instead: `adu-motion lib add <name>@<version>` and an import from the project's copy.
 */
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { bundledLibs } from './adudir-libs.mjs';
import { pageFiles } from './adudir-lint-paths.mjs';

/** what a page writes that means "this library, not the built-in copy": from the network, or a copy of its own */
const KNOWN = {
  three: {
    cdn: /https?:\/\/(?:unpkg\.com\/|cdn\.jsdelivr\.net\/npm\/|esm\.sh\/|cdn\.skypack\.dev\/|ga\.jspm\.io\/npm:|cdnjs\.cloudflare\.com\/ajax\/libs\/)three(?:@[\w.^~-]+)?(?:\/[^"'`\s)]*)?|https?:\/\/threejs\.org\/build\/[^"'`\s)]*/g,
    own: /["'`]([^"'`\n]*?(?:\/|^)(?:three(?:\.core|\.module)(?:\.min)?\.js|examples\/jsm\/[^"'`\n]+\.js|three\/addons\/[^"'`\n]+\.js|addons\/(?:geometries|loaders|postprocessing|shaders|lines|environments|utils|math|objects)\/[^"'`\n]+\.js))["'`]/g,
    example: "import { Scene, WebGLRenderer, EffectComposer, RoundedBoxGeometry } from '<…>/vendor/three@VERSION.mjs';",
    map: '<script type="importmap">{ "imports": { "three": "<…>/vendor/three@VERSION.mjs" } }</script>  (then: import * as THREE from \'three\')',
  },
};

/**
 * Each place a page takes a built-in library from the network or from its own copy.
 * @param {string} root
 * @returns {{ file: string, line: number, lib: string, version: string, how: 'cdn' | 'own', what: string }[]}
 */
export function libsElsewhere(root) {
  const built = new Map(bundledLibs().map((l) => [l.name, l.versions.at(-1)?.version ?? '']));
  /** @type {ReturnType<typeof libsElsewhere>} */
  const out = [];
  for (const abs of pageFiles(root, new Set(['node_modules', '.git', '.adudir-motion', 'assets', 'vendor']))) {
    const text = readFileSync(abs, 'utf8'), file = relative(root, abs).split(sep).join('/');
    const lineOf = (/** @type {number} */ i) => text.slice(0, i).split('\n').length;
    for (const [lib, rule] of Object.entries(KNOWN)) {
      const version = built.get(lib);
      if (!version) continue;
      const seen = new Set();
      const add = (/** @type {'cdn' | 'own'} */ how, /** @type {string} */ what, /** @type {number} */ at) => {
        const line = lineOf(at);
        if (seen.has(line)) return;
        seen.add(line);
        out.push({ file, line, lib, version, how, what });
      };
      for (const m of text.matchAll(rule.cdn)) add('cdn', m[0], m.index ?? 0);
      for (const m of text.matchAll(rule.own)) add('own', m[1], m.index ?? 0);
    }
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

/** The lint's lines. @param {ReturnType<typeof libsElsewhere>} found */
export function libsElsewhereLines(found) {
  const built = bundledLibs().map((l) => `${l.name}@${l.versions.at(-1)?.version}`).join(', ');
  if (!found.length) return [`no page takes a built-in library (${built}) from the network or from a copy of its own`];
  const lines = [`${found.length} place${found.length === 1 ? '' : 's'} where a page takes a library ADu Director has built in from ${found.some((f) => f.how === 'cdn') ? 'the network or ' : ''}a copy of its own:`];
  for (const f of found) lines.push(`  ${f.file}:${f.line}  ${f.how === 'cdn' ? 'from the network (a render offline draws nothing)' : 'its own copy'}: ${f.what}`);
  for (const lib of new Set(found.map((f) => f.lib))) {
    const { version } = /** @type {(typeof found)[number]} */ (found.find((f) => f.lib === lib));
    const rule = KNOWN[/** @type {keyof typeof KNOWN} */ (lib)];
    lines.push(`Instead: adu-motion lib add ${lib}@${version}  (the project's own checked copy, vendor/${lib}@${version}.mjs: the core and its addons in one file), then`,
      `  ${rule.example.replaceAll('VERSION', version)}`,
      `  or, for code written against "three": ${rule.map.replaceAll('VERSION', version)}`,
      `  (adu-motion lib list: what the file holds)`);
  }
  return lines;
}
