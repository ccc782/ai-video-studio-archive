"""提取 IPC 通道名、endpoint、URL scheme 的具体值。"""
import json, os, collections

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
BUNDLE = os.path.join(REA_DIR, "evidence-main.json")

raw = open(BUNDLE, "rb").read()
txt = raw.decode("utf-16") if raw[:2] in (b"\xfe\xff", b"\xff\xfe") else raw.decode("utf-8-sig")
d = json.loads(txt)
nr = d["records"][0]["normalized_result"]
nodes = nr["graph"]["nodes"]

# 看一个 ipc-channel 节点的完整结构
for kind in ["ipc-channel", "ipc-handler", "endpoint", "url-scheme",
             "browser-window", "context-bridge-api", "storage", "worker"]:
    sample = [n for n in nodes if n.get("kind") == kind][:2]
    print("=== %s (示例 %d) ===" % (kind, len(sample)))
    for s in sample:
        print(json.dumps(s, ensure_ascii=False, indent=1)[:900])
    print()
