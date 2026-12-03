import json
p = r"C:\AI Video Studio工程参考\_rea_out\main.evidence.json"
d = json.loads(open(p,"rb").read().decode("utf-16"))
nr = d["normalized_result"]; g = nr["graph"]
nodes = g["nodes"]

def prop(n, k, default=None):
    for o in n.get("observations", []):
        v = (o.get("properties") or {}).get(k)
        if v is not None: return v
    return default

print("=== summary ===")
print(json.dumps(nr["summary"], ensure_ascii=False)[:1200])
print("\n=== statistics ===")
print(json.dumps(nr["statistics"], ensure_ascii=False)[:900])
print("\n=== route_inventory ===")
print(json.dumps(nr["route_inventory"], ensure_ascii=False)[:1500])

print("\n=== ipc-channel (60) ===")
chs = sorted({prop(n,"channel") or prop(n,"name") for n in nodes if n["kind"]=="ipc-channel"} - {None})
print(len(chs)); print(", ".join(chs))

print("\n=== ipc-handler (42) ===")
hs = []
for n in nodes:
    if n["kind"]!="ipc-handler": continue
    hs.append((prop(n,"channel") or prop(n,"name"), prop(n,"path") or prop(n,"file")))
for a,b in sorted(hs, key=lambda x: str(x[0]))[:45]:
    print(f"  {a}   <- {b}")

print("\n=== context-bridge-api ===")
for n in nodes:
    if n["kind"]=="context-bridge-api":
        print(json.dumps([{k:v for k,v in (o.get("properties") or {}).items() if k in ("path","name","global","api","members","target")} for o in n.get("observations",[])], ensure_ascii=False)[:2000])

print("\n=== limitations ===")
for l in nr["limitations"][:13]:
    print(" -", str(l)[:160])
