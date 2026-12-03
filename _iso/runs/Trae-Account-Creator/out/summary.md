# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_0a48b033d935aaeb3d2c3e38848e513a25cb6a4689c8f3976b6e0d678728d30a` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\Trae-Account-Creator\src` |
| facts size | 0.0 MB |

## Integrity

- root sha256 `6ad8fc9301931634443b79fd009a736fc8962deef1da6725338c7a01514c8742`
- manifest `agm_cee99eaf663962dbfc9e88b7d2ef93664544d68f255abc2ed602acc952d3d1fd`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 0 |
| nested_asar_containers | 0 |
| text_bytes_read | 0 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 0 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 0 |
| findings | 0 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 1 | 0 |
| semantic | 1 | 0 |

Node kinds: `artifact`=1

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
