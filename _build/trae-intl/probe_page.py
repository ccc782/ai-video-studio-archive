"""Read-only probe of the sign-up page: no filling, no clicking, no submission.

Answers one question — do the selectors the adapter uses still match what the
page actually renders? Prints every input and button it can see, so a page change
shows up here instead of inside a failed registration.
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://www.trae.ai/sign-up"
SHOT = "probe_signup.png"

PROBE_JS = """
() => {
  const vis = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const txt = el => (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
  const inputs = Array.from(document.querySelectorAll('input, textarea, select')).map(el => ({
    tag: el.tagName.toLowerCase(),
    type: el.getAttribute('type') || '',
    name: el.getAttribute('name') || '',
    id: el.getAttribute('id') || '',
    placeholder: el.getAttribute('placeholder') || '',
    ariaLabel: el.getAttribute('aria-label') || '',
    role: el.getAttribute('role') || '',
    autocomplete: el.getAttribute('autocomplete') || '',
    visible: vis(el),
  }));
  const buttons = Array.from(document.querySelectorAll('button, [role="button"], a[href="#"]'))
    .map(el => ({ text: txt(el), type: el.getAttribute('type') || '', visible: vis(el) }))
    .filter(b => b.text);
  const iframes = Array.from(document.querySelectorAll('iframe')).map(f => ({
    src: (f.getAttribute('src') || '').slice(0, 160),
    visible: vis(f),
  }));
  const html = document.documentElement.outerHTML.toLowerCase();
  return {
    title: document.title,
    url: location.href,
    lang: document.documentElement.lang,
    inputs, buttons, iframes,
    hints: {
      recaptcha: html.includes('recaptcha'),
      turnstile: html.includes('turnstile'),
      hcaptcha: html.includes('hcaptcha'),
      cloudflare_challenge: html.includes('cf-challenge') || html.includes('__cf_chl'),
      password_field: !!document.querySelector('input[type=password]'),
    },
    bodyText: (document.body ? document.body.innerText : '').slice(0, 600),
  };
}
"""

print(f"[*] opening {URL}")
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
    errors = []
    page.on("console", lambda m: errors.append(f"{m.type}: {m.text[:120]}") if m.type == "error" else None)

    resp = page.goto(URL, wait_until="domcontentloaded", timeout=45000)
    print(f"[*] status={resp.status if resp else '?'} url={page.url}")
    page.wait_for_timeout(5000)

    data = page.evaluate(PROBE_JS)
    print(f"[*] final url : {data['url']}")
    print(f"[*] title     : {data['title']}")
    print(f"[*] lang      : {data['lang']}")
    print(f"[*] hints     : {json.dumps(data['hints'], ensure_ascii=False)}")

    print(f"\n== inputs ({len(data['inputs'])}) ==")
    for i in data["inputs"]:
        flag = "VIS" if i["visible"] else "   "
        print(f"  [{flag}] {i['tag']} type={i['type']:<10} name={i['name']:<18} "
              f"id={i['id']:<18} ph={i['placeholder'][:28]:<28} aria={i['ariaLabel'][:22]}")

    print(f"\n== buttons ({len(data['buttons'])}) ==")
    for b in data["buttons"][:30]:
        print(f"  [{'VIS' if b['visible'] else '   '}] {b['text'][:70]}")

    if data["iframes"]:
        print(f"\n== iframes ({len(data['iframes'])}) ==")
        for f in data["iframes"]:
            print(f"  [{'VIS' if f['visible'] else '   '}] {f['src']}")

    # exactly what the adapter looks for
    print("\n== adapter selectors ==")
    checks = {
        "email  role=textbox name=Email": 'role=textbox[name="Email"]',
        "email  input[type=email]": 'input[type="email"]',
        "code   role=textbox name=Verification code": 'role=textbox[name="Verification code"]',
        "pwd    input[type=password]": 'input[type="password"]',
        "send   text=Send Code": 'text=Send Code',
        "signup text=Sign Up": 'text=Sign Up',
    }
    for label, sel in checks.items():
        try:
            cnt = page.locator(sel).count()
            vis = page.locator(sel).first.is_visible() if cnt else False
            print(f"  {label:<44} count={cnt:<3} visible={vis}")
        except Exception as exc:
            print(f"  {label:<44} ERR {type(exc).__name__}")

    try:
        page.screenshot(path=SHOT, full_page=False)
        print(f"\n[*] screenshot -> {SHOT}")
    except Exception as exc:
        print(f"[!] screenshot failed: {exc}")

    print(f"\n[*] body text head:\n{data['bodyText'][:400]}")
    if errors:
        print(f"\n[*] console errors ({len(errors)}):")
        for e in errors[:8]:
            print("   ", e)

    context.close()
    browser.close()