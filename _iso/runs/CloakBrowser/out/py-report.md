# Python semantic layer

| metric | value |
|---|---|
| modules | 68 |
| LOC | 23588 |
| classes | 164 |
| functions | 1468 |
| internal edges | 386 |
| net calls | 10 |
| process spawns | 7 |
| db connects | 0 |
| file writes | 2 |
| parse failures | 0 |

## Third-party imports

`cloakbrowser`(312), `pytest`(30), `unittest`(28), `playwright`(26), `__future__`(22), `cryptography`(8), `importlib`(6), `httpx`(6), `types`(5), `zipfile`(4), `aiohttp`(4), `stat`(2), `tarfile`(2), `ipaddress`(2), `crawlee`(2), `selenium`(2), `socketserver`(2), `lambda_handler`(2), `webbrowser`(1), `geoip2`(1), `contextvars`(1), `browser_use`(1), `crawl4ai`(1), `typing_extensions`(1), `langchain_core`(1), `scrapling`(1), `undetected_chromedriver`(1), `builtins`(1), `unicodedata`(1), `ast`(1), `errno`(1)

## External endpoints (literal)

- `http://0.0.0.0`
- `http://10.0.0.1`
- `http://10.0.0.5:8888`
- `http://100.64.0.1`
- `http://127.0.0.1`
- `http://127.0.0.1:`
- `http://127.0.0.1:8080`
- `http://127.0.0.1:8080/admin`
- `http://127.0.0.1:9242`
- `http://127.0.0.1:9243`
- `http://127.0.0.1:9245/json/version`
- `http://127.0.0.1:9555`
- `http://127.0.0.1:9555#fragment`
- `http://127.0.0.1:9555/`
- `http://127.0.0.1:9555/path`
- `http://127.0.0.1:9555?q=1`
- `http://127.0.0.2`
- `http://169.254.169.254`
- `http://169.254.169.254/latest/meta-data/`
- `http://169.254.169.254/latest/meta-data/iam/security-credentials/`
- `http://172.16.0.1`
- `http://192.168.1.1`
- `http://203.0.113.10:8080`
- `http://5.6.7.8:8080`
- `http://:@127.0.0.1:9555`
- `http://@127.0.0.1:9555`
- `http://PUBLIC_HOST:9555`
- `http://[::1]`
- `http://[::1]:8888`
- `http://[::ffff:127.0.0.1]`
- `http://attacker.example`
- `http://attacker.example:9555`
- `http://ctx-proxy:8080`
- `http://example.com`
- `http://host:8080`
- `http://localhost`
- `http://localhost:8888`
- `http://other.test/b.html`
- `http://other.test/x.html`
- `http://p:8080`
- `http://proxy:8080`
- `http://site.test/mid.html`
- `http://site.test/w.html`
- `http://this-host-does-not-exist-cb-test.invalid`
- `http://user:pass%3D123@proxy:8080`
- `http://user:pass=123@proxy:8080`
- `http://user:pass@10.0.0.5:8888`
- `http://user:pass@host:port`
- `http://user:pass@proxy:8080`
- `http://user:pass@proxy:port`
- `http://user@127.0.0.1:9555`
- `http://www.w3.org/1999/xhtml`
- `http://x:1&geoip=true`
- `https://abrahamjuliot.github.io/creepjs/`
- `https://api.ipify.org`
- `https://attacker.example`
- `https://bot-detector.rebrowser.net/`
- `https://bot.incolumitas.com`
- `https://bot.sannysoft.com`
- `https://checkip.amazonaws.com`
- `https://cloakbrowser.dev`
- `https://cloakbrowser.dev/#claim=`
- `https://cloakbrowser.dev/api/download/version`
- `https://cloakbrowser.dev/api/license/free/claim`
- `https://cloakbrowser.dev/api/license/session/count`
- `https://cloakbrowser.dev/api/license/validate`
- `https://demo.fingerprint.com/web-scraping`
- `https://deviceandbrowserinfo.com/are_you_a_bot`
- `https://deviceandbrowserinfo.com/are_you_a_bot_interactions`
- `https://example.com`
- `https://example.com/download`
- `https://example.com/path?q=1`
- `https://fingerprint-scan.com/`
- `https://github.com/CloakHQ/CloakBrowser`
- `https://github.com/CloakHQ/cloakbrowser#font-setup-on-linux`
- `https://github.com/CloakHQ/cloakbrowser/issues`
- `https://github.com/P3TERX/GeoLite.mmdb/raw/download/GeoLite2-City.mmdb`
- `https://httpbin.org/html`
- `https://httpbin.org/ip`
- `https://ifconfig.me/ip`
- `https://localhost`
- `https://protected-site.com`
- `https://pypi.org/pypi/cloakbrowser/json`
- `https://recaptcha-demo.appspot.com/recaptcha-v3-request-scores.php`
- `https://the-internet.herokuapp.com/checkboxes`
- `https://the-internet.herokuapp.com/drag_and_drop`
- `https://the-internet.herokuapp.com/dropdown`
- `https://update.googleapis.com/service/update2/json`
- `https://www.browserscan.net/bot-detection`
- `https://www.google.com`
- `https://www.wikipedia.org`
- `https://x/crx`

## HTTP routes declared

| route | method | file:line |
|---|---|---|
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_extension_loading.py:7 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:19 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:33 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:34 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:47 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:49 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:64 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_sleep_pump.py:76 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:80 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:95 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:107 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:109 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:123 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:127 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:138 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:142 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:151 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:160 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:164 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:174 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:177 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:190 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:191 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:205 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:208 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:229 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:236 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:244 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:252 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:263 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:269 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:280 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:300 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:322 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:334 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:337 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:349 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:374 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:374 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:392 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_persistent_context.py:396 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:408 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:428 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_proxy.py:443 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:445 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_proxy.py:455 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:463 |
| `cloakbrowser.browser.ensure_binary` | patch | tests/test_launch_context.py:479 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:20 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:35 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:48 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:108 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:124 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:139 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:152 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:165 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:178 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:192 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:209 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:230 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:245 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:264 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:281 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:301 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:323 |
| `cloakbrowser.browser.launch` | patch | tests/test_launch_context.py:338 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:375 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:393 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:409 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:429 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:446 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:464 |
| `cloakbrowser.browser.launch_async` | patch | tests/test_launch_context.py:480 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:34 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:50 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:65 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:81 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:96 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:128 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:141 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:175 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:191 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:206 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:237 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_launch_context.py:243 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:253 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:335 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:350 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:375 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_persistent_context.py:397 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_proxy.py:444 |
| `cloakbrowser.browser.maybe_resolve_geoip` | patch | tests/test_proxy.py:456 |
| `cloakbrowser.browser.persistent_seed_args` | patch | tests/test_proxy.py:457 |
| `cloakbrowser.browser.seed_widevine_hint` | patch | tests/test_persistent_context.py:336 |
| `cloakbrowser.browser.seed_widevine_hint` | patch | tests/test_persistent_context.py:351 |
| `cloakbrowser.download._maybe_trigger_update_check` | patch | tests/test_update.py:199 |
| `cloakbrowser.download._maybe_trigger_update_check` | patch | tests/test_update.py:207 |
| `cloakbrowser.download._maybe_trigger_update_check` | patch | tests/test_update.py:249 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:56 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:64 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:78 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:90 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:96 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:104 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:111 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:119 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:125 |
| `cloakbrowser.geoip.resolve_proxy_geo_with_ip` | patch | tests/test_proxy.py:131 |
| `os.path.exists` | patch | tests/test_cloakserve.py:177 |
| `os.path.exists` | patch | tests/test_cloakserve.py:181 |
| `playwright.sync_api.sync_playwright` | patch | tests/test_extension_loading.py:8 |
| `playwright.sync_api.sync_playwright` | patch | tests/test_sleep_pump.py:77 |
| `subprocess.Popen` | patch | tests/test_cloakserve.py:656 |

## Config keys

`CLOAKBROWSER_AUTO_UPDATE`, `CLOAKBROWSER_BINARY_PATH`, `CLOAKBROWSER_CACHE_DIR`, `CLOAKBROWSER_LICENSE_KEY`, `CLOAKBROWSER_RELEASE_CHANNEL`, `CLOAKBROWSER_SUPPRESS_FONT_WARNING`, `CLOAKBROWSER_TEST_PROXY`, `CLOAKBROWSER_VERSION`, `CLOAKBROWSER_WIDEVINE`, `CLOAKBROWSER_WIDEVINE_CDM`, `DISPLAY`, `HOME`, `WAYLAND_DISPLAY`
