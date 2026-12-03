"""Click "Send Code" the way a human does: real mouse, real coordinates.

The control is a div inside the code-input container with no onclick attribute;
the handler rides React's synthetic event system, so JS el.click() is a no-op.
A genuine mouse press at the element's centre is required. This also captures the
signed request the click produces, which is what a protocol-first implementation
would need.
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

from trae_mail import TraeMail

URL = "https://www.trae.ai/sign-up"
PROVIDER = __import__("os").getenv("PROBE_PROVIDER", "disposable")


def main():
    mail = TraeMail(provider=PROVIDER)
    address = mail.new_address()
    print(f"[*] provider: {mail.provider}")
    print(f"[*] address : {address}")

    with sync_playwright() as p:
        launch = {
            "headless": True,
            "args": ["--disable-blink-features=AutomationControlled",
                     "--no-first-run", "--no-default-browser-check"],
            "ignore_default_args": ["--enable-automation"],
        }
        try:
            browser = p.chromium.launch(channel="chrome", **launch)
        except Exception:
            browser = p.chromium.launch(**launch)
        context = browser.new_context(locale="en-US", timezone_id="Europe/Istanbul",
                                      no_viewport=True)
        page = context.new_page()

        api = []
        page.on("request", lambda r: api.append({
            "method": r.method, "url": r.url,
            "post": (r.post_data or "")[:400],
            "ctype": r.headers.get("content-type", ""),
        }) if "trae.ai" in r.url and "/static/" not in r.url and "traecdn" not in r.url else None)

        page.goto(URL, wait_until="domcontentloaded", timeout=45000)
        page.wait_for_timeout(4000)

        box = page.locator('input[type="email"]').first
        box.click()
        box.fill("")
        for ch in address:
            box.type(ch, delay=45)
        print(f"[*] typed: {box.input_value()!r}")
        box.press("Tab")
        page.wait_for_timeout(800)

        target = page.locator(".right-part.send-code").first
        bb = target.bounding_box()
        print(f"[*] Send Code box: {bb}")
        if not bb:
            print("[!] not visible")
            return 2
        cx, cy = bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2

        mark = len(api)
        print(f"[*] mouse move -> ({cx:.0f},{cy:.0f}), click")
        page.mouse.move(cx - 60, cy - 30)
        page.wait_for_timeout(120)
        page.mouse.move(cx, cy, steps=8)
        page.wait_for_timeout(150)
        page.mouse.down()
        page.wait_for_timeout(90)
        page.mouse.up()
        print("[*] clicked, waiting 6s")
        page.wait_for_timeout(6000)

        caused = api[mark:]
        print(f"\n[*] API calls caused by click ({len(caused)}):")
        for c in caused[:15]:
            print(f"    {c['method']} {c['url'][:120]}")
            if c["post"]:
                print(f"         body: {c['post'][:260]}")
            if c["ctype"]:
                print(f"         ctype: {c['ctype']}")

        txt = page.inner_text("body")
        print(f"\n[*] page says:")
        for line in txt.split("\n")[:14]:
            if line.strip():
                print(f"    {line.strip()[:100]}")

        since = time.time() - 20
        print("\n[*] polling mailbox 180s ...")
        t0 = time.time()
        code = mail.wait_for_code(address, since_ts=since, timeout=180, interval=6)
        print(f"\n[*] code: {code!r}  after {time.time()-t0:.0f}s")
        print("[PASS] 真实鼠标点击生效，验证码到手" if code else "[FAIL] 仍无码")

        page.screenshot(path="probe_sendcode3.png")
        context.close()
        browser.close()
        return 0 if code else 1


if __name__ == "__main__":
    sys.exit(main())