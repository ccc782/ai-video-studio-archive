# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_11000487b919c5afb61a8c83caa11338113aeea01846ad3667f1e5b3fa913cfc` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\trae2api-hub\src` |
| facts size | 28.9 MB |

## Integrity

- root sha256 `2076796fe94caba96a55a27d8f9b17895c4a56d36a48a9a1574a6fcb92ecfb77`
- manifest `agm_0b27f6fa4c1ab58e77020f4e805cf26cc23c99066b9c8ed3c8984613ce830386`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 11 |
| nested_asar_containers | 0 |
| text_bytes_read | 969584 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 5 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 21382 |
| findings | 55 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 66 | 69 |
| semantic | 16588 | 14853 |

Node kinds: `javascript-module`=45, `artifact`=7, `endpoint`=6, `javascript-asset`=5, `storage`=2, `unknown`=1

Relation kinds: `influences`=3709, `reads`=3399, `aliases`=1838, `reads-property`=1525, `defines`=1289, `captures`=1137, `argument-to-parameter`=603, `returns-to-call`=468, `calls`=451, `writes-property`=221, `awaits`=76, `writes`=46, `coerces`=42, `creates-promise`=11, `schedules-timer`=11, `parses`=9, `reads-config`=4, `returns-task`=3, `cancels-timer`=3, `overrides`=2

## Extracted properties

- **artifact:file_occurrence.path** (6): `i18n/en.json`, `dashboard.html`, `trae_catalog_cn.json`, `tools/aha_packet.json`, `trae_catalog_intl.json`, `pricing/trae_pricing.json`
- **artifact:path** (6): `i18n/en.json`, `dashboard.html`, `trae_catalog_cn.json`, `tools/aha_packet.json`, `trae_catalog_intl.json`, `pricing/trae_pricing.json`
- **javascript-asset:file_occurrence.path** (5): `dashboard-v3.js`, `dashboard-charts.js`, `test_issue_dashboard.js`, `test_oauth_dashboard.js`, `tools/trae_ui_agent.mjs`
- **javascript-asset:path** (5): `dashboard-v3.js`, `dashboard-charts.js`, `test_issue_dashboard.js`, `test_oauth_dashboard.js`, `tools/trae_ui_agent.mjs`
- **javascript-module:file_occurrence.path** (5): `dashboard-v3.js`, `dashboard-charts.js`, `test_issue_dashboard.js`, `test_oauth_dashboard.js`, `tools/trae_ui_agent.mjs`
- **javascript-module:logical_module_key** (5): `dashboard-v3.js`, `dashboard-charts.js`, `test_issue_dashboard.js`, `test_oauth_dashboard.js`, `tools/trae_ui_agent.mjs`
- **javascript-module:path** (5): `dashboard-v3.js`, `dashboard-charts.js`, `test_issue_dashboard.js`, `test_oauth_dashboard.js`, `tools/trae_ui_agent.mjs`
- **unknown:path** (1): `dashboard.html`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
- dashboard.html has 3 inline JavaScript bodies starting at lines 894, 1012, 4506 that were not analyzed; endpoints, storage, imports and other facts in them are absent from the evidence.
