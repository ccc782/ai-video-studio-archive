# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_d52f488c1fe0b82a39a509d40aeadc3e5e3a915383e93f2e3018cf295a23488a` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\RegisterHub\src` |
| facts size | 0.0 MB |

## Integrity

- root sha256 `feff8169be8ba18984a885cd6a7e2c0a36bd7b6e26fff27ed21b1b7050eab6e7`
- manifest `agm_ac1e5da72dba2201969707b8a1d5d3a74c35055e3ef16e836c1c886d0724606a`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 1 |
| nested_asar_containers | 0 |
| text_bytes_read | 358 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 0 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 0 |
| findings | 0 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 2 | 1 |
| semantic | 1 | 0 |

Node kinds: `artifact`=2

## Extracted properties

- **artifact:file_occurrence.path** (1): `config.example.json`
- **artifact:path** (1): `config.example.json`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
