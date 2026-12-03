import json, collections
p = r"C:\AI Video Studio工程参考\_rea_out\main.evidence.json"
d = json.loads(open(p,"rb").read().decode("utf-16"))
nr = d["normalized_result"]
print("normalized_result keys:", list(nr.keys()))
g = nr.get("graph", {})
print("graph keys:", list(g.keys()))
nodes = g.get("nodes", [])
print("nodes:", len(nodes), " edges:", len(g.get("edges", []) or []))
print("kinds:", collections.Counter(n.get("kind") for n in nodes).most_common())
for k in nr:
    v = nr[k]
    if isinstance(v,(list,dict)) and k!="graph":
        print(f"  {k}: {len(v)}")
