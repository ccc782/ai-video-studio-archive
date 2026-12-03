import os, sqlite3, glob, json
root = os.path.expandvars(r"%LOCALAPPDATA%\ADuDir")
dbs = []
for d, _, fs in os.walk(root):
    for f in fs:
        if f.endswith((".sqlite3", ".db", ".sqlite")):
            dbs.append(os.path.join(d, f))
print("发现数据库", len(dbs))
for p in sorted(dbs, key=os.path.getsize, reverse=True)[:12]:
    print(f"  {os.path.getsize(p):>10,}  {p.replace(root,'~')}")
print()
for p in sorted(dbs, key=os.path.getsize, reverse=True)[:6]:
    print("="*70)
    print(os.path.basename(p), f"({os.path.getsize(p):,} B)")
    try:
        c = sqlite3.connect(f"file:{p}?mode=ro", uri=True)
        tabs = [r[0] for r in c.execute("select name from sqlite_master where type='table' order by name")]
        for t in tabs:
            try:
                cols = c.execute(f"pragma table_info('{t}')").fetchall()
                n = c.execute(f"select count(*) from '{t}'").fetchone()[0]
                sig = ", ".join(f"{x[1]}:{x[2]}" for x in cols)
                print(f"  [{t}] rows={n}  ({sig[:300]})")
            except Exception as e:
                print(f"  [{t}] <{e}>")
        c.close()
    except Exception as e:
        print("  open failed:", e)
