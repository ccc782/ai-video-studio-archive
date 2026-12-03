import json, os
p = r"C:\AI Video Studio工程参考\_rea_out\main.evidence.json"
raw = open(p, "rb").read()
for enc in ("utf-16", "utf-8-sig", "utf-8"):
    try:
        d = json.loads(raw.decode(enc)); print("decoded as", enc); break
    except Exception as e:
        err = e
else:
    raise SystemExit(f"decode failed: {err}")

def shape(v, depth=0):
    if isinstance(v, dict):
        return {k: shape(x, depth+1) for k, x in list(v.items())[:12]}
    if isinstance(v, list):
        return [f"list[{len(v)}]", shape(v[0], depth+1) if v else None]
    s = str(v)
    return s[:70]

print(json.dumps(shape(d), ensure_ascii=False, indent=1)[:4000])
