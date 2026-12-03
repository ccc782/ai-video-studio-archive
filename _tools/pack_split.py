"""分卷打包：每个分类单独 tar.zst，避免单归档过大导致 pax 截断。"""
import os, subprocess, time

BASE = r"C:\AI Video Studio工程参考"
PKG = "ChatCut逆向包"
OUT = os.path.join(BASE, "ChatCut逆向包-分卷")

os.makedirs(OUT, exist_ok=True)

# 按体积排序，大的单独一包
groups = [
    ("01-报告", ["01-报告"]),
    ("02-IPC面", ["02-IPC面"]),
    ("03-Flux引擎", ["03-Flux引擎"]),
    ("04-插件SDK", ["04-插件SDK"]),
    ("05-图谱统计", ["05-图谱统计"]),
    ("06-证据包", ["06-证据包"]),
    ("07-源码", ["07-源码"]),
    ("08-清单", ["08-清单"]),
    ("09-插件SDK", ["09-插件SDK"]),
    ("10-Flux运行时", ["10-Flux运行时"]),
    ("11-脚本", ["11-脚本"]),
    ("12-工具-Node24.22.3", ["12-工具-Node24.22.3"]),
    ("13-工具-REA源码", ["13-工具-REA源码"]),
]

results = []
for name, members in groups:
    out = os.path.join(OUT, name + ".tar.zst")
    if os.path.exists(out):
        os.remove(out)
    t0 = time.time()
    cmd = ["tar", "--zstd", "-cf", out, "-C", os.path.join(BASE, PKG)] + members
    r = subprocess.run(cmd, capture_output=True)
    el = time.time() - t0
    if r.returncode != 0:
        print("  FAIL %-24s %s" % (name, (r.stderr or b"").decode("utf-8", "replace")[:200]))
        continue
    sz = os.path.getsize(out) / 1048576
    # 立即校验
    v = subprocess.run(["tar", "--zstd", "-tf", out], capture_output=True)
    n = len((v.stdout or b"").decode("utf-8", "replace").splitlines())
    ok = "OK" if v.returncode == 0 else "TRUNC"
    print("  %-24s %8.1f MB  %5d entries  %-5s %5.1fs" % (name, sz, n, ok, el))
    results.append({"name": name, "mb": round(sz, 1), "entries": n, "ok": ok})

print("\n%d/%d 成功" % (sum(1 for r in results if r["ok"] == "OK"), len(groups)))
total = sum(r["mb"] for r in results)
print("总计: %.1f MB" % total)
