# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_1f7584f42a4c964599320f1d3016946f20beb492e9a79caee40167f17d86f0a0` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\CloakBrowser\src` |
| facts size | 138.8 MB |

## Integrity

- root sha256 `2077e36b4d4695c3a8ef8a2239ed4ee1ab6b9809a28b6dd797d2ffbc2b9aa99d`
- manifest `agm_c18196a32fbcf82463af3d4af80a91ba2a4a9c8fc20fbdbe5c3f7ac49f095e20`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 63 |
| nested_asar_containers | 0 |
| text_bytes_read | 908985 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 60 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 111906 |
| findings | 1398 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 683 | 1479 |
| semantic | 79036 | 63265 |

Node kinds: `javascript-module`=604, `javascript-asset`=60, `endpoint`=12, `artifact`=4, `storage`=1, `electron-main`=1, `package`=1

Relation kinds: `reads`=16239, `aliases`=11361, `influences`=9094, `defines`=7842, `captures`=6840, `reads-property`=5171, `awaits`=2025, `argument-to-parameter`=1187, `calls`=1059, `returns-to-call`=924, `writes-property`=803, `writes`=321, `creates-promise`=82, `coerces`=75, `spreads`=38, `registers-listener`=27, `supplies-request-field`=23, `schedules-timer`=22, `consumed-by`=18, `reads-environment`=17

## Extracted properties

- **artifact:file_occurrence.path** (3): `js/package.json`, `js/tsconfig.json`, `js/package-lock.json`
- **artifact:path** (3): `js/package.json`, `js/tsconfig.json`, `js/package-lock.json`
- **electron-main:candidate_path** (1): `js/dist/index.js`
- **electron-main:declared_path** (1): `dist/index.js`
- **javascript-asset:file_occurrence.path** (60): `js/src/cli.ts`, `js/src/args.ts`, `js/src/fonts.ts`, `js/src/geoip.ts`, `js/src/index.ts`, `js/src/proxy.ts`, `js/src/types.ts`, `js/src/config.ts`, `js/src/license.ts`, `js/tests/setup.ts`, `js/src/download.ts`, `js/src/widevine.ts` (+48 more)
- **javascript-asset:path** (60): `js/src/cli.ts`, `js/src/args.ts`, `js/src/fonts.ts`, `js/src/geoip.ts`, `js/src/index.ts`, `js/src/proxy.ts`, `js/src/types.ts`, `js/src/config.ts`, `js/src/license.ts`, `js/tests/setup.ts`, `js/src/download.ts`, `js/src/widevine.ts` (+48 more)
- **javascript-module:file_occurrence.path** (60): `js/src/cli.ts`, `js/src/args.ts`, `js/src/fonts.ts`, `js/src/geoip.ts`, `js/src/index.ts`, `js/src/proxy.ts`, `js/src/types.ts`, `js/src/config.ts`, `js/src/license.ts`, `js/tests/setup.ts`, `js/src/download.ts`, `js/src/widevine.ts` (+48 more)
- **javascript-module:logical_module_key** (60): `js/src/cli.ts`, `js/src/args.ts`, `js/src/fonts.ts`, `js/src/geoip.ts`, `js/src/index.ts`, `js/src/proxy.ts`, `js/src/types.ts`, `js/src/config.ts`, `js/src/license.ts`, `js/tests/setup.ts`, `js/src/download.ts`, `js/src/widevine.ts` (+48 more)
- **javascript-module:module_path** (29): `js/src/cli.ts`, `js/src/args.ts`, `js/src/fonts.ts`, `js/src/geoip.ts`, `js/src/index.ts`, `js/src/proxy.ts`, `js/src/config.ts`, `js/src/license.ts`, `js/src/download.ts`, `js/src/widevine.ts`, `js/src/puppeteer.ts`, `js/vitest.config.ts` (+17 more)
- **javascript-module:path** (60): `js/src/cli.ts`, `js/src/args.ts`, `js/src/fonts.ts`, `js/src/geoip.ts`, `js/src/index.ts`, `js/src/proxy.ts`, `js/src/types.ts`, `js/src/config.ts`, `js/src/license.ts`, `js/tests/setup.ts`, `js/src/download.ts`, `js/src/widevine.ts` (+48 more)
- **package:path** (1): `js/package.json`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
