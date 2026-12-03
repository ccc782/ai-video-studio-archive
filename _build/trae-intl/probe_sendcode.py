"""Click Send Code only. No code entry, no password, no Sign Up.

Settles the two assumptions that a full registration would otherwise test at the
cost of an account:
  1. does the site accept a `+` tagged address at all
  2. does a real verification mail from the target site pass the sender filter and
     yield a code
"""
import sys
import time

from playwright.sync_api import sync_playwright

from core.pilot import human_type, smart_click
from trae_mail import TraeMail

URL = "https://www.trae.ai/sign-up"

mail = TraeMail()
address = mail.new_address()
print(f"[*] from    : housings628+tag@gmail.com style")
print(f"[*] address : {address}")


def first_visible(page, selectors, timeout=15000):
    for sel in selectors:
        try:
            loc = page.locator(sel).first
            if loc.count() > 0:
                loc.wait_for(state="visible", timeout=timeout // max(1, len(selectors)))
                return loc
        except Exception:
            continue
    return None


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
    context = browser.new_context(locale="en-US", timezone_id="Europe/Istanbul", no_viewport=True)
    page = context.new_page()

    responses = []
    page.on("response", lambda r: responses.append((r.status, r.url)) if any(
        k in r.url for k in ("signup", "sign-up", "code", "email", "send")) else None)

    page.goto(URL, wait_until="domcontentloaded", timeout=45000)
    page.wait_for_timeout(3500)

    email_box = first_visible(page, ['role=textbox[name="Email"]', 'input[type="email"]'])
    if not email_box:
        print("[!] email box missing")
        sys.exit(2)
    human_type(page, email_box, address)
    print(f"[*] typed email, field value = {email_box.input_value()!r}")

    # the site may gate Send Code on an email blur/validation
    email_box.press("Tab")
    page.wait_for_timeout(800)

    send = page.get_by_text("Send Code")
    print(f"[*] Send Code count = {send.count()}")
    since = time.time()
    ok = smart_click(page, send.first, timeout=15000)
    print(f"[*] Send Code clicked = {ok}")
    if not ok:
        print("[!] could not click Send Code")
        sys.exit(3)

    page.wait_for_timeout(2500)
    print("\n[*] network calls around the click:")
    for status, url in responses[-8:]:
        print(f"    {status}  {url[:130]}")

    print(f"\n[*] polling mailbox up to 150s ...")
    t0 = time.time()
    code = mail.wait_for_code(address, since_ts=since, timeout=150, interval=6)
    elapsed = time.time() - t0
    print(f"\n[*] result: {code!r} after {elapsed:.0f}s")

    if code:
        print("[PASS] 站点接受 + 别名，且真验证码被提取")
        print(f"       验证码 {code}（未使用，未提交）")
    else:
        body = page.inner_text("body")[:400]
        print("[FAIL] 没取到码")
        print(f"       页面文案: {body}")
        print("       可能原因：站点拒绝 + 别名 / 邮件被拦 / 送达慢于 150s")

    page.screenshot(path="probe_sendcode.png")
    context.close()
    browser.close()