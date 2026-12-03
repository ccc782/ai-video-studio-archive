"""Find out what the "Send Code" control actually is, and whether a click lands.

Diagnostic only: no code entry, no password, no Sign Up. It reports
  1. the DOM node that owns the "Send Code" label (tag, role, parent chain)
  2. every network request the click causes
  3. whether the page changes after the click
so a silent no-op is attributable instead of guessed.
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

from trae_mail import TraeMail

URL = "https://www.trae.ai/sign-up"

INSPECT_JS = """
() => {
  const out = {nodes: [], chain: [], found: null};
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  let hits = [];
  while (walker.nextNode()) {
    const el = walker.currentNode;
    const t = (el.innerText || '').trim();
    if (t === 'Send Code' && el.children.length === 0) hits.push(el);
  }
  const rect = el => {
    const r = el.getBoundingClientRect();
    return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)};
  };
  for (const el of hits) {
    out.nodes.push({
      tag: el.tagName.toLowerCase(),
      cls: (el.className || '').toString().slice(0, 120),
      role: el.getAttribute('role') || '',
      tabindex: el.getAttribute('tabindex'),
      disabled: el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true',
      box: rect(el),
      text: el.innerText.trim(),
    });
    let cur = el, chain = [];
    for (let i = 0; i < 6 && cur; i++) {
      chain.push({
        tag: cur.tagName.toLowerCase(),
        cls: (cur.className || '').toString().slice(0, 100),
        role: (cur.getAttribute && cur.getAttribute('role')) || '',
        onclick: !!(cur.onclick) || !!(cur.getAttribute && cur.getAttribute('onclick')),
      });
      cur = cur.parentElement;
    }
    out.chain.push(chain);
  }
  // the container that holds the verification input, to see the intended button
  const inp = document.querySelector('input[placeholder*="Verification"], input[placeholder*="code" i]');
  if (inp) {
    let p = inp.parentElement, box = [];
    for (let i = 0; i < 4 && p; i++) {
      box.push({
        tag: p.tagName.toLowerCase(),
        cls: (p.className || '').toString().slice(0, 120),
        buttons: Array.from(p.querySelectorAll('button')).map(b => (b.innerText || '').trim()).slice(0, 5),
        html: p.innerHTML.slice(0, 300),
      });
      p = p.parentElement;
    }
    out.inputParents = box;
  }
  return out;
}
"""


def main():
    mail = TraeMail()
    address = mail.new_address()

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

        net = []
        page.on("request", lambda r: net.append(("REQ", r.method, r.url)))
        page.on("response", lambda r: net.append(("RES", str(r.status), r.url)))
        console = []
        page.on("console", lambda m: console.append(f"{m.type}: {m.text[:160]}"))

        page.goto(URL, wait_until="domcontentloaded", timeout=45000)
        page.wait_for_timeout(3500)

        info = page.evaluate(INSPECT_JS)
        print("== 'Send Code' 节点 ==")
        print(json.dumps(info["nodes"], ensure_ascii=False, indent=2))
        print("\n== 父级链 ==")
        for i, chain in enumerate(info["chain"]):
            print(f"  hit {i}:")
            for level, node in enumerate(chain):
                print(f"    {'>'*level} {node['tag']:<10} role={node['role']:<8} onclick={node['onclick']}  {node['cls'][:60]}")
        if info.get("inputParents"):
            print("\n== 验证码输入框的父容器 ==")
            for lvl, par in enumerate(info["inputParents"]):
                print(f"  L{lvl} {par['tag']} cls={par['cls'][:70]}")
                print(f"      buttons={par['buttons']}")
                print(f"      html={par['html'][:220]}")

        # fill the email so the button becomes actionable, without submitting
        box = page.locator('input[type="email"]').first
        box.fill(address)
        print(f"\n[*] filled email = {address}")
        box.press("Tab")
        page.wait_for_timeout(600)

        before = page.inner_text("body")[:300]
        mark = len(net)
        print("\n[*] clicking the first hit node via JS dispatch ...")
        page.evaluate("""() => {
            const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
            while (w.nextNode()) {
                const el = w.currentNode;
                if ((el.innerText||'').trim() === 'Send Code' && el.children.length === 0) {
                    el.click();
                    return true;
                }
            }
            return false;
        }""")
        page.wait_for_timeout(4000)

        after = page.inner_text("body")[:300]
        print(f"[*] body changed: {before != after}")
        if before != after:
            print("    --- after ---")
            print("    " + after.replace("\n", " | ")[:280])

        print(f"\n[*] network caused by the click ({len(net)-mark} events) ...")
        for kind, a, url in net[mark:][:25]:
            print(f"    {kind:4s} {a:5s} {url[:130]}")

        if console:
            print(f"\n[*] console ({len(console)}):")
            for c in console[-10:]:
                print("   ", c)

        print("\n[*] 再试：用 element_from_text 定位真实可点击祖先")
        try:
            loc = page.get_by_text("Send Code", exact=True)
            n = loc.count()
            print(f"    get_by_text(exact) count = {n}")
            for i in range(min(n, 3)):
                el = loc.nth(i)
                print(f"    #{i} tag={el.evaluate('e => e.tagName.toLowerCase()')} "
                      f"box={el.bounding_box()}")
        except Exception as exc:
            print(f"    err {type(exc).__name__}")

        page.screenshot(path="probe_sendcode2.png")
        context.close()
        browser.close()


if __name__ == "__main__":
    sys.exit(main())