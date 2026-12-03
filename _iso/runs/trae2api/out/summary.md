# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_061a201d090e0bbbb73485642d05d0ed83b5273d86f8d00aa413f895d8be9cae` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\trae2api\src` |
| facts size | 97.4 MB |

## Integrity

- root sha256 `925129020a3f836ab8e676df09e5bf61060b3ba97723430b764ebd517173db81`
- manifest `agm_a0538e3eaecebb570666dfaccccb38a31d9da505d99a33fedee6d42ef2647d45`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 61 |
| nested_asar_containers | 0 |
| text_bytes_read | 889290 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 52 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 75994 |
| findings | 862 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 579 | 978 |
| semantic | 54449 | 47106 |

Node kinds: `javascript-module`=358, `endpoint`=150, `javascript-asset`=52, `artifact`=10, `storage`=3, `electron-renderer`=2, `unknown`=2, `package`=1, `electron-main`=1

Relation kinds: `reads`=11620, `influences`=8027, `aliases`=7040, `defines`=6121, `reads-property`=4669, `captures`=4044, `returns-to-call`=1197, `argument-to-parameter`=1183, `calls`=831, `awaits`=531, `writes`=439, `writes-property`=368, `reads-environment`=148, `coerces`=118, `supplies-request-field`=105, `registers-listener`=102, `defaults`=71, `overrides`=71, `parses`=62, `creates-promise`=59

## Extracted properties

- **artifact:file_occurrence.path** (9): `package.json`, `web/index.html`, `model-config.json`, `package-lock.json`, `web/dashboard.html`, `scripts/_sg-models-clean.json`, `scripts/_solo-models-clean.json`, `scripts/_chatv3-models-clean.json`, `scripts/_upstream-models-clean.json`
- **artifact:path** (9): `package.json`, `web/index.html`, `model-config.json`, `package-lock.json`, `web/dashboard.html`, `scripts/_sg-models-clean.json`, `scripts/_solo-models-clean.json`, `scripts/_chatv3-models-clean.json`, `scripts/_upstream-models-clean.json`
- **electron-main:declared_path** (1): `src/server.js`
- **electron-main:resolved_path** (1): `src/server.js`
- **electron-renderer:declared_path** (6): `web/index.html`, `web/dashboard.html`, `https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js`, `https://cdnjs.cloudflare.com/ajax/libs/marked/15.0.12/marked.min.js`, `https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.2.6/purify.min.js`, `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/highlight.min.js`
- **electron-renderer:resolved_path** (2): `web/index.html`, `web/dashboard.html`
- **electron-renderer:script_path** (4): `https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js`, `https://cdnjs.cloudflare.com/ajax/libs/marked/15.0.12/marked.min.js`, `https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.2.6/purify.min.js`, `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/highlight.min.js`
- **javascript-asset:file_occurrence.path** (52): `src/auth.js`, `src/uuid.js`, `src/tools.js`, `src/crypto.js`, `src/errors.js`, `src/realms.js`, `src/server.js`, `src/sessions.js`, `vitest.config.js`, `src/api-catalog.js`, `src/token-usage.js`, `src/trae-client.js` (+40 more)
- **javascript-asset:path** (52): `src/auth.js`, `src/uuid.js`, `src/tools.js`, `src/crypto.js`, `src/errors.js`, `src/realms.js`, `src/server.js`, `src/sessions.js`, `vitest.config.js`, `src/api-catalog.js`, `src/token-usage.js`, `src/trae-client.js` (+40 more)
- **javascript-module:file_occurrence.path** (52): `src/auth.js`, `src/uuid.js`, `src/tools.js`, `src/crypto.js`, `src/errors.js`, `src/realms.js`, `src/server.js`, `src/sessions.js`, `vitest.config.js`, `src/api-catalog.js`, `src/token-usage.js`, `src/trae-client.js` (+40 more)
- **javascript-module:logical_module_key** (52): `src/auth.js`, `src/uuid.js`, `src/tools.js`, `src/crypto.js`, `src/errors.js`, `src/realms.js`, `src/server.js`, `src/sessions.js`, `vitest.config.js`, `src/api-catalog.js`, `src/token-usage.js`, `src/trae-client.js` (+40 more)
- **javascript-module:module_path** (18): `src/auth.js`, `src/uuid.js`, `src/tools.js`, `src/crypto.js`, `src/errors.js`, `src/realms.js`, `src/sessions.js`, `vitest.config.js`, `src/api-catalog.js`, `src/token-usage.js`, `src/trae-client.js`, `src/think-effort.js` (+6 more)
- **javascript-module:path** (52): `src/auth.js`, `src/uuid.js`, `src/tools.js`, `src/crypto.js`, `src/errors.js`, `src/realms.js`, `src/server.js`, `src/sessions.js`, `vitest.config.js`, `src/api-catalog.js`, `src/token-usage.js`, `src/trae-client.js` (+40 more)
- **package:path** (1): `package.json`
- **unknown:path** (2): `web/index.html`, `web/dashboard.html`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
- web/dashboard.html has 1 inline JavaScript body starting at line 651 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
- web/index.html has 1 inline JavaScript body starting at line 481 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
