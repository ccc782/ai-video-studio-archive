# -*- coding: utf-8 -*-
"""邀请码 / 内测资格 —— 按 ADu 那套结构实现。

原版的做法（`motion-studio/src/adudir-beta.mjs`）：
  服务器用 Ed25519 签两个令牌
    policy  全局开关 + 公测日期 + 对所有人开放的功能组
    grant   每台机器的资格（device 字段绑机器）
  客户端只认**嵌在代码里的公钥**，改 json 等于没改。

本文件就是那套结构的独立实现：
  read_signed()    base64url(JSON) "." base64url(sig)，按 kid 取公钥，验签
  evaluate()       算 eligible / gate / openFeatures，处理 exp 与拨钟
  beta_opens()     资格或开放功能组是否覆盖某个能力
  device_id()      sha256(盐 + 硬件 id)[:32]，硬件 id 不出本机

四条不变量（照抄，因为这几条才是设计）：
  1. 没有签名 → 门是关的（fail-closed）
  2. 令牌带 iat / exp，过期即失效，撤销最多活到 exp
  3. 时钟取 max(现在, 见过的最大, 令牌 iat)，系统时间调回去无效
  4. 只有本职数据目录算"这台机器"，副本是另一台
"""
import base64
import hashlib
import json
import os
import secrets
import subprocess
import time

from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey, Ed25519PublicKey)
from cryptography.exceptions import InvalidSignature

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
KEY_DIR = os.path.join(DATA, "keys")
ACCESS_FILE = os.path.join(DATA, "beta-access.json")
ENFORCE_FILE = os.path.join(DATA, "gate.enforce")
SIGNING_KEY = os.path.join(KEY_DIR, "signing.key")
PUBLIC_CATALOG = os.path.join(KEY_DIR, "public.json")

VERSION = 1
DEFAULT_POLICY_DAYS = 14          # 和原版一样，短命、每次联网续
DEFAULT_GRANT_DAYS = 14

# 永远不收钱的两个能力：看和改。留着让人试，卡住"出东西"这一步。
BASELINE_OPEN = {"read", "edit"}

# 能力 → 所属功能组（policy 的 open_features 可以整组放开）
DOWNSTREAM_FEATURES = {
    "read": "editing",
    "edit": "editing",
    "voice": "media",
    "generate": "media",
    "render": "media",
    "auto": "auto",
}

# 本地密钥目录（签发端）。真发布时这把私钥放服务器，客户端只留公钥。
def _ensure_dirs():
    os.makedirs(KEY_DIR, exist_ok=True)


def b64u(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64u(text):
    s = text.replace("-", "+").replace("_", "/")
    return base64.b64decode(s + "=" * (-len(s) % 4))


# ---------------- 密钥 ----------------
def keygen():
    """生成签名密钥对，返回 {kid, public}。已有则复用。"""
    _ensure_dirs()
    if os.path.isfile(SIGNING_KEY):
        seed = bytes.fromhex(open(SIGNING_KEY).read().strip())
    else:
        seed = secrets.token_bytes(32)
        with open(SIGNING_KEY, "w") as f:
            f.write(seed.hex())
        try:
            os.chmod(SIGNING_KEY, 0o600)
        except OSError:
            pass
    pub = Ed25519PrivateKey.from_private_bytes(seed).public_key().public_bytes_raw()
    kid = hashlib.sha256(pub).hexdigest()[:8]      # 和原版一样：8 位 kid，便于轮换
    cat = {}
    if os.path.isfile(PUBLIC_CATALOG):
        try:
            cat = json.load(open(PUBLIC_CATALOG, encoding="utf-8"))
        except Exception:
            cat = {}
    cat[kid] = b64u(pub)
    with open(PUBLIC_CATALOG, "w", encoding="utf-8") as f:
        json.dump(cat, f, ensure_ascii=False, indent=1)
    return {"kid": kid, "public": cat[kid]}


def public_keys():
    """客户端信任的公钥表：kid → 原始 32 字节公钥。"""
    if not os.path.isfile(PUBLIC_CATALOG):
        return {}
    try:
        raw = json.load(open(PUBLIC_CATALOG, encoding="utf-8"))
    except Exception:
        return {}
    return {k: unb64u(v) for k, v in raw.items()}


def _sign(payload):
    _ensure_dirs()
    keygen()
    seed = bytes.fromhex(open(SIGNING_KEY).read().strip())
    priv = Ed25519PrivateKey.from_private_bytes(seed)
    body = b64u(json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode())
    sig = priv.sign(body.encode())
    return f"{body}.{b64u(sig)}"


def read_signed(token, keys=None):
    """验签并取字段。失败一律返回 None（不区分原因，避免给探测者信息）。"""
    keys = keys if keys is not None else public_keys()
    if not isinstance(token, str) or len(token) > 4000:
        return None
    parts = token.split(".")
    if len(parts) != 2:
        return None
    payload, sig = parts
    try:
        fields = json.loads(unb64u(payload).decode("utf-8"))
        kid = fields.get("kid")
        raw = keys.get(kid) if isinstance(kid, str) else None
        if not raw or fields.get("v") != VERSION:
            return None
        Ed25519PublicKey.from_public_bytes(raw).verify(unb64u(sig), payload.encode())
        return fields
    except (InvalidSignature, ValueError, TypeError, KeyError):
        return None


# ---------------- 设备身份 ----------------
def _hardware_id():
    hw = ""
    try:
        if os.name == "nt":
            out = subprocess.run(
                ["reg", "query", r"HKLM\SOFTWARE\Microsoft\Cryptography", "/v", "MachineGuid"],
                capture_output=True, text=True, timeout=8)
            for line in (out.stdout or "").splitlines():
                if "MachineGuid" in line:
                    hw = line.split()[-1].strip()
                    break
        elif os.path.isfile("/etc/machine-id"):
            hw = open("/etc/machine-id").read().strip()
    except Exception:
        hw = ""
    return hw


def device_id():
    """硬件 id 的哈希。拿不到就生成一次存在本目录（副本机库自动各自独立）。"""
    hw = _hardware_id()
    if not hw:
        p = os.path.join(DATA, "beta-device")
        if os.path.isfile(p):
            hw = open(p).read().strip()
        if len(hw) < 16:
            hw = secrets.token_hex(16)
            os.makedirs(DATA, exist_ok=True)
            with open(p, "w") as f:
                f.write(hw)
            try:
                os.chmod(p, 0o600)
            except OSError:
                pass
    return hashlib.sha256(f"adud-director:{hw}".encode()).hexdigest()[:32]


def inside_installed_app():
    """打包产物里一律强制校验（对应原版的 insideInstalledApp）。"""
    return (os.path.isfile(os.path.join(ROOT, "PACKAGED"))
            or os.environ.get("ADUD_INSTALLED") == "1")


def gate_enforced():
    """是否真的启用门。对应原版：环境变量或打包产物才关人。"""
    if os.environ.get("ADUD_GATE") == "0":
        return False
    if os.environ.get("ADUD_GATE") == "1":
        return True
    return inside_installed_app() or os.path.isfile(ENFORCE_FILE)


def set_gate(on):
    os.makedirs(DATA, exist_ok=True)
    if on:
        open(ENFORCE_FILE, "w").write("1")
    elif os.path.isfile(ENFORCE_FILE):
        os.remove(ENFORCE_FILE)


# ---------------- 本地存档 ----------------
def read_kept():
    if not os.path.isfile(ACCESS_FILE):
        return {}
    try:
        v = json.load(open(ACCESS_FILE, encoding="utf-8"))
        return v if isinstance(v, dict) else {}
    except Exception:
        return {}


def write_kept(kept):
    os.makedirs(DATA, exist_ok=True)
    tmp = ACCESS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(kept, f, ensure_ascii=False, indent=1)
    os.replace(tmp, ACCESS_FILE)
    try:
        os.chmod(ACCESS_FILE, 0o600)
    except OSError:
        pass


# ---------------- 核心判定 ----------------
def evaluate(kept=None, device=None, now=None, enforce=None, keys=None):
    """返回 {eligible, gate, publicBetaAt?, openFeatures?, expired?, reason}。

    和原版 evaluateBeta 同构：
      gate   = 强制 && (有签名策略 ? 策略说开就开 : 默认开) && 未到公测日
      mine   = grant 且 grant.device == 本机
      eligible = !gate || 有新鲜 grant
    """
    kept = kept if kept is not None else read_kept()
    device = device if device is not None else device_id()
    now = int(now if now is not None else time.time())
    enforce = gate_enforced() if enforce is None else enforce

    policy = read_signed(kept.get("policy"), keys)
    grant = read_signed(kept.get("grant"), keys)
    seen = int(kept.get("seen") or 0)

    clock = max(now, seen)
    for tok in (policy, grant):
        if tok and isinstance(tok.get("iat"), (int, float)):
            clock = max(clock, int(tok["iat"]))

    def fresh(tok):
        return bool(tok) and isinstance(tok.get("exp"), (int, float)) and clock < int(tok["exp"])

    signed = policy if (policy and policy.get("kind") == "policy" and fresh(policy)) else None

    public_beta_at = signed.get("public_beta_at") if signed else None
    gate_on = enforce and (bool(signed.get("gate_enabled")) if signed else True)
    if gate_on and public_beta_at:
        try:
            if now >= int(public_beta_at):
                gate_on = False
        except (TypeError, ValueError):
            pass

    mine = grant if (grant and grant.get("kind") == "grant" and grant.get("device") == device) else None
    granted = mine if fresh(mine) else None
    expired = bool(mine) and not granted

    open_features = []
    if gate_on and signed and isinstance(signed.get("open_features"), list):
        for item in signed["open_features"]:
            if isinstance(item, str) and 0 < len(item) <= 32 and item.replace("-", "").isalnum():
                open_features.append(item)

    out = {
        "eligible": (not gate_on) or bool(granted),
        "gate": gate_on,
        "enforced": enforce,
        "device": device,
        "has_policy": bool(policy),
        "has_grant": bool(grant),
        "expired": expired,
    }
    if public_beta_at:
        out["publicBetaAt"] = public_beta_at
    if open_features:
        out["openFeatures"] = open_features
    if granted:
        out["method"] = str(granted.get("method") or "")
        out["exp"] = int(granted["exp"])
        out["days_left"] = max(0, (int(granted["exp"]) - clock) // 86400)
    if policy and not signed:
        out["reason"] = "策略令牌无效或已过期"
    elif grant and not granted and not mine:
        out["reason"] = "授权不是本机的"
    return out


def beta_opens(answer, features):
    """资格，或签名策略开放的功能组，是否覆盖 `features`。

    功能组按前缀匹配：open `editing` 也放行 `editing-media`。
    """
    if answer.get("eligible"):
        return True
    opened = answer.get("openFeatures") or []
    for f in features:
        if f in opened:
            return True
        if "-" in f and f.split("-")[0] in opened:
            return True
    return False


def capability(name, answer=None):
    """某个能力（read / edit / voice / generate / render / auto）现在能不能用。"""
    if name in BASELINE_OPEN:
        return True
    a = answer or evaluate()
    return beta_opens(a, [name, DOWNSTREAM_FEATURES.get(name, name)])


def require(name):
    """HTTP 层用。不放行就抛 PermissionError。"""
    a = evaluate()
    if not capability(name, a):
        s = "未授权" if not a["enforced"] else ("试用中" if not a.get("has_grant") else "授权无效")
        raise PermissionError(
            f"「{name}」需要邀请码（{s}）。在「授权」里填入，"
            f"或继续用拆镜 / 分镜表 / 体检这些不收费的功能。")


# ---------------- 签发端 ----------------
def mint_policy(days=DEFAULT_POLICY_DAYS, gate_enabled=True,
                public_beta_at=None, open_features=()):
    f = public_keys() or {}
    kid = keygen()["kid"]
    now = int(time.time())
    payload = {
        "v": VERSION, "kid": kid, "kind": "policy",
        "iat": now, "exp": now + int(days) * 86400,
        "gate_enabled": bool(gate_enabled),
        "open_features": list(open_features),
    }
    if public_beta_at:
        payload["public_beta_at"] = str(public_beta_at)
    return _sign(payload)


def mint_grant(device, days=DEFAULT_GRANT_DAYS, method="invite"):
    kid = keygen()["kid"]
    now = int(time.time())
    return _sign({
        "v": VERSION, "kid": kid, "kind": "grant",
        "iat": now, "exp": now + int(days) * 86400,
        "device": device, "method": method,
    })


def mint_invite(days=DEFAULT_GRANT_DAYS, method="invite"):
    """通用邀请码：不带设备号，第一次激活时绑定（签名仍在，不可伪造）。"""
    return mint_grant("", days, method)


def pretty(token):
    """令牌太长，按 8 字符分组方便转发。"""
    s = token
    return "\n".join(s[i:i + 64] for i in range(0, len(s), 64))


def compact(token):
    return "".join(ch for ch in token if not ch.isspace())


def install_policy(token):
    kept = read_kept()
    if not read_signed(token):
        raise ValueError("策略令牌验签失败（不是这套系统签的，或公钥不匹配）")
    kept["policy"] = compact(token)
    kept["seen"] = max(int(kept.get("seen") or 0), int(time.time()))
    write_kept(kept)
    return evaluate()


def install_grant(token):
    """装一份绑机器的授权。通用邀请码走 redeem。"""
    t = compact(token)
    fields = read_signed(t)
    if not fields or fields.get("kind") != "grant":
        raise ValueError("授权令牌验签失败（不是这套系统签的）")
    if not fields.get("device"):
        raise ValueError("这是通用邀请码，用 `lic.py redeem` 在本机兑换")
    kept = read_kept()
    kept["grant"] = t
    kept["seen"] = max(int(kept.get("seen") or 0), int(time.time()))
    write_kept(kept)
    return evaluate()


def redeem(invite):
    """本机兑换通用邀请码：验签 → 用同一把私钥重签一份绑本机的 grant。

    注意：重签要私钥。真发布时这一步在服务器做，客户端只发设备号。
    """
    fields = read_signed(invite)
    if not fields or fields.get("kind") != "grant":
        raise ValueError("邀请码验签失败")
    if int(fields.get("exp", 0)) <= int(time.time()):
        raise ValueError("邀请码已过期")
    if fields.get("device"):
        raise ValueError("这是绑定别的机器的授权，不能当通用邀请码用")
    days = max(1, (int(fields["exp"]) - int(time.time())) // 86400)
    grant = mint_grant(device_id(), days, fields.get("method") or "invite")
    kept = read_kept()
    kept["grant"] = grant
    kept["seen"] = max(int(kept.get("seen") or 0), int(time.time()))
    write_kept(kept)
    return evaluate()


def revoke():
    kept = read_kept()
    kept.pop("grant", None)
    write_kept(kept)
    return evaluate()