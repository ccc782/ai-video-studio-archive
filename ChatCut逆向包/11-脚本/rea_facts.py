"""直接从 REA 证据包提取事实：IPC 通道、请求端点、配置读取、子进程。"""
import json, os, collections

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
BUNDLE = os.path.join(REA_DIR, "evidence-main.json")

raw = open(BUNDLE, "rb").read()
txt = raw.decode("utf-16") if raw[:2] in (b"\xfe\xff", b"\xff\xfe") else raw.decode("utf-8-sig")
d = json.loads(txt)
nr = d["records"][0]["normalized_result"]

report = {}

# ---- 1. 应用图谱节点按 kind 统计 ----
nodes = nr["graph"]["nodes"]
kinds = collections.Counter(n.get("kind") for n in nodes)
print("=== 应用图谱节点 %d ===" % len(nodes))
for k, v in kinds.most_common(20):
    print("  %-32s %d" % (k, v))
report["nodeKinds"] = dict(kinds)

# ---- 2. 边按 kind ----
edges = nr["graph"]["edges"]
ekinds = collections.Counter(e.get("kind") for e in edges)
print("\n=== 边 %d ===" % len(edges))
for k, v in ekinds.most_common(20):
    print("  %-32s %d" % (k, v))
report["edgeKinds"] = dict(ekinds)

# ---- 3. 语义关系按 family ----
rels = nr["semantic_graph"]["relations"]
fam = collections.Counter(r.get("family") for r in rels)
print("\n=== 语义关系 %d ===" % len(rels))
for k, v in fam.most_common(25):
    print("  %-32s %d" % (k, v))
report["relationFamilies"] = dict(fam)

# ---- 4. IPC 通道（从 semantic nodes 找）----
ipc_nodes = [n for n in nr["semantic_graph"]["nodes"]
             if "ipc" in str(n.get("family", "")).lower()
             or "ipc" in str(n.get("kind", "")).lower()]
print("\n=== IPC 相关语义节点 %d ===" % len(ipc_nodes))
for n in ipc_nodes[:10]:
    print("  ", json.dumps(n, ensure_ascii=False)[:220])
report["ipcNodeCount"] = len(ipc_nodes)
report["ipcSample"] = ipc_nodes[:20]

# ---- 5. 从 evidence_contexts 提取通道名 ----
ctxs = nr["semantic_graph"]["evidence_contexts"]
print("\n=== evidence_contexts %d ===" % len(ctxs))
if ctxs:
    print("  sample:", json.dumps(ctxs[0], ensure_ascii=False)[:400])

# ---- 6. statistics ----
print("\n=== statistics ===")
print(json.dumps(nr["statistics"], ensure_ascii=False, indent=1)[:1500])

# ---- 7. Electron 边界 ----
print("\n=== electron summary ===")
print(json.dumps(nr["summary"].get("electron", {}), ensure_ascii=False, indent=1))

json.dump(report, open(os.path.join(REA_DIR, "facts-summary.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote facts-summary.json")
