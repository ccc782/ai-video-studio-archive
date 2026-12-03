"""Catch-all IMAP mailbox: mint an address per signup and wait for its code.

Sync on purpose — imaplib is synchronous, and the adapter runs under Playwright's
sync API. Routing assumption: the domain's MX points at a catch-all forwarder
(Cloudflare Email Routing) that delivers every local part to one inbox.

Every message is checked against the exact recipient address before its code is
trusted; a shared inbox under parallel load will otherwise hand you someone
else's code.
"""
import email
import imaplib
import os
import random
import re
import socket
import ssl
import string
import time
from copy import copy
from datetime import datetime, timezone
from email.header import decode_header, make_header
from email.utils import parsedate_to_datetime

# Load .env next to this module so the adapter and the runner both work with a
# plain `python run_trae_intl.py` — no caller has to remember to load it.
try:
    from dotenv import load_dotenv as _load_dotenv
    _load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))
except Exception:
    pass

CODE_RE = re.compile(r"(?<!\d)(\d{6})(?!\d)")
TRUSTED_FROM = re.compile(r"@([a-z0-9.-]*trae\.(ai|cn)|x\.ai)$", re.I)

# gmail.com rotates its IMAP addresses and this network drops a rotating subset of
# them: an address that answered a minute ago can time out next. A seed list plus a
# cached winner keeps the mailbox reachable without operator involvement.
SEED_ENDPOINTS = [
    "173.194.174.108", "173.194.174.109",
    "74.125.203.108", "74.125.203.109",
    "64.233.189.108", "64.233.189.109",
]
CACHE_FILE = ".imap_endpoint"


def _env(name, default=""):
    return (os.getenv(name) or default).strip()


def gen_local(n=10):
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=n))


def gen_password(length=14):
    """Trae wants letters, digits and a symbol; shuffle so no position is fixed."""
    alphabet = string.ascii_letters + string.digits
    while True:
        body = random.choices(alphabet, k=max(8, length - 2))
        body.append(random.choice("!@#$%&*"))
        body.append(random.choice(string.digits))
        random.shuffle(body)
        pw = "".join(body)
        if (any(c.islower() for c in pw) and any(c.isupper() for c in pw)
                and any(c.isdigit() for c in pw)):
            return pw


def _decode_header(value):
    if not value:
        return ""
    try:
        return str(make_header(decode_header(value)))
    except Exception:
        return value


def _message_text(msg):
    """Flatten a MIME message to lowercase-ish plain text for code hunting."""
    parts = []
    if msg.is_multipart():
        for part in msg.walk():
            if part.get_content_maintype() == "multipart":
                continue
            payload = part.get_payload(decode=True)
            if not payload:
                continue
            charset = part.get_content_charset() or "utf-8"
            try:
                parts.append(payload.decode(charset, "replace"))
            except LookupError:
                parts.append(payload.decode("utf-8", "replace"))
    else:
        payload = msg.get_payload(decode=True)
        if payload:
            charset = msg.get_content_charset() or "utf-8"
            try:
                parts.append(payload.decode(charset, "replace"))
            except LookupError:
                parts.append(payload.decode("utf-8", "replace"))
    raw = "\n".join(parts)
    return re.sub(r"<[^>]+>", " ", raw)


class _PinnedIMAP(imaplib.IMAP4_SSL):
    """IMAP over TLS to one chosen IP, while SNI and certificate checks still use
    the real hostname. Needed because gmail.com hands out addresses that are not
    equally reachable from every network."""

    def __init__(self, host, port, ip, **kwargs):
        self._pinned_ip = ip
        super().__init__(host, port, **kwargs)

    def _create_socket(self, timeout):
        # A dead address must fail fast: with six candidates a 20s default turns
        # one poll into two minutes of waiting.
        sock = socket.create_connection((self._pinned_ip, self.port), timeout or 4)
        return self.ssl_context.wrap_socket(sock, server_hostname=self.host)


class TraeMail:
    """Address minting + code polling, behind one interface.

    THREE PROVIDERS
      gmail_plus  (default) `user+tag@gmail.com`. A real Gmail address: mail lands
                  in the account we already reach over IMAP, so no domain
                  verification, no third party, no API key, and the sending domain
                  has genuine reputation. Fastest path to a working run.
      catchall    Random local part on CUSTOM_DOMAIN. Best deliverability, but
                  Cloudflare Email Routing must have a VERIFIED destination or it
                  accepts and silently drops.
      disposable  mail.tm over HTTPS. No credentials at all, but the domain is a
                  known disposable host and a target site may refuse it.
    """

    def __init__(self, domains=None, imap_host=None, imap_port=None,
                 user=None, password=None, provider=None):
        self.domains = domains or [d.strip() for d in
                                   _env("CUSTOM_DOMAIN", "example.com").split(",") if d.strip()]
        self.imap_host = imap_host or _env("IMAP_SERVER", "imap.gmail.com")
        self.imap_port = int(imap_port or _env("IMAP_PORT", "993"))
        self.user = user or _env("EMAIL_USER")
        self.password = password or _env("EMAIL_PASS").replace(" ", "")
        self.provider = (provider or _env("MAIL_PROVIDER", "gmail_plus")).strip().lower()
        self._endpoint = _env("IMAP_PIN_IP") or None
        self._token = None
        if self.provider in ("gmail_plus", "catchall") and (not self.user or not self.password):
            raise RuntimeError("EMAIL_USER / EMAIL_PASS missing — see .env.example")
        if self.provider not in ("gmail_plus", "catchall", "disposable"):
            raise RuntimeError(f"unknown MAIL_PROVIDER: {self.provider}")

    def new_address(self):
        if self.provider == "catchall":
            return f"{gen_local()}@{random.choice(self.domains)}"
        if self.provider == "gmail_plus":
            local, _, domain = self.user.partition("@")
            return f"{local}+{gen_local(10)}@{domain or 'gmail.com'}"
        return self._mailtm_create()

    def wait_for_code(self, address, since_ts=None, timeout=None, interval=None):
        if self.provider == "disposable":
            return self._wait_disposable(address, since_ts, timeout, interval)
        return self._wait_imap(address, since_ts, timeout, interval)

    # ---------- disposable (mail.tm) ----------

    def _mailtm_create(self):
        """Mint a disposable mailbox, walking several Mail.tm-compatible instances.

        One instance rate-limits quickly (429 / HTML error pages), so a batch needs
        a fallback list rather than a single hardcoded host.
        """
        import requests
        instances = [i.strip().rstrip("/") for i in
                     (_env("DISPOSABLE_APIS") or "https://api.mail.tm").split(",")
                     if i.strip()]
        last = None
        for base in instances:
            for attempt in range(3):
                try:
                    resp = requests.get(f"{base}/domains", timeout=15)
                    if resp.status_code == 429:
                        last = f"{base} domains 429 (rate limited)"
                        break  # try the next instance rather than burning retries
                    if resp.status_code != 200:
                        last = f"{base} domains {resp.status_code}"
                        break
                    items = [d for d in (resp.json().get("hydra:member") or [])
                             if d.get("isActive", True)]
                    if not items:
                        last = f"{base} no active domains"
                        break
                    # Prefer a domain a signup form will not recognise as disposable;
                    # the preference order is caller-defined, not API order.
                    preferred = [d.strip().lower() for d in
                                 (_env("DISPOSABLE_DOMAIN_PREF") or "").split(",") if d.strip()]
                    by_name = {d["domain"].lower(): d["domain"] for d in items}
                    domain = None
                    for want in preferred:
                        if want in by_name:
                            domain = by_name[want]
                            break
                    if domain is None:
                        domain = items[0]["domain"]
                    address = f"{gen_local()}@{domain}"
                    password = gen_local(14) + "Aa1"
                    requests.post(f"{base}/accounts",
                                  json={"address": address, "password": password},
                                  timeout=15)
                    tok = requests.post(f"{base}/token",
                                        json={"address": address, "password": password},
                                        timeout=15)
                    token = tok.json().get("token") if tok.status_code == 200 else None
                    if token:
                        self._token = token
                        self._api_base = base
                        return address
                    last = f"{base} token {tok.status_code}"
                except Exception as exc:
                    last = f"{base} {type(exc).__name__}"
                # mail.tm returns 429 on the domain list when hammered; back off long
                time.sleep(6 + attempt * 8)
        raise RuntimeError(f"no disposable mailbox available ({last})")

    def _wait_disposable(self, address, since_ts=None, timeout=None, interval=None):
        import requests
        timeout = int(timeout or _env("EMAIL_WAIT_TIMEOUT_S", "180"))
        interval = int(interval or _env("EMAIL_POLL_INTERVAL_S", "5"))
        base = getattr(self, "_api_base", "https://api.mail.gw")
        headers = {"Authorization": f"Bearer {self._token}"}
        deadline = time.time() + timeout
        seen = set()
        misses = 0
        while time.time() < deadline:
            try:
                resp = requests.get(f"{base}/messages", headers=headers, timeout=15)
                if resp.status_code == 429:
                    misses += 1
                    if misses >= 3:
                        print("[mail] disposable API rate-limited; stopping early")
                        break
                    time.sleep(interval * 2)
                    continue
                if resp.status_code != 200:
                    misses += 1
                    time.sleep(interval)
                    continue
                misses = 0
                for m in (resp.json().get("hydra:member") or []):
                    mid = m.get("id")
                    if not mid or mid in seen:
                        continue
                    seen.add(mid)
                    detail = requests.get(f"{base}/messages/{mid}", headers=headers,
                                          timeout=15)
                    if detail.status_code != 200:
                        continue
                    d = detail.json()
                    blob = " ".join(str(d.get(k) or "") for k in ("subject", "text", "intro"))
                    match = CODE_RE.search(blob)
                    if match:
                        print(f"[mail] code {match.group(1)} for {address}")
                        return match.group(1)
            except Exception:
                misses += 1
            time.sleep(interval)
        print(f"[mail] timeout after {timeout}s waiting for {address}")
        return None

    def _resolve(self):
        """Candidate addresses in trust order: pin, cached winner, DNS, seed list."""
        pinned = _env("IMAP_PIN_IP")
        if pinned:
            return [pinned]
        out = []
        cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), CACHE_FILE)
        if os.path.exists(cache):
            try:
                with open(cache, "r", encoding="utf-8") as fh:
                    out.append(fh.read().strip())
            except Exception:
                pass
        try:
            for fam, _, _, _, sa in socket.getaddrinfo(self.imap_host, self.imap_port,
                                                       socket.AF_INET, socket.SOCK_STREAM):
                out.append(sa[0])
        except Exception:
            pass
        out.extend(SEED_ENDPOINTS)
        seen, ordered = set(), []
        for ip in out:
            if ip and ip not in seen:
                seen.add(ip)
                ordered.append(ip)
        return ordered

    def _remember(self, ip):
        self._endpoint = ip
        try:
            cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), CACHE_FILE)
            with open(cache, "w", encoding="utf-8") as fh:
                fh.write(ip)
        except Exception:
            pass

    def _connect(self):
        """Authenticated session, trying candidates until one both connects and
        authenticates. TLS validates against the configured hostname even when the
        socket is pinned to a single address."""
        ctx = ssl.create_default_context()
        errors = []
        candidates = ([self._endpoint] if self._endpoint else []) + self._resolve()
        for ip in dict.fromkeys(candidates):
            try:
                conn = _PinnedIMAP(self.imap_host, self.imap_port, ip, ssl_context=ctx)
                conn.login(self.user, self.password)
                conn.select("INBOX", readonly=True)
                self._remember(ip)
                return conn
            except Exception as exc:
                errors.append(f"{ip}:{type(exc).__name__}")
                continue
        raise RuntimeError(f"IMAP unreachable via {self.imap_host} "
                           f"[{', '.join(errors) or 'no candidates'}]")

    def _wait_imap(self, address, since_ts=None, timeout=None, interval=None):
        """Poll until a message addressed to `address` yields a 6-digit code.

        Only messages that arrive at or after since_ts are considered, so a
        recycled local part can never match an older mail.
        """
        timeout = int(timeout or _env("EMAIL_WAIT_TIMEOUT_S", "180"))
        interval = int(interval or _env("EMAIL_POLL_INTERVAL_S", "5"))
        since_ts = since_ts or time.time()
        address = address.lower()
        deadline = time.time() + timeout

        while time.time() < deadline:
            try:
                conn = self._connect()
            except Exception as exc:
                print(f"[mail] connect failed: {exc}")
                time.sleep(interval)
                continue
            try:
                # IMAP SINCE is day-granular; exact ordering is enforced below.
                day = datetime.now().strftime("%d-%b-%Y")
                typ, data = conn.search(None, f'(SINCE "{day}" TO "{address}")')
                if typ != "OK":
                    time.sleep(interval)
                    continue
                uids = (data[0] or b"").split()
                for uid in reversed(uids[-40:]):
                    code, when = self._read(conn, uid, address)
                    if code and when >= since_ts - 5:
                        print(f"[mail] code {code} for {address}")
                        return code
            finally:
                try:
                    conn.close()
                except Exception:
                    pass
                try:
                    conn.logout()
                except Exception:
                    pass
            time.sleep(interval)
        print(f"[mail] timeout after {timeout}s waiting for {address}")
        return None

    def _sender_ok(self, sender):
        """A code is only trusted from the target site.

        The recipient and arrival time are already pinned; this is the third lock,
        because a shared or reused inbox can otherwise hand over an unrelated code.
        TRUSTED_FROM_EXTRA widens it for self-tests only.
        """
        if not sender:
            return True
        if TRUSTED_FROM.search(sender):
            return True
        for dom in (_env("TRUSTED_FROM_EXTRA") or "").split(","):
            dom = dom.strip().lower()
            if dom and dom in sender.lower():
                return True
        return False

    def _read(self, conn, uid, address):
        typ, data = conn.fetch(uid, "(RFC822)")
        if typ != "OK" or not data or not isinstance(data[0], tuple):
            return None, 0
        msg = email.message_from_bytes(data[0][1])

        to_hdr = " ".join(filter(None, [
            _decode_header(msg.get("To")), _decode_header(msg.get("Delivered-To")),
            _decode_header(msg.get("X-Original-To")),
        ])).lower()
        if address not in to_hdr:
            return None, 0

        sender = _decode_header(msg.get("From"))
        if not self._sender_ok(sender):
            return None, 0

        try:
            when = parsedate_to_datetime(msg.get("Date")).timestamp()
        except Exception:
            when = time.time()

        subject = _decode_header(msg.get("Subject"))
        body = _message_text(msg)
        for text in (subject, body):
            m = CODE_RE.search(text)
            if m:
                return m.group(1), when
        return None, when