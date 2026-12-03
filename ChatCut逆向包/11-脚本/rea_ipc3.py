"""从 handler key 提取通道名，按 main/renderer 分类，还原完整 IPC 面。"""
import json, os, collections, re

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
BUNDLE = os.path.join(REA_DIR, "evidence-main.json")

raw = open(BUNDLE, "rb").read()
txt = raw.decode("utf-16") if raw[:2] in (b"\xfe\xff", b"\xff\xfe") else raw.decode("utf-8-sig")
d = json.loads(txt)
nr = d["records"][0]["normalized_result"]
nodes = nr["graph"]["nodes"]

PATTERN = re.compile(r"^(main|renderer):(handle|on|send|invoke):(.+?):(\d+):(\d+)-\d+:\d+$")

handlers = []
for n in nodes:
    if n.get("kind") != "ipc-handler":
        continue
    key = n.get("identity", {}).get("key", "")
    try:
        parts = json.loads(key)
    except Exception:
        continue
    if len(parts) != 2:
        continue
    f, k = parts
    m = PATTERN.match(k)
    if not m:
        continue
    side, op, chan, line, col = m.groups()
    handlers.append({
        "file": f, "side": side, "op": op,
        "channel": chan, "line": int(line), "col": int(col),
    })

print("解析出 %d 条 IPC 记录" % len(handlers))

# 按 side 统计
print("\n=== 按方向 ===")
for k, v in collections.Counter((h["side"], h["op"]) for h in handlers).most_common():
    print("  %-10s %-8s %d" % (k[0], k[1], v))

# 通道名去重
chans = collections.defaultdict(lambda: {"main": 0, "renderer": 0, "files": set(), "lines": []})
for h in handlers:
    c = chans[h["channel"]]
    c[h["side"]] += 1
    c["files"].add(h["file"])
    c["lines"].append((h["file"], h["line"]))

print("\n=== 唯一通道 %d ===" % len(chans))
# 分类：常量名 vs 字面量
const_names = [k for k in chans if k.isupper() or "_CHANNEL" in k or "_CHANNELS" in k]
literals = [k for k in chans if k not in const_names]
print("  常量引用: %d" % len(const_names))
print("  字面量: %d" % len(literals))

print("\n=== 字面量通道（可直接看到名字）===")
for c in sorted(literals)[:80]:
    v = chans[c]
    print("  %-52s main=%d renderer=%d" % (c, v["main"], v["renderer"]))

print("\n=== 常量通道（需查定义）===")
for c in sorted(const_names)[:60]:
    v = chans[c]
    print("  %-52s main=%d renderer=%d" % (c, v["main"], v["renderer"]))

out = {
    "totalRecords": len(handlers),
    "uniqueChannels": len(chans),
    "channels": {k: {"main": v["main"], "renderer": v["renderer"],
                     "files": sorted(v["files"])} for k, v in chans.items()},
    "records": handlers,
}
json.dump(out, open(os.path.join(REA_DIR, "ipc-full.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote ipc-full.json")
