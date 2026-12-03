"""全量导出：所有 SKILL.md + references 全文，生成分类 markdown。"""
import json, os, re

SK = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills"
OUT = r"C:\AI Video Studio工程参考\chatcut_full_export"
os.makedirs(OUT, exist_ok=True)

def read(p):
    try:
        return open(p, encoding="utf-8", errors="replace").read()
    except Exception:
        return ""

# 分类
CATS = {
    "剪辑核心": ["talking-head-guide", "multicam-sync", "transcription",
                "caption-template-impl", "visual-analysis", "recreate-a-video",
                "viral-video-cloner"],
    "生成类": ["video-gen", "image-gen", "music", "voice", "voice-isolation",
              "lipsync", "digital-human", "video-translation"],
    "动效图形": ["create-motion-graphics", "motion-graphic-gen",
                "create-pixel-processor", "audio-processing-gen"],
    "商业场景": ["ugc-ad-guide", "app-promo-guide", "short-film-guide",
                "short-drama", "replace-background"],
    "系统能力": ["widget-forms", "skill-creator", "plugin-authoring",
                "web-browser", "doctor", "product-help", "media-offer",
                "auto-screen-recorder"],
}

all_skills = {}
for name in sorted(os.listdir(SK)):
    d = os.path.join(SK, name)
    if not os.path.isdir(d):
        continue
    md = os.path.join(d, "SKILL.md")
    if not os.path.exists(md):
        continue
    all_skills[name] = {
        "dir": d,
        "skill_md": read(md),
        "refs": {},
        "scripts": [],
    }
    # references
    rd = os.path.join(d, "references")
    if os.path.isdir(rd):
        for fn in sorted(os.listdir(rd)):
            fp = os.path.join(rd, fn)
            if os.path.isfile(fp):
                all_skills[name]["refs"][fn] = read(fp)
    # scripts
    sd = os.path.join(d, "scripts")
    if os.path.isdir(sd):
        for root, _dd, fns in os.walk(sd):
            for fn in fns:
                all_skills[name]["scripts"].append(
                    os.path.relpath(os.path.join(root, fn), d).replace("\\", "/"))

# 统计
print("=== 全量统计 ===")
total_skill = total_ref = 0
for name, s in all_skills.items():
    sk_len = len(s["skill_md"])
    ref_len = sum(len(v) for v in s["refs"].values())
    total_skill += sk_len
    total_ref += ref_len
    print("  %-26s SKILL %7d  refs %2d/%8d  scripts %d" % (
        name, sk_len, len(s["refs"]), ref_len, len(s["scripts"])))
print("\nSKILL 合计: %d 字节 (%.0f KB)" % (total_skill, total_skill/1024))
print("refs 合计: %d 字节 (%.0f KB)" % (total_ref, total_ref/1024))
print("总计: %.0f KB" % ((total_skill+total_ref)/1024))

# 逐类生成 markdown
for cat, names in CATS.items():
    lines = ["# %s\n" % cat, ""]
    for name in names:
        if name not in all_skills:
            continue
        s = all_skills[name]
        lines.append("\n---\n")
        lines.append("## %s\n" % name)
        lines.append(s["skill_md"])
        for fn, content in s["refs"].items():
            lines.append("\n### references/%s\n" % fn)
            lines.append(content)
    fn_out = os.path.join(OUT, "SKILL-%s.md" % cat)
    open(fn_out, "w", encoding="utf-8").write("\n".join(lines))
    print("wrote %s (%.0f KB)" % (os.path.basename(fn_out), os.path.getsize(fn_out)/1024))

# 索引
idx = {"skills": {}, "categories": CATS}
for name, s in all_skills.items():
    idx["skills"][name] = {
        "skillBytes": len(s["skill_md"]),
        "refs": {k: len(v) for k, v in s["refs"].items()},
        "scripts": s["scripts"],
    }
json.dump(idx, open(os.path.join(OUT, "index.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote index.json")
