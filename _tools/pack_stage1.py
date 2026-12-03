"""按功能分类整理 ChatCut 逆向产物，准备打包。"""
import json, os, shutil

BASE = r"C:\AI Video Studio工程参考"
PKG = os.path.join(BASE, "ChatCut逆向包")

# 目标分类结构
LAYOUT = {
    "01-报告": [
        ("chatcut_rea/REA-REPORT.md", "REA-REPORT.md"),
    ],
    "02-IPC面": [
        ("chatcut_rea/IPC-MAP.md", "IPC-MAP.md"),
        ("chatcut_rea/ipc-channels.txt", "ipc-channels.txt"),
        ("chatcut_rea/ipc-full.json", "ipc-full.json"),
        ("chatcut_rea/facts-ipc.json", "facts-ipc.json"),
    ],
    "03-Flux引擎": [
        ("chatcut_rea/flux-2.0.6.json", "flux-2.0.6.json"),
    ],
    "04-插件SDK": [
        ("chatcut_rea/plugin-sdk.json", "plugin-sdk.json"),
    ],
    "05-图谱统计": [
        ("chatcut_rea/facts-summary.json", "facts-summary.json"),
        ("chatcut_rea/view-summary.json", "view-summary.json"),
        ("chatcut_rea/source-paths.json", "source-paths.json"),
    ],
    "06-证据包": [
        ("chatcut_rea/evidence-main.json", "evidence-main.json"),
    ],
}

os.makedirs(PKG, exist_ok=True)
copied = 0
total = 0

for folder, files in LAYOUT.items():
    d = os.path.join(PKG, folder)
    os.makedirs(d, exist_ok=True)
    for src_rel, dst_name in files:
        src = os.path.join(BASE, src_rel.replace("/", os.sep))
        if not os.path.exists(src):
            print("MISS:", src_rel)
            continue
        dst = os.path.join(d, dst_name)
        shutil.copy2(src, dst)
        sz = os.path.getsize(dst)
        copied += 1
        total += sz
        print("  %-30s -> %-28s %8.2f MB" % (src_rel, folder + "/" + dst_name, sz / 1048576))

print("\ncopied %d files, %.1f MB" % (copied, total / 1048576))
