import json, hashlib, random
m = json.load(open(r"C:\AI Video Studio工程参考\ADu-preserved\MANIFEST.json", encoding="utf-8"))
rows = [r for r in m["files"] if r["path"].endswith((".py",".mjs"))]
random.seed(3)
ok = 0
for r in random.sample(rows, 5):
    p = r"C:\AI Video Studio工程参考\ADu-preserved\\" + r["path"].replace("/","\\")
    h = hashlib.sha256(open(p,"rb").read()).hexdigest()
    good = h == r["sha256"]; ok += good
    print(f"  {'OK ' if good else 'BAD'} {r['path'][:66]}  {r['bytes']:,}B")
print(f"抽检 {ok}/5 一致 · 清单共 {m['totals']['files']} 文件 / {m['totals']['bytes']/1048576:.1f} MB")
