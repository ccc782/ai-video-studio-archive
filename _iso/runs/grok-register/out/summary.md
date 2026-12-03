# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_22caf26a3fb9d272c574243e3f12da9f73a7379a60187fd59321f9d8370544cf` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\grok-register\src` |
| facts size | 23.1 MB |

## Integrity

- root sha256 `6dff9197a7d5c30ba3e6dd3b5d629157c45c26580f2dfacc405c3edd20d58c3a`
- manifest `agm_007f08fdb1dc6cc5cd2aeab052f91a04b0fd469cb36e5e8d26b668e79305d8ef`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 16 |
| nested_asar_containers | 0 |
| text_bytes_read | 183953 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 10 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 22706 |
| findings | 292 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 212 | 269 |
| semantic | 11986 | 13016 |

Node kinds: `javascript-module`=176, `endpoint`=15, `javascript-asset`=10, `artifact`=7, `package`=1, `electron-renderer`=1, `storage`=1, `unknown`=1

Relation kinds: `reads`=2671, `aliases`=2278, `influences`=2258, `defines`=1297, `captures`=1081, `argument-to-parameter`=937, `reads-property`=814, `writes-property`=594, `calls`=462, `returns-to-call`=448, `awaits`=77, `coerces`=28, `consumed-by`=18, `supplies-request-field`=15, `creates-promise`=12, `spreads`=8, `constructs-request`=7, `detaches-task`=6, `writes`=2, `registers-listener`=1

## Extracted properties

- **artifact:file_occurrence.path** (6): `web/index.html`, `config.example.json`, `frontend/index.html`, `frontend/package.json`, `frontend/tsconfig.json`, `config.docker.example.json`
- **artifact:path** (6): `web/index.html`, `config.example.json`, `frontend/index.html`, `frontend/package.json`, `frontend/tsconfig.json`, `config.docker.example.json`
- **electron-renderer:declared_path** (2): `/src/main.tsx`, `frontend/index.html`
- **electron-renderer:resolved_path** (1): `frontend/index.html`
- **electron-renderer:script_path** (1): `/src/main.tsx`
- **javascript-asset:file_occurrence.path** (10): `web/proxy-pool.js`, `frontend/src/main.tsx`, `web/outlook-mailbox.js`, `frontend/src/lib/api.ts`, `frontend/vite.config.ts`, `frontend/src/app/App.tsx`, `frontend/src/app/configFields.ts`, `frontend/tests/contracts.test.mjs`, `frontend/src/app/history/HistoryPage.tsx`, `frontend/src/app/accounts/AccountsPage.tsx`
- **javascript-asset:path** (10): `web/proxy-pool.js`, `frontend/src/main.tsx`, `web/outlook-mailbox.js`, `frontend/src/lib/api.ts`, `frontend/vite.config.ts`, `frontend/src/app/App.tsx`, `frontend/src/app/configFields.ts`, `frontend/tests/contracts.test.mjs`, `frontend/src/app/history/HistoryPage.tsx`, `frontend/src/app/accounts/AccountsPage.tsx`
- **javascript-module:candidate_path** (1): `frontend/src/styles.css`
- **javascript-module:file_occurrence.path** (10): `web/proxy-pool.js`, `frontend/src/main.tsx`, `web/outlook-mailbox.js`, `frontend/src/lib/api.ts`, `frontend/vite.config.ts`, `frontend/src/app/App.tsx`, `frontend/src/app/configFields.ts`, `frontend/tests/contracts.test.mjs`, `frontend/src/app/history/HistoryPage.tsx`, `frontend/src/app/accounts/AccountsPage.tsx`
- **javascript-module:logical_module_key** (10): `web/proxy-pool.js`, `frontend/src/main.tsx`, `web/outlook-mailbox.js`, `frontend/src/lib/api.ts`, `frontend/vite.config.ts`, `frontend/src/app/App.tsx`, `frontend/src/app/configFields.ts`, `frontend/tests/contracts.test.mjs`, `frontend/src/app/history/HistoryPage.tsx`, `frontend/src/app/accounts/AccountsPage.tsx`
- **javascript-module:module_path** (6): `frontend/src/lib/api.ts`, `frontend/vite.config.ts`, `frontend/src/app/App.tsx`, `frontend/src/app/configFields.ts`, `frontend/src/app/history/HistoryPage.tsx`, `frontend/src/app/accounts/AccountsPage.tsx`
- **javascript-module:path** (10): `web/proxy-pool.js`, `frontend/src/main.tsx`, `web/outlook-mailbox.js`, `frontend/src/lib/api.ts`, `frontend/vite.config.ts`, `frontend/src/app/App.tsx`, `frontend/src/app/configFields.ts`, `frontend/tests/contracts.test.mjs`, `frontend/src/app/history/HistoryPage.tsx`, `frontend/src/app/accounts/AccountsPage.tsx`
- **package:path** (1): `frontend/package.json`
- **unknown:path** (1): `web/index.html`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
- web/index.html has 1 inline JavaScript body starting at line 60 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
