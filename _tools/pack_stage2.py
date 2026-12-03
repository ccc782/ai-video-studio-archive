"""第二阶段：按功能拆分源码，并抽取插件 SDK 完整包。"""
import json, os, shutil

BASE = r"C:\AI Video Studio工程参考"
PKG = os.path.join(BASE, "ChatCut逆向包")
RAW = os.path.join(BASE, "chatcut_full", "_raw")

# ---------- 07 源码：按 out 子目录分类 ----------
SRC_MAP = {
    "07-源码/主进程": ["out/main"],
    "07-源码/预加载": ["out/preload"],
    "07-源码/渲染层": ["out/renderer"],
}
for folder, srcs in SRC_MAP.items():
    for rel in srcs:
        src = os.path.join(RAW, rel.replace("/", os.sep))
        if not os.path.isdir(src):
            print("MISS dir:", rel)
            continue
        dst = os.path.join(PKG, folder, rel.split("/")[-1])
        if os.path.exists(dst):
            shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(src, dst)
        n = sum(len(f) for _, _, f in os.walk(dst))
        s = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(dst) for f in fs)
        print("  %-24s %5d files %8.1f MB" % (folder, n, s / 1048576))

# ---------- 08 清单：package.json 等 ----------
d = os.path.join(PKG, "08-清单")
os.makedirs(d, exist_ok=True)
for fn in ["package.json", "build-provenance.json", "codex-runtime-manifest.json",
           "runtime-dependency-manifest.json"]:
    src = os.path.join(RAW, fn)
    if os.path.exists(src):
        shutil.copy2(src, os.path.join(d, fn))
        print("  manifest: %-34s %8.1f KB" % (fn, os.path.getsize(src) / 1024))

# ---------- 09 插件SDK：完整 kit ----------
KIT_SRC = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills\plugin-authoring"
KIT_DST = os.path.join(PKG, "09-插件SDK")
if os.path.isdir(KIT_SRC):
    if os.path.exists(KIT_DST):
        shutil.rmtree(KIT_DST, ignore_errors=True)
    shutil.copytree(KIT_SRC, KIT_DST)
    n = sum(len(f) for _, _, f in os.walk(KIT_DST))
    s = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(KIT_DST) for f in fs)
    print("  plugin SDK: %d files %.1f MB" % (n, s / 1048576))

# ---------- 10 Flux运行时清单 ----------
FLUX_SRC = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\flux"
FLUX_DST = os.path.join(PKG, "10-Flux运行时")
os.makedirs(FLUX_DST, exist_ok=True)
n = 0
for fn in os.listdir(FLUX_SRC):
    fp = os.path.join(FLUX_SRC, fn)
    if not os.path.isfile(fp):
        continue
    # 只拿清单和 runtime js，不要 DLL 和纹理
    if fn.endswith((".json", "-runtime.js", ".cube")):
        shutil.copy2(fp, os.path.join(FLUX_DST, fn))
        n += 1
print("  flux manifests+runtimes: %d files" % n)
