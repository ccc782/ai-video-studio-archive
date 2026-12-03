import json
p = r"C:\AI Video Studio工程参考\_rea_out\runtime.evidence.json"
d = json.loads(open(p,"rb").read().decode("utf-16"))
nodes = d["normalized_result"]["graph"]["nodes"]
def props(n):
    o = {}
    for ob in n.get("observations", []): o.update(ob.get("properties") or {})
    return o
def ev(n):
    for ob in n.get("observations", []):
        e = ob.get("evidence") or {}
        return (e.get("authority"), e.get("confidence"))
    return (None, None)

print("=== endpoint (18) ===")
for n in nodes:
    if n["kind"] != "endpoint": continue
    pr = props(n)
    print(f"  {pr.get('method','?'):6} {pr.get('url') or pr.get('path') or pr.get('value')}  {ev(n)}")

print("\n=== url-scheme / protocol ===")
for n in nodes:
    if n["kind"] in ("url-scheme",):
        print("  ", props(n), ev(n))

print("\n=== browser-window (6) ===")
for n in nodes:
    if n["kind"] != "browser-window": continue
    pr = props(n)
    keep = {k: v for k, v in pr.items() if k in
            ("name","url","preload","frame","sandbox","contextIsolation","nodeIntegration","webSecurity","webPreferences","partition","show")}
    print("  ", json.dumps(keep, ensure_ascii=False)[:260])
