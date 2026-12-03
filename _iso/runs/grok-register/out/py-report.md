# Python semantic layer

| metric | value |
|---|---|
| modules | 100 |
| LOC | 27187 |
| classes | 223 |
| functions | 1617 |
| internal edges | 310 |
| net calls | 19 |
| process spawns | 5 |
| db connects | 4 |
| file writes | 18 |
| parse failures | 0 |

## Third-party imports

`unittest`(105), `registration_flow`(45), `app_config`(28), `proxy_pool`(24), `storage`(20), `account_outputs`(18), `cpa_xai`(16), `mail_service`(15), `outlook_mailbox_pool`(14), `grok_register_ttk`(13), `registration_browser`(12), `fastapi`(12), `types`(11), `web`(11), `registration_parallel`(10), `curl_cffi`(9), `proxy_bridge`(9), `__future__`(9), `browser_runtime`(9), `cpa_export`(9), `proxy_protocols`(9), `filelock`(7), `DrissionPage`(6), `preflight`(5), `outlook_mail`(5), `proxy_protocol_runtime`(5), `registration_diagnostics`(4), `sso_risk`(4), `proxy_pool_v3`(4), `reauthentication`(4), `importlib`(3), `gc`(3), `pytest`(3), `reauth_jobs`(3), `select`(2), `socketserver`(2), `tkinter`(2), `ipaddress`(2), `tests`(2), `starlette`(2)

## External endpoints (literal)

- `http://127.0.0.1:`
- `http://127.0.0.1:%s`
- `http://127.0.0.1:3128`
- `http://127.0.0.1:32001`
- `http://127.0.0.1:32002`
- `http://127.0.0.1:32003`
- `http://127.0.0.1:32100`
- `http://127.0.0.1:32111`
- `http://127.0.0.1:32123`
- `http://127.0.0.1:56121/callback`
- `http://127.0.0.1:7890`
- `http://127.0.0.1:8001`
- `http://127.0.0.1:8002`
- `http://127.0.0.1:8003`
- `http://127.0.0.1:8011`
- `http://127.0.0.1:8012`
- `http://127.0.0.1:8080`
- `http://127.0.0.1:8080/?x=1`
- `http://127.0.0.1:8080/path`
- `http://127.0.0.1:8092`
- `http://127.0.0.1:8093`
- `http://127.0.0.1:8123`
- `http://127.0.0.1:8888`
- `http://127.0.0.1:8899`
- `http://cpa:9999`
- `http://environment:9000`
- `http://grok.example.com`
- `http://intentional:8080`
- `http://lease:pass@127.0.0.2:7890`
- `http://legacy:7890`
- `http://legacy:pass@127.0.0.1:7890`
- `http://local.test/list`
- `http://proxy-`
- `http://proxy.invalid:1`
- `http://proxy:8080`
- `http://secret:password@127.0.0.1:7890`
- `http://secret:password@127.0.0.1:8001`
- `http://stale-proxy:8080`
- `http://user-`
- `http://user:pass@127.0.0.1:7890`
- `http://user:proxy-secret@127.0.0.1:7890`
- `https://1.1.1.1/cdn-cgi/trace`
- `https://[2606:4700:4700::1111]/cdn-cgi/trace`
- `https://accounts.x.ai`
- `https://accounts.x.ai/`
- `https://accounts.x.ai/accept-tos`
- `https://accounts.x.ai/auth_mgmt.AuthManagement/SetTosAcceptedVersion`
- `https://accounts.x.ai/device`
- `https://accounts.x.ai/oauth2/device`
- `https://accounts.x.ai/sign-in`
- `https://accounts.x.ai/sign-up`
- `https://accounts.x.ai/sign-up?redirect=grok-com`
- `https://api.duckmail.sbs`
- `https://attacker.example`
- `https://auth.x.ai`
- `https://auth.x.ai/`
- `https://auth.x.ai/device`
- `https://auth.x.ai/oauth/token`
- `https://auth.x.ai/oauth2/token`
- `https://auth.x.ai/token`
- `https://cli-chat-proxy.grok.com/v1`
- `https://cpa.example:bad`
- `https://example.com`
- `https://example.com/`
- `https://example.invalid`
- `https://example.test`
- `https://example.test/list`
- `https://example.test/signup`
- `https://github.com/AaronL725/grok-register`
- `https://graph.microsoft.com/Mail.Read`
- `https://graph.microsoft.com/v1.0`
- `https://grok.com`
- `https://grok.com/`
- `https://grok.com/auth_mgmt.AuthManagement/UpdateUserFeatureControls`
- `https://grok.com/rest/auth/set-birth-date`
- `https://grok.example.com`
- `https://grok.example.com/admin/api`
- `https://grok.example.com/admin/api/tokens`
- `https://grok.example.com/admin/api/tokens/add`
- `https://grok.example.com/api/admin/v1/accounts/web/import`
- `https://grok.example.com/api/admin/v1/auth/login`
- `https://grok.example.com/tokens`
- `https://grok.example.com/tokens/add`
- `https://ipinfo.io/json`
- `https://login.microsoftonline.com/common/oauth2/v2.0/token`
- `https://login.microsoftonline.com/consumers/oauth2/v2.0/token`
- `https://mail.example`
- `https://mail.example.test`
- `https://maliapi.215.im/v1`
- `https://outlook.office.com/IMAP.AccessAsUser.All`
- `https://remote.example/api?token=remote-secret`
- `https://temp-mail.example.com`
- `https://temp-mail.example.com/api/new_address`
- `https://temp-mail.ikun.day`
- `https://temp-mail.ikun.day/admin/new_address`
- `https://temp-mail.ikun.day/api/new_address`
- `https://v6.ipinfo.io/json`

## HTTP routes declared

| route | method | file:line |
|---|---|---|
| `/` | app.get | web/server.py:199 |
| `/api/accounts` | app.delete | web/server.py:541 |
| `/api/accounts` | app.get | web/server.py:497 |
| `/api/accounts/export` | app.post | web/server.py:577 |
| `/api/accounts/{account_id}` | app.delete | web/server.py:568 |
| `/api/accounts/{account_id}` | app.get | web/server.py:556 |
| `/api/config` | app.get | web/server.py:297 |
| `/api/config` | app.put | web/server.py:302 |
| `/api/health-check` | app.post | web/server.py:269 |
| `/api/jobs/history` | app.get | web/server.py:614 |
| `/api/jobs/history/{run_id}/attempts` | app.get | web/server.py:630 |
| `/api/jobs/history/{run_id}/attempts/{attempt_id}/screenshot` | app.get | web/server.py:647 |
| `/api/logs` | app.get | web/server.py:489 |
| `/api/mailboxes/outlook` | app.get | web/server.py:333 |
| `/api/mailboxes/outlook` | app.put | web/server.py:353 |
| `/api/mailboxes/outlook/test` | app.post | web/server.py:388 |
| `/api/proxy-pool/preflight` | app.post | web/server.py:460 |
| `/api/proxy-pool/reload` | app.post | web/server.py:419 |
| `/api/proxy-pool/status` | app.get | web/server.py:412 |
| `/api/proxy-pool/test` | app.post | web/server.py:439 |
| `/api/reauth/history` | app.get | web/server.py:721 |
| `/api/reauth/jobs/{job_id}` | app.get | web/server.py:734 |
| `/api/reauth/start` | app.post | web/server.py:672 |
| `/api/reauth/status` | app.get | web/server.py:704 |
| `/api/reauth/stop` | app.post | web/server.py:714 |
| `/api/start` | app.post | web/server.py:743 |
| `/api/stats` | app.get | web/server.py:605 |
| `/api/status` | app.get | web/server.py:484 |
| `/api/stop` | app.post | web/server.py:803 |
| `/assets/{asset_name}` | app.get | web/server.py:215 |
| `/health` | app.get | web/server.py:264 |
| `/outlook-mailbox.js` | app.get | web/server.py:238 |
| `/proxy-pool.css` | app.get | web/server.py:233 |
| `/proxy-pool.js` | app.get | web/server.py:228 |

## Config keys

`CHROME_PATH`, `DPE_REEXEC_DONE`, `GROK_REGISTER_CHROMIUM_DISABLE_DEV_SHM_USAGE`, `GROK_REGISTER_CHROMIUM_HEADLESS`, `GROK_REGISTER_CHROMIUM_NO_SANDBOX`, `GROK_REGISTER_CONFIG_FILE`, `GROK_REGISTER_DATA_DIR`, `GROK_REGISTER_OUTPUT_DIR`, `HTTPS_PROXY`, `HTTP_PROXY`, `LOCALAPPDATA`, `http_proxy`, `https_proxy`
