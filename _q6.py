import json
p = r"C:\AI Video Studio工程参考\_rea_out\exposure2.json"
d = json.loads(open(p, encoding="utf-8").read())
ch = d["normalized_result"]["checks"]
print(f"checks: {len(ch)}")
for c in ch:
    print(f"  {c['id']:42s} {c['status']:<14} {c.get('confidence') or '':10s} {c.get('severity') or ''}")
print("\nsummary:", json.dumps(d["normalized_result"].get("summary"), ensure_ascii=False)[:400])
