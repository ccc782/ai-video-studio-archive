import json
p = r"C:\AI Video Studio工程参考\_rea_out\main.evidence.json"
d = json.loads(open(p,"rb").read().decode("utf-16"))
nr = d["normalized_result"]; nodes = nr["graph"]["nodes"]

# 完整暴露面
for n in nodes:
    if n["kind"] != "context-bridge-api": continue
    for o in n.get("observations", []):
        pr = o.get("properties") or {}
        mem = pr.get("members") or []
        if mem:
            print("exposed global:", pr.get("global") or pr.get("name") or "electronAPI")
            print("members:", len(mem))
            for i in range(0, len(mem), 4):
                print("   " + "  ".join(mem[i:i+4]))
            print("evidence:", (o.get("evidence") or {}).get("authority"),
                  (o.get("evidence") or {}).get("state"),
                  (o.get("evidence") or {}).get("confidence"))

# JS 模块
mods = []
for n in nodes:
    if n["kind"] != "javascript-module": continue
    for o in n.get("observations", []):
        pr = o.get("properties") or {}
        if pr.get("path"): mods.append((pr["path"], pr.get("format") or pr.get("module_format") or ""))
print("\n=== javascript-module ===", len(mods))
for a,b in sorted(set(mods))[:40]: print(f"  {b:6} {a}")
