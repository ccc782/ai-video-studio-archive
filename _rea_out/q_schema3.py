import json
p = r"C:\Users\xinwang\AppData\Local\Programs\ADu Director\resources\contracts\motion\motion.schema.json"
d = json.load(open(p, encoding="utf-8"))
defs = d["$defs"]

def typ(v):
    if "$ref" in v: return "ref:" + v["$ref"].split("/")[-1]
    t = v.get("type")
    if t == "array":
        it = v.get("items", {})
        return "arr<" + (typ(it) if isinstance(it, dict) else "?") + ">"
    if t is None:
        if "oneOf" in v: return "oneOf(%d)" % len(v["oneOf"])
        if "anyOf" in v: return "anyOf(%d)" % len(v["anyOf"])
        return "?"
    return str(t)

for name in ("cue","anchor","tracking","audioPlan","narrationMaster","group","mutation","asset","fontBinding","previewRequest"):
    node = defs.get(name) or {}
    props = node.get("properties", {})
    req = set(node.get("required", []))
    print(f"=== {name} ({len(props)} 字段) ===")
    for k, v in props.items():
        print(f"  {'*' if k in req else ' '}{k:24s} {typ(v):30s} {(v.get('description') or '')[:60]}")
    print()

pk = r"C:\AI Video Studio工程参考\_rea_out\ar\dist-electron\assistant-skills.pack"
raw = open(pk,"rb").read()
print("pack", len(raw), "bytes; head:", raw[:40])
try:
    j = json.loads(raw.decode("utf-8")); print("JSON keys:", list(j.keys()))
except Exception as e:
    print("not json:", e)
