"""分析 flux 的 Electron 平台层：launcher、headless-renderer、main。"""
import os, re

PKG = r"C:\AI Video Studio工程参考\chatcut_flux_pkg"
EL = os.path.join(PKG, "dist", "platforms", "electron")

for fn in ["launcher.js", "headless-renderer.js", "renderer-client.js", "surface.js"]:
    p = os.path.join(EL, fn)
    if not os.path.exists(p):
        continue
    src = open(p, encoding="utf-8", errors="replace").read()
    print("\n" + "=" * 70)
    print("### %s (%d 字节) ###" % (fn, len(src)))
    print("=" * 70)
    print(src[:3000])
