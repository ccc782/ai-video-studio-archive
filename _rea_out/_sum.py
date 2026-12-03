import json, os, sys
p="main.evidence.json"
print("size MB", round(os.path.getsize(p)/1048576,1))
d=json.load(open(p,encoding="utf-8"))
print("top keys:", list(d.keys()))
for k,v in d.items():
    if isinstance(v,(list,dict)):
        n=len(v)
        print(f"  {k}: {type(v).__name__} len={n}")
    else:
        print(f"  {k}: {type(v).__name__} = {str(v)[:80]}")
