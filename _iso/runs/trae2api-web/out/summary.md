# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_77fb78e445682745ba5f5c0b28fbf7b12582aa5c7851a33ff24c60ebedab36e5` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\trae2api-web\src` |
| facts size | 0.0 MB |

## Integrity

- root sha256 `cb97fa05ef51d7df3cea877b1b48785e56d7a51fbce74cd0246f002fc697979a`
- manifest `agm_8fef5259750867f4f528d8b26de46c86c4129d1cb3f4d0f03025ae85f3d19783`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 2 |
| nested_asar_containers | 0 |
| text_bytes_read | 20453 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 0 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 0 |
| findings | 1 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 4 | 3 |
| semantic | 1 | 0 |

Node kinds: `artifact`=3, `unknown`=1

## Extracted properties

- **artifact:file_occurrence.path** (2): `config.example.json`, `internal/server/admin.html`
- **artifact:path** (2): `config.example.json`, `internal/server/admin.html`
- **unknown:path** (1): `internal/server/admin.html`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
- internal/server/admin.html has 1 inline JavaScript body starting at line 149 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
