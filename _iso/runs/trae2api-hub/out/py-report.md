# Python semantic layer

| metric | value |
|---|---|
| modules | 42 |
| LOC | 39260 |
| classes | 100 |
| functions | 1677 |
| internal edges | 87 |
| net calls | 24 |
| process spawns | 7 |
| db connects | 1 |
| file writes | 40 |
| parse failures | 0 |

## Third-party imports

`unittest`(22), `trae_client`(13), `trae_accounts`(11), `trae_proxy`(11), `trae_settings`(7), `trae_catalog`(6), `trae_tasks`(6), `fnmatch`(4), `trae_oauth`(4), `ctypes`(4), `trae_pricing`(4), `types`(3), `trae_fingerprint`(3), `winreg`(3), `importlib`(2), `trae_scheduler`(2), `test_issue_solo_groups`(2), `trae_stats`(2), `trae_qoder`(2), `ipaddress`(2), `trae_account_types`(2), `__future__`(2), `trae_activity`(2), `trae_admin`(2), `trae_cache`(2), `trae_probe`(2), `trae_routing`(2), `runpy`(1), `builtins`(1), `tarfile`(1), `trae_agents`(1), `trae_anthropic`(1), `Crypto`(1), `hmac`(1)

## External endpoints (literal)

- `http://%s/authorize`
- `http://%s:%d`
- `http://%s:%d/`
- `http://%s:%d/health`
- `http://%s:%d/v1`
- `http://%s:%s/`
- `http://%s:%s/?key=%s`
- `http://%s:%s/v1`
- `http://127.0.0.1:`
- `http://127.0.0.1:%d`
- `http://127.0.0.1:%d%s`
- `http://127.0.0.1:%d/`
- `http://127.0.0.1:%d/settings/model-context`
- `http://127.0.0.1:7890`
- `http://127.0.0.1:7890），不传则走环境变量。`
- `http://127.0.0.1:8791`
- `http://127.0.0.1:8791/health`
- `http://192.168.1.5:8790`
- `http://HOST/`
- `http://api.trae.cn`
- `http://example.com/cb`
- `http://example.com/health`
- `https://HOST/`
- `https://HOST/algo/api/v2/test`
- `https://HOST/algo/api/v2/test?Encode=1`
- `https://HOST/next`
- `https://OTHER_HOST/`
- `https://api.github.com/repos/%s/tarball/%s`
- `https://api.github.com/repos/shuishuipingan/trae2api-hub/releases/latest`
- `https://api.trae.ai`
- `https://api.trae.cn`
- `https://api.trae.cn/trae/api/v3/oauth/ExchangeToken`
- `https://api.trae.cn:8443`
- `https://api.trae.com.cn`
- `https://core-normal.trae.ai`
- `https://core-normal.traeapi.us`
- `https://coresg-normal.trae.ai`
- `https://evil.test`
- `https://evil.test/`
- `https://example.invalid`
- `https://example.invalid/fixture-private-marker`
- `https://example.test/callback`
- `https://example.test/cb`
- `https://fixture.invalid/`
- `https://gateway.qoder.com.cn`
- `https://grow-normal.trae.ai`
- `https://grow-normal.traeapi.us`
- `https://growsg-normal.trae.ai`
- `https://growsg-normal.trae.ai/cloudide/api/v3/trae/GetUserInfo`
- `https://openapi.qoder.com.cn`
- `https://openrouter.ai/api/v1/models`
- `https://tenant.invalid`
- `https://trae-api-cn.mchost.guru`
- `https://trae-api-cn.mchost.guru/api/agent/v3/llm_utils_chat`
- `https://trae-api-cn.mchost.guru/api/ide/v1/llm_raw_chat`
- `https://user:pass@example.com/cb`
- `https://www.`
- `https://www.trae.ai`
- `https://www.trae.ai/authorization`
- `https://www.trae.ai/authorization:`
- `https://www.trae.cn`
- `https://www.trae.cn/authorization`
- `https://www.trae.cn/authorization?`

## Config keys

`ACCOUNTS_DIR`, `API_KEY`, `APPDATA`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `DSH_HOME`, `HOST`, `PORT`, `PROCESSOR_ARCHITECTURE`, `QD_AFFINITY_BY_PREFIX`, `QD_AFFINITY_DEBUG`, `QD_AFFINITY_MAX_MSGS`, `QD_ANTHROPIC_THINKING`, `QD_AUTO_REALM`, `QD_QUEUE_MAX_ROUNDS`, `QD_QUEUE_WAIT_BUDGET_SECS`, `QD_QUEUE_WAIT_MAX_SECS`, `QD_SSE_HEARTBEAT`, `QD_STRUCTURED_TOOL_HISTORY`, `QD_TOOLCHOICE_NONE_DROPS_TOOLS`, `QD_TOOL_RESULT_KEEP`, `QD_TOOL_RESULT_KEEP_TAIL`, `QD_TOOL_RESULT_SCOPE`, `QODER_CN_DATA_DIR`, `QODER_CN_EMAIL`, `QODER_CN_MACHINE_ID`, `QODER_CN_NAME`, `QODER_CN_TOKEN`, `QODER_CN_UID`, `QODER_CN_UMID_CACHE`, `QODER_DESKTOP_IMPORT`, `QODER_DISABLE`, `SystemRoot`, `TRAE_AGENT_STATE`, `TRAE_AGENT_UI_FALLBACK`, `TRAE_ANTHROPIC_THINKING`, `TRAE_APPDATA`, `TRAE_BASE_URL`, `TRAE_DESKTOP_DIRS`, `TRAE_DEVICE_HEADERS`, `TRAE_DEVICE_ID`, `TRAE_FULL_PRICE_PROMPT_MIN`, `TRAE_INTL_PAID`, `TRAE_MACHINE_ID`, `TRAE_MAX_INFLIGHT`, `TRAE_MAX_PAYLOAD_BYTES`, `TRAE_MODEL_HEALTH`, `TRAE_PROXY`, `TRAE_PROXY_DEFAULT_REALM`, `TRAE_PROXY_KEY`, `TRAE_PROXY_USAGE_DIR`, `TRAE_PROXY_USAGE_LOG`, `TRAE_REFRESH_BACKOFF_BASE`, `TRAE_REFRESH_BACKOFF_MAX`, `TRAE_REFRESH_FAIL_COOLDOWN`, `TRAE_REFRESH_POLICY`, `TRAE_SYNC_DESKTOP`, `TRAE_UPDATE_DOCKER`, `TRAE_USER_HOME`, `TZ`, `USAGE_DIR`, `XDG_CONFIG_HOME`, `trae_proxy`
