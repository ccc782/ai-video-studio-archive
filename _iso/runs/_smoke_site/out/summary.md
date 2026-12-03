# REA digest - src

| field | value |
|---|---|
| evidence_id | `ev_3ad384d87c2f6e99ca51eb31240a6a6db484d82e9768f7349e5ef4ce19af7eca` |
| provider | REA JavaScript application analyzer (`rea-javascript-application`) |
| operation | analyze_javascript_application |
| authority / confidence | shipped-artifact / derived |
| subject | `C:\AI Video Studio工程参考\_iso\runs\_smoke_site\src` |
| facts size | 14.5 MB |

## Integrity

- root sha256 `1fce98cbf2f54f2625f87f7d54daed33e78030bc09ca0d4379b855617054ad88`
- manifest `agm_5c7a353415a122d1c28a5de7206e3eaefdde777374392f51a0e57f8dc5bc3996`
- integrity contradictions: **0**

## Scale

| statistic | value |
|---|---|
| relevant_files | 19 |
| nested_asar_containers | 0 |
| text_bytes_read | 186866 |
| invalid_utf8_files | 0 |
| parsed_javascript_files | 7 |
| skipped_javascript_files | 0 |
| visited_ast_nodes | 11595 |
| findings | 32 |
| modules | 0 |
| parse_failures | 0 |

| graph | nodes | edges/relations |
|---|---|---|
| application | 53 | 79 |
| semantic | 8095 | 7569 |

Node kinds: `javascript-module`=17, `artifact`=13, `electron-renderer`=11, `javascript-asset`=7, `unknown`=4, `storage`=1

Relation kinds: `reads`=1896, `influences`=1390, `defines`=1132, `captures`=998, `reads-property`=682, `aliases`=535, `writes-property`=425, `writes`=179, `calls`=139, `returns-to-call`=87, `argument-to-parameter`=77, `coerces`=17, `schedules-timer`=8, `cancels-timer`=2, `destructures`=2

## Extracted properties

- **artifact:file_occurrence.path** (12): `404.html`, `index.html`, `about/index.html`, `games/index.html`, `stars/index.html`, `contact/index.html`, `privacy/index.html`, `games/2048/index.html`, `games/snake/index.html`, `games/tetris/index.html`, `games/breakout/index.html`, `games/minesweeper/index.html`
- **artifact:path** (12): `404.html`, `index.html`, `about/index.html`, `games/index.html`, `stars/index.html`, `contact/index.html`, `privacy/index.html`, `games/2048/index.html`, `games/snake/index.html`, `games/tetris/index.html`, `games/breakout/index.html`, `games/minesweeper/index.html`
- **electron-renderer:declared_path** (11): `404.html`, `index.html`, `about/index.html`, `games/index.html`, `stars/index.html`, `contact/index.html`, `privacy/index.html`, `games/snake/index.html`, `games/tetris/index.html`, `games/breakout/index.html`, `games/minesweeper/index.html`
- **electron-renderer:resolved_path** (11): `404.html`, `index.html`, `about/index.html`, `games/index.html`, `stars/index.html`, `contact/index.html`, `privacy/index.html`, `games/snake/index.html`, `games/tetris/index.html`, `games/breakout/index.html`, `games/minesweeper/index.html`
- **javascript-asset:file_occurrence.path** (7): `assets/site.js`, `games/touch.js`, `games/tetris/stats.js`, `games/snake/js/init.js`, `games/snake/js/snake.js`, `games/minesweeper/game.js`, `games/breakout/breakout.js`
- **javascript-asset:path** (7): `assets/site.js`, `games/touch.js`, `games/tetris/stats.js`, `games/snake/js/init.js`, `games/snake/js/snake.js`, `games/minesweeper/game.js`, `games/breakout/breakout.js`
- **javascript-module:file_occurrence.path** (7): `assets/site.js`, `games/touch.js`, `games/tetris/stats.js`, `games/snake/js/init.js`, `games/snake/js/snake.js`, `games/minesweeper/game.js`, `games/breakout/breakout.js`
- **javascript-module:logical_module_key** (7): `assets/site.js`, `games/touch.js`, `games/tetris/stats.js`, `games/snake/js/init.js`, `games/snake/js/snake.js`, `games/minesweeper/game.js`, `games/breakout/breakout.js`
- **javascript-module:path** (7): `assets/site.js`, `games/touch.js`, `games/tetris/stats.js`, `games/snake/js/init.js`, `games/snake/js/snake.js`, `games/minesweeper/game.js`, `games/breakout/breakout.js`
- **unknown:path** (4): `games/2048/index.html`, `games/snake/index.html`, `games/tetris/index.html`, `games/breakout/index.html`

## Limitations (verbatim)

- CommonJS and ESM binding relationships were recovered from inert syntax and resolved only within the inventoried artifact container.
- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Static paths and relationships may remain unresolved when expressions are dynamic or obfuscated.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
- games/2048/index.html has 1 inline JavaScript body starting at line 139 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
- games/breakout/index.html has 1 inline JavaScript body starting at line 58 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
- games/snake/index.html has 2 inline JavaScript bodies starting at lines 73, 169 that were not analyzed; endpoints, storage, imports and other facts in them are absent from the evidence.
- games/tetris/index.html has 1 inline JavaScript body starting at line 52 that was not analyzed; endpoints, storage, imports and other facts in it are absent from the evidence.
