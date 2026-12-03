"""A video → template saved as a template (总负责 11-14, P3): the blueprint of a reference and what its slots ask for,
written as a generator template (adudir.generator/1, the same kind as September) under <out>/:

    motion.json            runtime generator/main.py (python, numpy), analysis adudir.footage-analysis/1 with layout
    guide.json             the plan / prepare commands MotionGit and ADu Director run, what the template asks for
    params.schema.json     the slots as parameters: each title's words (within the room the reference gave it), captions
    presets/default.json   the words the film was made with; presets/demo.json the same; presets/demo-analysis.json a
                           small made-up footage analysis (numbers only) the checks run the generator on
    schemas/analysis.schema.json   the footage analysis it takes (every field bounded; `layout`: where faces are, how
                           bright each part is — asked by this template only)
    generator/main.py + generator/video_reverse/ (this module's build, content and generator, frozen as they are now)
                           + generator/blueprint.json (measurements only: times, boxes, colours, numbers)
    README.md, LICENSES.md

Nothing of the reference's pictures, words or music is in it; its watermarks and logos are measured and never drawn.

    python -m video_reverse template <blueprint.json> --id <slug> --name <name> --out <dir> [--title "…"]… [--caption "…"]…
"""

from __future__ import annotations

import argparse
import json
import random
import re
import shutil
from pathlib import Path

from . import slots as slots_mod

HERE = Path(__file__).resolve().parent
FROZEN = ("__init__.py", "build.py", "content.py", "generator.py")   # what the generator runs (no OpenCV needed)
ID = re.compile(r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")


def _dump(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n")


def demo_analysis(n_clips: int = 6, seconds: float = 8.0, landscape: bool = True) -> dict:
    """A small footage analysis made up from a fixed seed (numbers only, no one's footage): what the template's checks
    run the generator on, twice, to see it gives the same files."""
    rnd = random.Random(1114)
    w, h = (1920, 1080) if landscape else (1080, 1920)
    clips = []
    for k in range(n_clips):
        rate, n = 4, int(seconds * 4)
        ser = {key: [rnd.randint(lo, hi) for _ in range(n)] for key, lo, hi in (
            ("sky", 0, 400), ("faces", 0, 1000), ("face_area", 0, 20), ("bright", 30000, 70000), ("colour", 20000, 60000),
            ("texture", 4000, 14000), ("cam", 0, 200), ("local", 0, 10), ("flow", 0, 600), ("forward", 0, 30),
            ("dx", -50, 50), ("roof", 0, 100), ("away", 0, 200))}
        m = int(seconds * 2)
        clips.append({
            "id": f"c{k + 1:03d}", "name": f"c{k + 1:03d}.mov", "duration": seconds, "video_duration": seconds, "width": w, "height": h,
            "fps": 30, "vfr": False, "audio": False, "hdr": False, "when": None, "alt": None, "scene": k, "frames": None,
            "rate": rate, "n": n, "series": ser,
            "look": {"rate": 2, "v": [[rnd.randint(-300, 300) for _ in range(16)] for _ in range(m)]},
            "faces640": [], "flags": [], "sound": None, "voice": None, "dup": None,
            "speech": {"language": None, "segments": []},
            "layout": {"rate": 2,
                       "faces": [[[400, 600, 520, 760]] if (k % 3 == 1 and i % 2 == 0) else [] for i in range(m)],
                       "bright": [[rnd.randint(200, 800) for _ in range(12)] for _ in range(m)],
                       "detail": [[rnd.randint(30, 200) for _ in range(12)] for _ in range(m)]},
        })
    return {"schema": "adudir.footage-analysis/1", "gps": None, "clips": clips}


def params_schema(d: dict) -> dict:
    """The slots (slots.describe) as parameters: each title's words within its room, the caption lines."""
    text = d.get("text") or []
    caps = d.get("captions") or []
    room = max([int(t.get("fits_chars") or 12) for t in text] or [12])
    lines = sum(int(c.get("lines") or 0) for c in caps)
    cap_room = max([int(c.get("fits_chars") or 20) for c in caps] or [20])
    props = {
        "titles": {"type": "array", "maxItems": max(1, len(text)), "title": "标题文字",
                   "description": "每个标题位放的字，按出现先后：" + "；".join(
                       f"第 {i + 1} 个 {t.get('from', 0):.1f}–{t.get('until', 0):.1f} 秒，放得下约 {int(t.get('fits_chars') or 12)} 个字" for i, t in enumerate(text)) if text else "这条参考没有标题",
                   "items": {"type": "string", "maxLength": max(4, room * 2)}},
    }
    if lines:
        props["captions"] = {"type": "array", "maxItems": lines, "title": "字幕",
                             "description": f"按先后的 {lines} 行字幕，每行约 {cap_room} 个字以内",
                             "items": {"type": "string", "maxLength": max(8, cap_room * 2)}}
    return {"$schema": "https://json-schema.org/draft/2020-12/schema", "type": "object", "additionalProperties": False, "properties": props}


def make_template(bp: dict, out: Path, tid: str, name: str, *, titles: list[str], captions: list[str], version: str = "1.0.0",
                  summary: str | None = None, preview: Path | None = None) -> dict:
    """`preview`: a film made from the template with the person's own footage (the project's render), kept as the
    template's demo video (previews/demo.mp4, which uploading needs)."""
    if not ID.match(tid):
        raise SystemExit("id: lowercase letters, digits and dashes, 3–64 long")
    if (out / "motion.json").exists():
        raise SystemExit(f"{out} already holds a template")
    d = slots_mod.describe(bp)
    src = bp["source"]
    from .build import frame_size
    W, H = frame_size(src)
    n_titles, n_lines = len(d.get("text") or []), sum(int(c.get("lines") or 0) for c in d.get("captions") or [])
    flash = sum(1 for s in bp.get("sections") or [] if s.get("kind") == "flash")
    what = summary or (f"照一段参考视频的节奏做的模板：{src.get('duration', 0):.0f} 秒，{len(bp.get('shots') or [])} 个镜头"
                       + (f"，{flash} 段快切" if flash else "") + (f"，{n_titles} 个标题" if n_titles else "")
                       + (f"，{n_lines} 行字幕" if n_lines else "") + "。用户的素材按蓝图挑镜头，标题躲开人脸、保证看得清。")
    out.mkdir(parents=True, exist_ok=True)
    _dump(out / "motion.json", {
        "format": "motiongit-template", "specVersion": "0.1.0-draft.1",
        "template": {"id": tid, "name": name, "version": version, "category": "life", "tags": ["参考视频", "节奏", "快剪"]},
        "output": {"width": W, "height": H, "fps": 30, "orientation": "portrait" if H > W else "landscape"},
        "runtime": {"profile": "adudir.generator/1", "entry": "generator/main.py", "language": "python", "languageVersion": ">=3.12", "requires": ["numpy>=2"]},
        "workflow": {"analysisSchema": "schemas/analysis.schema.json", "analyzer": "adudir.footage-analysis/1"},
        "parameters": {"schema": "params.schema.json", "defaultPreset": "presets/default.json"},
        "ai": {"guide": "guide.json", "summary": what, "authoring": {"tool": "adudir"}},
        "preview": {"video": "previews/demo.mp4"},
    })
    _dump(out / "guide.json", {
        "guideVersion": "0.1",
        "commands": {"plan": f"adu-motion run {tid} --instance <instance> plan --params <params.json> --analysis <analysis.json> --out <plan>",
                     "prepare": f"adu-motion run {tid} --instance <instance> prepare --plan <plan> --out <project>"},
        "fit": {"summary": what, "goodFor": ["旅行", "片头", "快剪"], "notFor": ["口播", "教程"], "genres": ["opener", "showcase"]},
        "duration": {"policy": "fixed", "min": round(src.get("duration", 0), 2), "max": round(src.get("duration", 0), 2), "default": round(src.get("duration", 0), 2)},
        "materials": [{"role": "video.footage", "required": True, "use": "用户自己拍的视频，越多越好（每段 1 秒以上）",
                       "ask": "素材放在哪个文件夹？"}],
        "params": {"titles": {"ask": "标题想写什么？" + (f"（{n_titles} 句，按出现先后）" if n_titles > 1 else ""), "fallback": titles},
                   **({"captions": {"ask": f"{n_lines} 行字幕各写什么？"}} if n_lines else {})},
        "notes": ["只学参考的节奏和结构，画面、文字、配乐都是用户自己的；参考里的水印和标志从不画出来。",
                  "配乐不在模板里：用户在剪辑台加自己的配乐。"],
        "hostWithoutTools": ["这个模板按素材分析挑镜头，只能在阿杜导演里出片：帮用户想好标题文字（每句放得下几个字见参数说明），告诉用户在阿杜导演里打开模板、选素材文件夹、填标题。"],
        "conversation": ["先问素材在哪个文件夹，再问标题：一次问一样。", "标题按参数说明的字数写，太长会被缩小。", "出片后让用户看一遍，想换镜头就在剪辑台换，或让阿杜重新挑。"],
    })
    _dump(out / "params.schema.json", params_schema(d))
    preset = {"titles": titles[: max(1, n_titles)], **({"captions": captions[:n_lines]} if n_lines else {})}
    _dump(out / "presets" / "default.json", preset)
    _dump(out / "presets" / "demo.json", preset)
    _dump(out / "presets" / "demo-analysis.json", demo_analysis(landscape=W >= H))
    shutil.copy2(HERE / "analysis.schema.json", (out / "schemas").mkdir(parents=True, exist_ok=True) or out / "schemas" / "analysis.schema.json")
    gen = out / "generator"
    (gen / "video_reverse").mkdir(parents=True, exist_ok=True)
    for f in FROZEN:
        text = (HERE / f).read_text()
        if f == "__init__.py":
            text = '"""video_reverse, frozen into this template: the picking (build.choose) and writing of the film."""\n'
        (gen / "video_reverse" / f).write_text(text)
    (gen / "main.py").write_text('"""This template\'s generator: plan / prepare (video_reverse.generator)."""\n\nimport sys\nfrom pathlib import Path\n\n'
                                 'HERE = Path(__file__).resolve().parent\nsys.path.insert(0, str(HERE))\n\n'
                                 'from video_reverse.generator import main  # noqa: E402\n\nraise SystemExit(main(HERE.parent))\n')
    _dump(gen / "blueprint.json", bp)
    (out / "README.md").write_text(f"# {name}\n\n{what}\n\n- 素材：用户自己的视频，按蓝图挑镜头（快切处每个镜头都不一样，长镜头挑安静的远景）。\n"
                                   f"- 标题：{n_titles} 句，时间、位置、颜色照参考；标题下面不放人脸，看不清的镜头给标题加暗色光晕。\n"
                                   "- 配乐：不在模板里，在剪辑台加自己的。\n")
    (out / "licenses").mkdir(exist_ok=True)
    (out / "licenses" / "NOTICE.txt").write_text("This template ships no fonts, sounds or pictures. Its generator (generator/video_reverse) is ADu Director's own code;\n"
                                                 "the open-source parts ADu Director absorbed for measuring a reference (ReelMimic, rea-video, vvv) are not in it.\n")
    if preview is not None:
        (out / "previews").mkdir(exist_ok=True)
        shutil.copy2(preview, out / "previews" / "demo.mp4")
    (out / "LICENSES.md").write_text("# 许可\n\n模板里没有声音和视频文件。生成器代码是阿杜导演的；generator/video_reverse 里吸收的开源代码见阿杜导演的 NOTICES.md。\n")
    return {"ok": True, "template": str(out), "id": tid, "name": name, "titles": n_titles, "caption_lines": n_lines, "size": [W, H],
            "preview": "previews/demo.mp4" if preview is not None else None}


def main(argv: list[str] | None = None) -> int:
    a = argparse.ArgumentParser(prog="python -m video_reverse template")
    a.add_argument("blueprint", type=Path)
    a.add_argument("--id", required=True)
    a.add_argument("--name", required=True)
    a.add_argument("--out", type=Path, required=True)
    a.add_argument("--title", action="append", default=[])
    a.add_argument("--caption", action="append", default=[])
    a.add_argument("--version", default="1.0.0")
    a.add_argument("--summary", default=None)
    a.add_argument("--preview", type=Path, default=None, help="the project's render, as the template's demo video")
    ns = a.parse_args(argv)
    got = make_template(json.loads(ns.blueprint.read_text()), ns.out, ns.id, ns.name, titles=ns.title, captions=ns.caption,
                        version=ns.version, summary=ns.summary, preview=ns.preview)
    print(json.dumps(got, ensure_ascii=False))
    return 0
