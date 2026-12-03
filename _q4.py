import json, collections
p = r"C:\AI Video Studio工程参考\_rea_out\runtime.evidence.json"
d = json.loads(open(p,"rb").read().decode("utf-16"))
nr = d["normalized_result"]
print("=== summary ===");   print(json.dumps(nr["summary"], ensure_ascii=False))
print("\n=== statistics ==="); print(json.dumps(nr["statistics"], ensure_ascii=False))
nodes = nr["graph"]["nodes"]
print("\n=== node kinds ==="); print(collections.Counter(n["kind"] for n in nodes).most_common())

def props(n):
    out = {}
    for o in n.get("observations", []):
        out.update(o.get("properties") or {})
    return out

print("\n=== ipc-handler（带位置）===")
h = [(props(n).get("channel") or props(n).get("name"), props(n).get("path"))
     for n in nodes if n["kind"] == "ipc-handler"]
print("handlers:", len(h))
for c, pth in sorted(h, key=lambda x: str(x[0])):
    print(f"  {c}")

print("\n=== ipc-channel 总数 ===")
print(len({props(n).get("channel") or props(n).get("name") for n in nodes if n["kind"]=="ipc-channel"}))
