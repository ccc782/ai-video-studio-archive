import json, os
p = r"C:\Users\xinwang\AppData\Local\Programs\ADu Director\resources\contracts\motion\motion.schema.json"
d = json.load(open(p, encoding="utf-8"))
print("title:", d.get("title"), "| $id:", d.get("$id"))
props = d.get("properties", {})
print("顶层属性:", len(props))
for k, v in props.items():
    t = v.get("type") or ("ref:" + v.get("$ref","").split("/")[-1] if "$ref" in v else "?")
    req = v.get("required")
    print(f"  {k:24s} {str(t):28s} {'REQ=' + ','.join(req) if req else ''}")
print("\n$defs:", len(d.get("$defs", {})))
print(", ".join(sorted(d.get("$defs", {}).keys())))

# 技能包
pk = r"C:\AI Video Studio工程参考\_rea_out\ar\dist-electron\assistant-skills.pack"
raw = open(pk, "rb").read()
print("\npack 大小", len(raw), "头 64 字节:", raw[:64])
try:
    j = json.loads(raw.decode("utf-8"))
    print("pack 是 JSON, keys:", list(j.keys())[:10])
except Exception as e:
    print("非 JSON:", e)
