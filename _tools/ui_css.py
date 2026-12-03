"""UI 深挖三：CSS 体系、设计令牌、可还原性评估。"""
import json, os, re, collections

UI = r"C:\AI Video Studio工程参考\chatcut_ui\out\renderer"
OUT = r"C:\AI Video Studio工程参考\chatcut_ui\_analysis"
assets = os.path.join(UI, "assets")

report = {}

# 1. CSS 变量（设计令牌）
css = open(os.path.join(assets, "index-DvCr_hJU.css"), encoding="utf-8", errors="replace").read()
vars_ = sorted(set(re.findall(r'(--[a-z0-9-]+)\s*:', css)))
print("== CSS 设计令牌 %d 个 ==" % len(vars_))
for v in vars_[:45]:
    print("  ", v)

# 2. 主题模式
themes = sorted(set(re.findall(r'\.(?:dark|light|theme-[a-z]+)\b', css)))
print("\n== 主题选择器 ==", themes[:10])

# 3. Tailwind 痕迹
tw = collections.Counter()
for pat in ["flex", "grid", "absolute", "rounded", "bg-", "text-", "border-", "shadow-"]:
    tw[pat] = len(re.findall(r'\.' + re.escape(pat), css))
print("\n== 样式体系痕迹 ==")
print(json.dumps(tw, indent=1))

# 4. 可还原性评估：找 sourcemap 引用
maps = []
for fn in os.listdir(assets):
    if not fn.endswith(".js"):
        continue
    src = open(os.path.join(assets, fn), encoding="utf-8", errors="replace").read()
    if "sourceMappingURL" in src:
        maps.append(fn)
print("\n== 带 sourcemap 引用的 bundle ==", maps if maps else "无")

# 5. 变量名保留度（可读性指标）
ed = open(os.path.join(assets, "editor-B6cWT3tK.js"), encoding="utf-8", errors="replace").read()
long_names = len(re.findall(r'\b[a-z][a-zA-Z]{12,}\b', ed))
short_names = len(re.findall(r'\b[a-z]{1,2}\b', ed))
print("\n== 可读性指标 (editor bundle) ==")
print("  长变量名(13+):", long_names)
print("  短变量名(1-2):", short_names)
print("  组件函数名保留:", len(re.findall(r'function [A-Z][A-Za-z0-9_]{3,}\(', ed)))

# 6. i18n 键（界面文案）
keys = sorted(set(re.findall(r'id:\s*"([A-Za-z0-9]{6})"', ed)))
print("\n== i18n 文案键 %d 个 ==" % len(keys))

report.update({
    "cssVars": vars_, "themes": themes, "tailwindHints": dict(tw),
    "bundlesWithSourcemap": maps,
    "readability": {"longNames": long_names, "shortNames": short_names},
    "i18nKeyCount": len(keys),
})
json.dump(report, open(os.path.join(OUT, "ui-css.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote ui-css.json")
