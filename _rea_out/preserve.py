# -*- coding: utf-8 -*-
"""全量归档：把 ADu Director 里所有「代码与契约」原样复制出来，逐文件 SHA-256。

跳过的是纯运行时/第三方二进制（Python 解释器、node_modules、.wasm 等），
跳过的也会在 MANIFEST 里留一行 + 原因，不做静默丢弃。
"""
import os, shutil, hashlib, json, time

SRC_ROOT = r"C:\Users\xinwang\AppData\Local\Programs\ADu Director"
RES = os.path.join(SRC_ROOT, "resources")
DST = r"C:\AI Video Studio工程参考\ADu-preserved"

# 要原样保留的目录（相对 resources）
KEEP_DIRS = [
    "backend",                    # 577 个 Python 模块
    "contracts",                  # JSON Schema / 示例
    "deep-agent/instructions",    # agent 系统提示词
    "deep-agent/plugin",          # agent 插件
    "home-v2",                    # 首屏目录（含 catalog.json）
    "custom-motion-check",
    "motion-studio/src",          # 引擎 165 个 ESM
    "motion-studio/studio",       # 引擎服务端/客户端
    "motion-studio/lib",
    "motion-studio/bin",
    "motion-studio/desktop",
    "licenses",
]
# 要原样保留的单文件
KEEP_FILES = [
    "app-update.yml", "python-deps-hash.txt",
    "motion-studio/SPEC.md", "motion-studio/MANUAL.md",
    "motion-studio/ADUDIR_KEYFRAMES.md", "motion-studio/README.md",
    "motion-studio/package.json", "motion-studio/adudir-engine.mjs",
    "motion-studio/adudir-rules.default.json", "motion-studio/BUILD.json",
    "motion-studio/THIRD_PARTY_NOTICES.md",
    "deep-agent/opencode.lock.json",
]
# 只按扩展名保留（用于 node_modules 里我们真的要的那几个）
SKIP_DIR_NAMES = {"node_modules", "python", "__pycache__", ".git", "dist"}

def sha256(p, buf=1 << 20):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        while True:
            b = f.read(buf)
            if not b: break
            h.update(b)
    return h.hexdigest()

manifest, skipped = [], []
total = 0

def copy_one(src, dst):
    global total
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)
    size = os.path.getsize(src)
    total += size
    manifest.append({"path": os.path.relpath(dst, DST).replace("\\", "/"),
                     "bytes": size, "sha256": sha256(dst)})

for rel in KEEP_DIRS:
    root = os.path.join(RES, rel.replace("/", os.sep))
    if not os.path.isdir(root):
        skipped.append({"path": rel, "reason": "目录不存在"})
        continue
    for dp, dns, fns in os.walk(root):
        dns[:] = [d for d in dns if d not in SKIP_DIR_NAMES]
        for fn in fns:
            sp = os.path.join(dp, fn)
            rp = os.path.relpath(sp, RES)
            # 第三方的 .so/.pyd/.dll/.exe/.wasm 只登记不复制
            ext = os.path.splitext(fn)[1].lower()
            if ext in (".so", ".pyd", ".dll", ".exe", ".node", ".wasm", ".a", ".lib"):
                skipped.append({"path": rp.replace("\\", "/"),
                                "reason": f"二进制({ext})", "bytes": os.path.getsize(sp)})
                continue
            copy_one(sp, os.path.join(DST, rp.replace(os.sep, "/")))

for rel in KEEP_FILES:
    sp = os.path.join(RES, rel.replace("/", os.sep))
    if os.path.isfile(sp):
        copy_one(sp, os.path.join(DST, rel.replace("/", "/")))
    else:
        skipped.append({"path": rel, "reason": "文件不存在"})

# app.asar 里的代码：解出来的主进程/渲染进程 bundle
ASAR_OUT = os.path.join(DST, "_asar")
for dp, dns, fns in os.walk(ASAR_OUT):
    for fn in fns:
        p = os.path.join(dp, fn)
        manifest.append({"path": os.path.relpath(p, DST).replace("\\", "/"),
                         "bytes": os.path.getsize(p), "sha256": sha256(p)})
        total += os.path.getsize(p)

man = {
    "generated": time.strftime("%Y-%m-%dT%H:%M:%S"),
    "source_root": SRC_ROOT,
    "app_version": "1.5.3",
    "files": sorted(manifest, key=lambda x: x["path"]),
    "skipped": sorted(skipped, key=lambda x: x["path"]),
    "totals": {"files": len(manifest), "bytes": total,
               "skipped": len(skipped)},
}
p = os.path.join(DST, "MANIFEST.json")
json.dump(man, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"保留 {len(manifest)} 文件 / {total/1048576:.1f} MB")
print(f"登记跳过 {len(skipped)} 条")
print("MANIFEST:", p, f"{os.path.getsize(p)/1024:.0f} KB")