"""从 REA 证据包提取结构化事实：IPC 通道、路由、Electron 边界。"""
import json, os, subprocess

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
BUNDLE = os.path.join(REA_DIR, "evidence-main.json")
PARENT = "ev_da424814630bfcf47aa8bc5df486b9e79e849780095c5b7d7cb5fc7dca30e1e3"
NODE = r"C:\AI Video Studio工程参考\_node24\node-v24.22.3-win-x64\node.exe"
REA = r"C:\Users\xinwang\AppData\Roaming\npm\node_modules\rea-agents\scripts\rea.mjs"
WORK = r"C:\AI Video Studio工程参考"

env = dict(os.environ)
env["NODE_OPTIONS"] = "--max-old-space-size=16384"
env["PATH"] = os.path.dirname(NODE) + ";" + env.get("PATH", "")

def query(view, label):
    req = {"source": {"kind": "retained-evidence", "evidence_id": PARENT}, "view": view}
    rp = os.path.join(WORK, "_q.json")
    json.dump(req, open(rp, "w", encoding="utf-8"))
    r = subprocess.run([NODE, REA, "inspect-analysis-view", rp,
                        "--evidence-bundle", BUNDLE, "--json"],
                       capture_output=True, cwd=WORK, env=env, timeout=600)
    raw = (r.stdout or b"").decode("utf-8-sig", "replace")
    try:
        d = json.loads(raw)
    except Exception:
        print("[%s] parse fail: %s" % (label, raw[:300]))
        return None
    if "code" in d and "message" in d:
        print("[%s] ERR: %s" % (label, d.get("message")))
        return None
    nr = d.get("normalized_result", {})
    items = nr.get("items", [])
    print("[%s] items=%d coverage=%s" % (label, len(items),
          json.dumps(nr.get("coverage", {}), ensure_ascii=False)[:120]))
    return nr

# 1. Electron IPC 通道
nr = query({"kind": "page", "collection": "ipc", "offset": 0, "limit": 100}, "ipc")
if nr:
    json.dump(nr, open(os.path.join(REA_DIR, "view-ipc.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    chans = []
    for it in nr.get("items", []):
        chans.append(it)
    print("  sample:", json.dumps(chans[:3], ensure_ascii=False)[:500])

# 2. 路由
nr2 = query({"kind": "javascript-routes", "collection": "routes", "fields":
             ["path", "confidence", "kind"], "limit": 100}, "routes")
if nr2:
    json.dump(nr2, open(os.path.join(REA_DIR, "view-routes.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)

# 3. 摘要
nr3 = query({"kind": "summary"}, "summary")
if nr3:
    json.dump(nr3, open(os.path.join(REA_DIR, "view-summary.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
