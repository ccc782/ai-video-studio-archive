"""Batch driver for the Trae international sign-up adapter.

RegisterHub's StandardRunner launches one browser and one context for the whole
run; a per-account exit IP needs a context per account, so this driver creates
one context per identity (Playwright supports a proxy at context level) and lets
the adapter stay framework-shaped.

Usage
  python run_trae_intl.py --count 5
  python run_trae_intl.py --count 3 --proxy-file proxies.txt --headless
  python run_trae_intl.py --roster people.csv     # CSV with columns email,name
"""
import argparse
import csv
import json
import os
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

from core.stealth import apply_stealth_to_context
from sites import discover_adapters
import geo

# Trae's sign-up page carries no Turnstile or slider, so JS-side masks are pure
# liability here: an overridden getter is the first thing a probe reads. The
# process-level flags below do the real work; STEALTH_JS=1 re-enables injection
# for a target that actually challenges the browser.
STEALTH_JS = os.getenv("STEALTH_JS", "0") in ("1", "true", "yes")


def load_proxies(path):
    if not path or not os.path.exists(path):
        return [os.getenv("PROXY", "").strip()] or [""]
    with open(path, "r", encoding="utf-8") as fh:
        items = [ln.strip() for ln in fh if ln.strip() and not ln.startswith("#")]
    return items or [""]


def load_roster(path):
    """Roster supplies an employee label only; addresses must stay disposable."""
    rows = []
    if path and os.path.exists(path):
        with open(path, "r", encoding="utf-8-sig", newline="") as fh:
            for row in csv.DictReader(fh):
                rows.append({k.strip().lower(): (v or "").strip() for k, v in row.items()})
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--count", type=int, default=1)
    ap.add_argument("--adapter", default="trae_intl")
    ap.add_argument("--proxy-file", default=os.getenv("PROXY_FILE"))
    ap.add_argument("--roster", default=None)
    ap.add_argument("--headless", action="store_true",
                    default=os.getenv("HEADLESS", "0") in ("1", "true", "yes"))
    ap.add_argument("--out", default="results")
    args = ap.parse_args()

    adapters = discover_adapters()
    if args.adapter not in adapters:
        raise SystemExit(f"adapter '{args.adapter}' not found; discovered: {sorted(adapters)}")
    adapter_cls = adapters[args.adapter]
    if not hasattr(adapter_cls, "prepare_identity"):
        raise SystemExit(f"{args.adapter} does not implement prepare_identity")

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    ok_path = out_dir / "accounts.txt"
    jsonl_path = out_dir / "accounts.jsonl"
    fail_path = out_dir / "failed.txt"

    proxies = load_proxies(args.proxy_file)
    roster = load_roster(args.roster)
    total = len(roster) or args.count

    success = 0
    with sync_playwright() as p:
        launch_kwargs = {
            "headless": args.headless,
            "args": ["--disable-blink-features=AutomationControlled",
                     "--no-first-run", "--no-default-browser-check",
                     "--start-maximized"],
            "ignore_default_args": ["--enable-automation"],
        }
        channel = os.getenv("CHROME_CHANNEL", "chrome").strip()
        if channel:
            try:
                browser = p.chromium.launch(channel=channel, **launch_kwargs)
            except Exception:
                print(f"[!] channel={channel} unavailable, falling back to bundled chromium")
                browser = p.chromium.launch(**launch_kwargs)
        else:
            browser = p.chromium.launch(**launch_kwargs)

        for i in range(total):
            proxy = proxies[i % len(proxies)]
            info = geo.detect(proxy)
            label = (roster[i].get("name") or roster[i].get("email") or f"slot{i+1}") if roster else f"slot{i+1}"
            print(f"\n=== [{i+1}/{total}] {label}  proxy={proxy or 'direct'}  "
                  f"exit={info.get('ip')}  {info.get('country')}/{info.get('timezone')}  "
                  f"locale={info.get('locale')}  ({info.get('source')}) ===")
            if not info.get("consistent"):
                print("    [!] geo lookup did not confirm the exit IP; the fingerprint may contradict it")

            ctx_kwargs = {
                "locale": info["locale"],
                "timezone_id": info["timezone"],
                "geolocation": {"latitude": info["lat"], "longitude": info["lon"]},
                "permissions": ["geolocation"],
                "extra_http_headers": {"Accept-Language": info["accept_language"]},
                "no_viewport": True,
            }
            if proxy:
                ctx_kwargs["proxy"] = {"server": proxy}

            context = browser.new_context(**ctx_kwargs)
            if STEALTH_JS:
                apply_stealth_to_context(context)
            page = context.new_page()
            cfg = {"proxy": proxy, "geo": info, "label": label}
            started = time.time()
            try:
                adapter = adapter_cls(page, context, cfg)
                ok = adapter.run() if hasattr(adapter, "run") else False
                elapsed = round(time.time() - started, 1)
                account = getattr(adapter, "account_data", {}) or {}
                if ok and account.get("jwt_token"):
                    line = f"{account.get('email','')}----{account.get('password','')}----{account.get('jwt_token','')}\n"
                    with open(ok_path, "a", encoding="utf-8") as fh:
                        fh.write(line)
                    with open(jsonl_path, "a", encoding="utf-8") as fh:
                        fh.write(json.dumps(account, ensure_ascii=False) + "\n")
                    success += 1
                    print(f"    OK in {elapsed}s")
                else:
                    with open(fail_path, "a", encoding="utf-8") as fh:
                        fh.write(f"{time.strftime('%FT%T')}\t{label}\t{proxy}\tno jwt\t{elapsed}s\n")
                    print(f"    FAIL in {elapsed}s")
            except Exception as exc:
                elapsed = round(time.time() - started, 1)
                with open(fail_path, "a", encoding="utf-8") as fh:
                    fh.write(f"{time.strftime('%FT%T')}\t{label}\t{proxy}\t{type(exc).__name__}: {exc}\t{elapsed}s\n")
                print(f"    ERROR {type(exc).__name__}: {exc}")
            finally:
                context.close()

        browser.close()

    print(f"\n=== done: {success}/{total} -> {ok_path}")


if __name__ == "__main__":
    main()