"""把 IPC 面整理成按命名空间分组的可读文档。"""
import json, os, collections, re

REA_DIR = r"C:\AI Video Studio工程参考\chatcut_rea"
d = json.load(open(os.path.join(REA_DIR, "ipc-full.json"), encoding="utf-8"))
chans = d["channels"]

# 按命名空间前缀分组
groups = collections.defaultdict(list)
for name, meta in chans.items():
    raw = name.strip("`")
    # 常量引用：取前缀
    if "_CHANNEL" in raw:
        ns = raw.split("_CHANNEL")[0].lower()
    elif ":" in raw:
        ns = raw.split(":")[0]
    else:
        ns = "(other)"
    groups[ns].append((name, meta))

print("=== IPC 命名空间 %d ===" % len(groups))
for ns in sorted(groups, key=lambda k: -len(groups[k])):
    print("  %-28s %3d" % (ns, len(groups[ns])))

# 生成 markdown
lines = ["# ChatCut IPC 面（REA 静态提取）", ""]
lines.append("来源：REA `analyze_javascript_application` 证据包")
lines.append("")
lines.append("总计 **%d** 条记录，**%d** 个唯一通道。" % (d["totalRecords"], d["uniqueChannels"]))
lines.append("")
lines.append("方向分布：main.handle 309 / renderer.on 84 / main.on 22")
lines.append("")

for ns in sorted(groups, key=lambda k: (-len(groups[k]), k)):
    items = sorted(groups[ns])
    lines.append("## %s (%d)" % (ns, len(items)))
    lines.append("")
    lines.append("| 通道 | main | renderer | 文件 |")
    lines.append("|---|---|---|---|")
    for name, meta in items:
        files = ", ".join(f.split("/")[-1] for f in meta["files"])
        lines.append("| `%s` | %d | %d | %s |" % (name, meta["main"], meta["renderer"], files))
    lines.append("")

open(os.path.join(REA_DIR, "IPC-MAP.md"), "w", encoding="utf-8").write("\n".join(lines))
print("\nwrote IPC-MAP.md")

# 同时导出纯通道名清单
names = sorted(chans.keys())
open(os.path.join(REA_DIR, "ipc-channels.txt"), "w", encoding="utf-8").write("\n".join(names))
print("wrote ipc-channels.txt (%d)" % len(names))
