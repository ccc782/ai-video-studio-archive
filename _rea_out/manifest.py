import os, json, hashlib, time
ROOT = r"C:\AI Video Studio工程参考\ADu-preserved"
def sha(p, buf=1<<20):
    h = hashlib.sha256()
    with open(p,"rb") as f:
        while True:
            b = f.read(buf)
            if not b: break
            h.update(b)
    return h.hexdigest()
rows, total = [], 0
for dp, dns, fns in os.walk(ROOT):
    for fn in fns:
        if fn == "MANIFEST.json": continue
        p = os.path.join(dp, fn)
        s = os.path.getsize(p); total += s
        rows.append({"path": os.path.relpath(p, ROOT).replace("\\","/"),
                     "bytes": s, "sha256": sha(p)})
rows.sort(key=lambda x: x["path"])
by = {}
for r in rows:
    ext = os.path.splitext(r["path"])[1].lower() or "(none)"
    by[ext] = by.get(ext, 0) + 1
man = {"generated": time.strftime("%Y-%m-%dT%H:%M:%S"),
       "source": r"C:\Users\xinwang\AppData\Local\Programs\ADu Director",
       "app_version": "1.5.3",
       "totals": {"files": len(rows), "bytes": total},
       "by_extension": dict(sorted(by.items(), key=lambda kv: -kv[1])),
       "files": rows}
json.dump(man, open(os.path.join(ROOT,"MANIFEST.json"),"w",encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{len(rows)} 文件 / {total/1048576:.1f} MB")
print("扩展名分布:", man["by_extension"])
print(f"MANIFEST {os.path.getsize(os.path.join(ROOT,'MANIFEST.json'))/1024:.0f} KB")
