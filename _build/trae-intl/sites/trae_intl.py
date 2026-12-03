"""Trae international sign-up adapter (www.trae.ai — the .cn build is a different site).

Flow, all evidence taken from the shipped flow in Trae-Account-Creator:
  open /sign-up → email → Send Code → IMAP code → code + password → Sign Up
  → page leaves /sign-up → GetUserToken response carries the JWT

Contract follows RegisterHub's BaseSiteAdapter, so `python main.py --run trae_intl`
works for a single account; run_trae_intl.py drives batches with a proxy per
account.
"""
import json
import os
import re
import time

from core.adapter import BaseSiteAdapter
from core.pilot import human_type, smart_click
from trae_mail import TraeMail, gen_password
import geo

JWT_RE = re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+")
TOKEN_URL_HINT = "GetUserToken"
ERROR_TEXTS = ("Verification code is expired or incorrect",
               "验证码已过期或不正确",
               "Verification code is incorrect")


class TraeIntlAdapter(BaseSiteAdapter):
    SIGNUP_URL = os.getenv("SIGNUP_URL", "https://www.trae.ai/sign-up").strip()
    USERINFO_URL = "https://ug-normal.trae.ai/cloudide/api/v3/trae/GetUserInfo"
    EMAIL_WAIT_S = int(os.getenv("EMAIL_WAIT_TIMEOUT_S", "180"))
    EMAIL_POLL_S = int(os.getenv("EMAIL_POLL_INTERVAL_S", "5"))
    NAV_TIMEOUT = int(os.getenv("NAVIGATION_TIMEOUT_MS", "20000"))
    CODE_ATTEMPTS = int(os.getenv("CODE_ATTEMPTS", "3"))
    KEY_DELAY_MS = int(os.getenv("TYPE_DELAY_MS", "80"))

    def __init__(self, page, context, config=None):
        super().__init__(page, context, config)
        self.mail = None
        self.address = None
        self.jwt = None
        self.cookies = []
        self.geo = (config or {}).get("geo") or {}

    # ---------- contract ----------

    def target_url(self):
        return self.SIGNUP_URL

    def run(self):
        """Mint the identity first so the exit IP is on record before any request,
        then drive the page. Skips BaseSiteAdapter's extra navigation: fill_form
        owns the page lifecycle because a rejected code restarts it."""
        identity = self.prepare_identity()
        if not self.fill_form(identity):
            return False
        return self.submit_and_confirm()

    def prepare_identity(self):
        self.mail = TraeMail()
        self.address = self.mail.new_address()
        self.account_data = {
            "email": self.address,
            "password": gen_password(int((self.config or {}).get("password_length", 14))),
            "plan_type": "Free",
            "region": self.geo.get("country"),
            "timezone": self.geo.get("timezone"),
            "locale": self.geo.get("locale"),
            "exit_ip": self.geo.get("ip"),
            "registered_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        print(f"[trae] identity {self.address} exit={self.geo.get('ip')} "
              f"geo={self.geo.get('country')}/{self.geo.get('timezone')}")
        return self.account_data

    def fill_form(self, identity):
        page = self.page
        for attempt in range(1, self.CODE_ATTEMPTS + 1):
            print(f"[trae] attempt {attempt}/{self.CODE_ATTEMPTS}")
            if attempt == 1:
                page.goto(self.SIGNUP_URL, wait_until="domcontentloaded")
            else:
                page.reload(wait_until="domcontentloaded")

            email_box = self._email_box()
            if email_box is None:
                print("[trae] email input not found")
                return False
            self._type_like_human(email_box, identity["email"])

            code_box = self._code_box()
            pwd_box = self._password_box()
            if code_box is None or pwd_box is None:
                print("[trae] code/password inputs did not appear")
                return False

            since = time.time()
            if not self._click_send_code():
                print("[trae] Send Code click did not fire a send_code request")
                return False
            print("[trae] code requested, polling mailbox")

            code = self.mail.wait_for_code(self.address, since_ts=since,
                                           timeout=self.EMAIL_WAIT_S,
                                           interval=self.EMAIL_POLL_S)
            if not code:
                print("[trae] no code")
                return False

            self._type_like_human(code_box, code)
            self._type_like_human(pwd_box, identity["password"])

            if self._submit():
                return True

            if self._error_text() and attempt < self.CODE_ATTEMPTS:
                print("[trae] code rejected, retrying with a newer message")
                continue
            return False
        return False

    def submit_and_confirm(self):
        return True  # submission happens inside fill_form, which needs the mailbox

    # ---------- page helpers ----------

    def _first(self, locators, timeout=10000):
        for loc in locators:
            try:
                if loc.count() > 0 and loc.first.is_visible():
                    return loc.first
            except Exception:
                continue
        for loc in locators:
            try:
                loc.first.wait_for(state="visible", timeout=timeout // max(1, len(locators)))
                return loc.first
            except Exception:
                continue
        return None

    def _email_box(self):
        p = self.page
        return self._first([
            p.get_by_role("textbox", name="Email", exact=False),
            p.locator('input[type="email"]'),
            p.locator('input[name*="email" i]'),
        ])

    def _code_box(self):
        p = self.page
        return self._first([
            p.get_by_role("textbox", name="Verification code", exact=False),
            p.locator('input[placeholder*="code" i]'),
            p.locator('input[name*="code" i]'),
        ])

    def _password_box(self):
        p = self.page
        return self._first([
            p.locator('input[type="password"]'),
            p.get_by_role("textbox", name="Password", exact=False),
            p.locator('input[name*="password" i]'),
        ])

    def _error_text(self):
        try:
            loc = self.page.locator(".error-message").first
            if loc.count() > 0:
                return (loc.inner_text() or "").strip()
        except Exception:
            pass
        return ""

    # ---------- controls with real semantics ----------

    def _type_like_human(self, locator, text):
        """Type with real key events.

        Neither ``el.value = x`` nor Playwright's ``fill()`` reliably reaches this
        form: the first bypasses React's value tracker, and the second can leave the
        component's state empty so the submit reads "Email is required". Real
        keyboard events with a human-ish delay do reach it, and every keystroke is
        also what a real user produces.
        """
        locator.click()
        try:
            locator.fill("")
        except Exception:
            pass
        self.page.keyboard.type(text, delay=self.KEY_DELAY_MS)
        self.page.keyboard.press("Tab")
        return locator.input_value()

    def _click_send_code(self):
        """Click the real control and confirm the request actually left.

        "Send Code" is a div inside the code input container with no onclick
        attribute: the handler rides React's synthetic events, so a JS click is a
        no-op. A mouse press at its centre works, but the click must be verified
        by the network call rather than by absence of an exception.
        """
        page = self.page
        armed = {"hit": False}

        def watch(request):
            if "send_code" in request.url:
                armed["hit"] = True

        page.on("request", watch)
        try:
            self._type_like_human(self._email_box(), self.address)
            target = page.locator(".right-part.send-code").first
            try:
                target.wait_for(state="visible", timeout=10000)
            except Exception:
                target = None
            if target is not None:
                box = target.bounding_box()
                if box:
                    cx = box["x"] + box["width"] / 2
                    cy = box["y"] + box["height"] / 2
                    page.mouse.move(cx - 60, cy - 30)
                    page.wait_for_timeout(120)
                    page.mouse.move(cx, cy, steps=8)
                    page.wait_for_timeout(150)
                    page.mouse.down()
                    page.wait_for_timeout(90)
                    page.mouse.up()
                else:
                    print("[trae] Send Code has no bounding box")
            else:
                smart_click(page, page.get_by_text("Send Code"), timeout=10000)

            for _ in range(20):
                if armed["hit"]:
                    return True
                page.wait_for_timeout(250)

            # Kept as a fallback: if the first press produced nothing, redo the
            # field with real keys and press again.
            try:
                eb = self._email_box()
                if eb and eb.input_value().strip() != self.address:
                    eb.click()
                    eb.fill(self.address)
                    page.keyboard.press("End")
                    page.keyboard.type(" ", delay=40)
                    page.keyboard.press("Backspace")
                else:
                    eb.click()
                    page.keyboard.press("End")
                eb.press("Tab")
                page.wait_for_timeout(700)
            except Exception as exc:
                print(f"[trae] refill skipped: {type(exc).__name__}")

            bb2 = None
            try:
                bb2 = page.locator(".right-part.send-code").first.bounding_box()
            except Exception:
                pass
            if bb2:
                cx = bb2["x"] + bb2["width"] / 2
                cy = bb2["y"] + bb2["height"] / 2
                page.mouse.move(cx - 30, cy - 20)
                page.wait_for_timeout(200)
                page.mouse.move(cx, cy, steps=6)
                page.wait_for_timeout(200)
                page.mouse.down()
                page.wait_for_timeout(110)
                page.mouse.up()
                print("[trae] Send Code pressed a second time after refocus")
                for _ in range(24):
                    if armed["hit"]:
                        return True
                    page.wait_for_timeout(250)

            msg = self._error_text()
            if msg:
                print(f"[trae] site rejected the address: {msg}")
            return False
        finally:
            page.remove_listener("request", watch)

    def _submit(self):
        page = self.page
        self._captured = None
        page.on("response", self._on_token_response)

        buttons = page.get_by_text("Sign Up")
        count = buttons.count()
        if count == 0:
            print("[trae] Sign Up button missing")
            return False
        target = buttons.nth(1) if count > 1 else buttons.first
        if not smart_click(page, target, timeout=15000):
            print("[trae] Sign Up click failed")
            return False

        try:
            page.wait_for_url(lambda u: "/sign-up" not in u, timeout=self.NAV_TIMEOUT)
            print("[trae] page left /sign-up")
        except Exception:
            err = self._error_text()
            print(f"[trae] rejected: {err}" if err else "[trae] no navigation after Sign Up")

        if self._captured:
            self.jwt = self._captured

        self.cookies = self.context.cookies()
        if not self.jwt:
            for c in self.cookies:
                if c.get("name") in ("sso", "sso-rw") and c.get("value"):
                    m = JWT_RE.search(c["value"])
                    if m:
                        self.jwt = m.group(0)
                        break

        if not self.jwt:
            print("[trae] no JWT captured (response or cookie)")
            return False

        self.account_data.update({
            "jwt_token": self.jwt,
            "cookies": "; ".join(f"{c['name']}={c['value']}" for c in self.cookies),
            "cookie_jar": self.cookies,
        })
        self._fetch_userinfo()
        print(f"[trae] registered {self.address}")
        return True

    def _on_token_response(self, response):
        """Grab the JWT the moment GetUserToken returns."""
        try:
            if TOKEN_URL_HINT not in response.url or self._captured:
                return
            m = JWT_RE.search(response.text() or "")
            if m:
                self._captured = m.group(0)
        except Exception:
            pass

    def _fetch_userinfo(self):
        """Nice-to-have enrichment; a failure here never invalidates the account."""
        try:
            import requests
            headers = {
                "Authorization": f"Cloud-IDE-JWT {self.jwt}",
                "x-ide-token": self.jwt,
                "Content-Type": "application/json",
            }
            cookie_hdr = "; ".join(f"{c['name']}={c['value']}" for c in self.cookies)
            if cookie_hdr:
                headers["Cookie"] = cookie_hdr
            proxies = None
            proxy = (self.config or {}).get("proxy")
            if proxy:
                proxies = {"http": proxy, "https": proxy}
            r = requests.get(self.USERINFO_URL, headers=headers, proxies=proxies, timeout=15)
            if r.status_code == 200:
                data = r.json()
                user = (data.get("result") or data) if isinstance(data, dict) else {}
                for key in ("uid", "user_id", "UserId"):
                    if isinstance(user, dict) and user.get(key):
                        self.account_data["user_id"] = user[key]
                        break
                self.account_data["userinfo"] = json.loads(json.dumps(data))[:1] if isinstance(data, list) else data
        except Exception as exc:
            print(f"[trae] userinfo skipped: {type(exc).__name__}")