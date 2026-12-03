"""提取全部 IPC 通道名 + endpoint + URL scheme + 窗口配置。"""
import json, os, collections, re

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
BUNDLE = os.path.join(REA_DIR, "evidence-main.json")

raw = open(BUNDLE, "rb").read()
txt = raw.decode("utf-16") if raw[:2] in (b"\xfe\xff", b"\xff\xfe") else raw.decode("utf-8-sig")
d = json.loads(txt)
nr = d["records"][0]["normalized_result"]
nodes = nr["graph"]["nodes"]

# artifact_id -> 文件路径
art = {}
for n in nodes:
    if n.get("kind") == "artifact":
        ident = n.get("identity", {})
        aid = ident.get("artifact_id") or ident.get("key")
        obs = n.get("observations") or []
        path = None
        for o in obs:
            p = o.get("value") or o.get("path") or {}
            if isinstance(p, dict):
                path = p.get("logical_path") or p.get("path")
            elif isinstance(p, str):
                path = p
            if path:
                break
        if aid:
            art[aid] = path

def artifact_path(sha):
    for n in nodes:
        if n.get("kind") == "artifact":
            ident = n.get("identity", {})
            if ident.get("sha256") == sha or ident.get("artifact_id", "").endswith(sha[:16]):
                obs = n.get("observations") or []
                for o in obs:
                    v = o.get("value")
                    if isinstance(v, dict):
                        return v.get("logical_path") or v.get("path")
    return None

def obs_value(node):
    """取 observation 的 value"""
    for o in node.get("observations") or []:
        v = o.get("value")
        if v is not None:
            return v
    return None

report = {}

# ---- IPC 通道 ----
channels = []
for n in nodes:
    if n.get("kind") != "ipc-channel":
        continue
    val = obs_value(n)
    ident = n.get("identity", {})
    channels.append({
        "value": val,
        "fingerprint": (ident.get("observation_sha256") or "")[:16],
        "node_id": n.get("node_id", "")[:24],
    })

print("=== IPC 通道 %d ===" % len(channels))
uniq = sorted({str(c["value"]) for c in channels if c["value"] is not None})
print("唯一值: %d" % len(uniq))
for c in uniq[:60]:
    print("  ", c)
report["ipcChannels"] = uniq

# ---- IPC handler 的 key（含文件+通道）----
handlers = []
for n in nodes:
    if n.get("kind") != "ipc-handler":
        continue
    k = n.get("identity", {}).get("key", "")
    try:
        parts = json.loads(k)
    except Exception:
        parts = [k]
    handlers.append(parts)

print("\n=== IPC handler %d ===" % len(handlers))
for h in handlers[:20]:
    print("  ", json.dumps(h, ensure_ascii=False)[:180])
report["ipcHandlers"] = handlers

# ---- endpoint ----
eps = []
for n in nodes:
    if n.get("kind") == "endpoint":
        eps.append(obs_value(n))
print("\n=== endpoint %d ===" % len(eps))
uniq_ep = sorted({str(e) for e in eps if e})
for e in uniq_ep[:50]:
    print("  ", e)
report["endpoints"] = uniq_ep

# ---- url-scheme ----
schemes = []
for n in nodes:
    if n.get("kind") == "url-scheme":
        schemes.append(obs_value(n))
print("\n=== url-scheme ===")
for s in schemes:
    print("  ", s)
report["urlSchemes"] = schemes

# ---- browser-window ----
wins = []
for n in nodes:
    if n.get("kind") == "browser-window":
        wins.append(n.get("identity", {}).get("key") or obs_value(n))
print("\n=== browser-window ===")
for w in wins:
    print("  ", json.dumps(w, ensure_ascii=False)[:200] if not isinstance(w, str) else w)
report["browserWindows"] = wins

# ---- context-bridge ----
cb = []
for n in nodes:
    if n.get("kind") == "context-bridge-api":
        cb.append(obs_value(n))
print("\n=== context-bridge-api ===")
for c in cb:
    print("  ", json.dumps(c, ensure_ascii=False)[:300])
report["contextBridge"] = cb

json.dump(report, open(os.path.join(REA_DIR, "facts-ipc.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote facts-ipc.json")
