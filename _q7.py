import json
p = r"C:\AI Video Studio工程参考\_rea_out\exposure2.json"
raw = open(p, "rb").read()
for enc in ("utf-16", "utf-8-sig", "utf-8"):
    try:
        d = json.loads(raw.decode(enc)); break
    except Exception:
        continue
nr = d["normalized_result"]
ch = nr["checks"]
print("checks:", len(ch))
for c in ch:
    print(f"  {c['id']:40s} {c['status']:<15} {c.get('confidence') or '':9s} {c.get('severity') or ''}")
for k, v in nr.items():
    if k not in ("target", "checks"):
        print(f"\n{k}: {json.dumps(v, ensure_ascii=False)[:600]}")
