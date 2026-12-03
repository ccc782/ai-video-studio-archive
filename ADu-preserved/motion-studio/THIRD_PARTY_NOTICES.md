# Third-party notices

The desktop editor bundles:

- **Signalsmith Stretch** (`signalsmith-stretch` 1.3.2): MIT License,
  © 2022 Geraint Luff / Signalsmith Audio Ltd. The desktop editor uses its
  bundled WebAssembly/AudioWorklet for pitch-preserving sound. See
  `licenses/signalsmith-stretch.txt` for the full upstream license. The vendored browser
  distribution has a marked streamed-buffer cursor correction; version, source hash and
  patch hash are in `frontend/lib/motion-film/editor-kit/vendor/signalsmith-source.json` (ADuDir repository).
- **Signalsmith Linear**, used inside Stretch's compiled DSP: MIT License,
  © 2025 Signalsmith Audio. See `licenses/signalsmith-linear.txt`.

The engine serves to an editor's preview (never to a render or an export):

- **Mediabunny** 1.47.0 by Vanilagy and contributors, `src/vendor/mediabunny-1.47.0.min.mjs`, unmodified (its own
  `dist/bundles/mediabunny.min.mjs`, checked by its SHA-256 before it is served): Mozilla Public License 2.0, full text
  in `licenses/mediabunny.txt`; source at https://github.com/Vanilagy/mediabunny. It reads video files for the preview's
  frame videos (`src/adudir-frame-worker.mjs`).

Built-in libraries a film's pages may import (served beside a film, copied into the project that uses them):

- **three.js** r170 (`three` 0.170.0 from npm) by the three.js authors, `lib/three/0.170.0.mjs`: its
  `build/three.module.js` and addons from `examples/jsm/` bundled unmodified into one ES module
  (`scripts/build-three-lib.mjs`; the manifest beside it lists each addon, the npm integrity and the SHA-256 checked
  before it is served): MIT License, full text in `lib/three/LICENSE`; source at https://github.com/mrdoob/three.js.

The CLI depends on **playwright-core** (Apache License 2.0), which downloads a headless Chromium on first use.


ADuDir native-host component properties: `frontend/lib/motion-film/component-props.ts` and its upstream contract tests are derived from OpenFilm commit `f6b1df14` (#145), MIT, © 2026 OpenFilm contributors. The full MIT text is retained in this package’s `LICENSE` and the repository’s `NOTICES.md`. Native integration code does not import the upstream chat UI.
