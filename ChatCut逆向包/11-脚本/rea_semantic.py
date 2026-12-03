"""提取 REA 语义图谱里的其他事实：请求端点、配置读取、子进程、定时器。"""
import json, os, collections

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
BUNDLE = os.path.join(REA_DIR, "evidence-main.json")

raw = open(BUNDLE, "rb").read()
txt = raw.decode("utf-16") if raw[:2] in (b"\xfe\xff", b"\xff\xfe") else raw.decode("utf-8-sig")
d = json.loads(txt)
nr = d["records"][0]["normalized_result"]
sg = nr["semantic_graph"]

rels = sg["relations"]
print("=== 关系族分布 ===")
fam = collections.Counter(r.get("family") for r in rels)
for k, v in fam.most_common(30):
    print("  %-32s %d" % (k, v))

# 找具体的关系类型
print("\n=== 关系 kind 分布 ===")
kinds = collections.Counter(r.get("kind") for r in rels)
for k, v in kinds.most_common(30):
    print("  %-40s %d" % (k, v))

# 抽一条看结构
print("\n=== 关系样例 ===")
for r in rels[:2]:
    print(json.dumps(r, ensure_ascii=False, indent=1)[:1200])
    print()

# 节点 kind
print("=== 语义节点 kind ===")
nk = collections.Counter(n.get("kind") for n in sg["nodes"])
for k, v in nk.most_common(30):
    print("  %-40s %d" % (k, v))
