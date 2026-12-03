import json
p = r"C:\Users\xinwang\AppData\Local\Programs\ADu Director\resources\contracts\motion\motion.schema.json"
d = json.load(open(p, encoding="utf-8"))
defs = d["$defs"]

def show(name, depth=0, maxd=2):
    node = defs.get(name)
    if not node: return
    props = node.get("properties", {})
    req = set(node.get("required", []))
    print("  "*depth + f"[{name}] ({len(props)} 字段)")
    for k, v in props.items():
        t = v.get("type")
        ref = v.get("$ref","").split("/")[-1]
        items = v.get("items", {}).get("$ref","").split("/")[-1] if isinstance(v.get("items"), dict) else ""
        desc = (v.get("description") or "")[:56]
        mark = "*" if k in req else " "
        print("  "*depth + f"  {mark}{k:22s} {(t or ('ref:'+ref) or ('arr:'+items)):26s} {desc}")
        if depth < maxd and (ref in defs or items in defs):
            show(ref or items, depth+2, maxd)

for root in ("filmPlan","cue","anchor","continuity","tracking","audioPlan","narrationMaster","group","mutation"):
    show(root); print()

pk = r"C:\AI Video Studio工程参考\_rea_out\ar\dist-electron\assistant-skills.pack"
raw = open(pk, "rb").read()
print("pack", len(raw), "bytes, head:", raw[:48])
try:
    j = json.loads(raw.decode("utf-8"))
    print("JSON keys:", list(j.keys()))
    if "skills" in j: print("skills:", [s.get("name") for s in j["skills"]])
except Exception as e:
    print("not json:", e)
