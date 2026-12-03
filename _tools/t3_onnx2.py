"""ONNX 模型深度分析。"""
import json, os, onnx

M = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\models"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"

# 递归找所有 onnx
targets = []
for root, dirs, fns in os.walk(M):
    for fn in fns:
        if fn.endswith(".onnx"):
            targets.append(os.path.join(root, fn))

print("找到 %d 个 onnx" % len(targets))
report = {}
for p in targets:
    rel = os.path.relpath(p, M).replace("\\", "/")
    sz = os.path.getsize(p)
    print("\n=== %s  %.1f MB ===" % (rel, sz / 1048576))
    try:
        m = onnx.load(p, load_external_data=False)
        info = {
            "path": rel,
            "bytes": sz,
            "ir_version": m.ir_version,
            "producer": "%s %s" % (m.producer_name, m.producer_version),
            "graph": m.graph.name,
            "nodeCount": len(m.graph.node),
            "opsets": [{"domain": o.domain or "ai.onnx", "version": o.version} for o in m.opset_import],
            "metadata": {kv.key: kv.value[:200] for kv in m.metadata_props},
            "inputs": [], "outputs": [],
        }
        for i in m.graph.input:
            tt = i.type.tensor_type
            dims = []
            for d in tt.shape.dim:
                dims.append(d.dim_value if d.dim_value else (d.dim_param or "?"))
            info["inputs"].append({"name": i.name, "dims": dims,
                                   "elemType": tt.elem_type})
        for o in m.graph.output:
            tt = o.type.tensor_type
            dims = []
            for d in tt.shape.dim:
                dims.append(d.dim_value if d.dim_value else (d.dim_param or "?"))
            info["outputs"].append({"name": o.name, "dims": dims,
                                    "elemType": tt.elem_type})
        # 算子统计
        from collections import Counter
        ops = Counter(n.op_type for n in m.graph.node)
        info["topOps"] = dict(ops.most_common(15))
        report[rel] = info
        print("  IR:", m.ir_version, "| producer:", info["producer"])
        print("  graph:", info["graph"], "| nodes:", info["nodeCount"])
        print("  inputs:")
        for i in info["inputs"]:
            print("    %-20s dims=%s elem=%d" % (i["name"], i["dims"], i["elemType"]))
        print("  outputs:")
        for o in info["outputs"]:
            print("    %-20s dims=%s elem=%d" % (o["name"], o["dims"], o["elemType"]))
        print("  top ops:", json.dumps(info["topOps"], ensure_ascii=False)[:300])
        if info["metadata"]:
            print("  metadata:", json.dumps(info["metadata"], ensure_ascii=False)[:300])
    except Exception as e:
        print("  失败:", type(e).__name__, str(e)[:200])

json.dump(report, open(os.path.join(OUT, "onnx-models.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote onnx-models.json")

# 看子目录里的东西
print("\n=== depth-anything-v2-small 子目录 ===")
d = os.path.join(M, "depth-anything-v2-small")
if os.path.isdir(d):
    for root, dirs, fns in os.walk(d):
        for fn in fns:
            fp = os.path.join(root, fn)
            print("  %-60s %8d" % (os.path.relpath(fp, d), os.path.getsize(fp)))
