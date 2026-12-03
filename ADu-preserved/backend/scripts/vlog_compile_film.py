"""把一个 VLOG 工程的剪辑方案按风格模板编译成片子(build.json),交给引擎写成 Motion 工程。

    uv run python scripts/vlog_compile_film.py --project <工程目录或 project.json> --style travel --out build.json \
        [--title 映秀·古尔沟 --kicker "川西旅行 · 第 1 集" --sub ... --ending-kicker "下 一 集" --ending-title 理小路] [--aspect 9:16]
    node ../packages/motion-studio/scripts/adudir-write-film.mjs build.json <工程文件夹>

只读:工程、曲库/音效库(App 数据目录里已缓存的文件)、素材时长(ffprobe)。不联网、不调模型、不扣费。
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from vlog.film_compiler import FilmTitles, LocalLibraries, compile_film, ffprobe_duration, list_styles, load_style  # noqa: E402


def _app_data() -> Path:
    try:
        from services.app_paths import app_data_root

        return Path(app_data_root())
    except Exception:  # noqa: BLE001 — a CLI outside the app: the macOS default
        return Path.home() / "Library" / "Application Support" / "ADuDir"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True, help="VLOG 工程目录(含 project.json)或 project.json")
    ap.add_argument("--style", default="travel", help=f"风格模板:{', '.join(list_styles())}")
    ap.add_argument("--out", required=True)
    ap.add_argument("--aspect")
    ap.add_argument("--title", default="")
    ap.add_argument("--kicker", default="")
    ap.add_argument("--sub", default="")
    ap.add_argument("--ending-kicker", default="")
    ap.add_argument("--ending-title", default="")
    args = ap.parse_args()

    p = Path(args.project)
    project_file = p / "project.json" if p.is_dir() else p
    if not project_file.is_file() and p.is_dir() and (p / "vlog" / "project.json").is_file():
        project_file = p / "vlog" / "project.json"
    project = json.loads(project_file.read_text(encoding="utf-8"))
    style = load_style(args.style)
    durations: dict[str, float | None] = {}

    def duration(path: str) -> float | None:
        if path not in durations:
            durations[path] = ffprobe_duration(path) if Path(path).exists() else None
        return durations[path]

    build = compile_film(
        project, style, LocalLibraries(_app_data(), probe=duration),
        titles=FilmTitles(kicker=args.kicker, title=args.title, sub=args.sub, ending_kicker=args.ending_kicker, ending_title=args.ending_title),
        aspect=args.aspect,
    )
    Path(args.out).write_text(json.dumps(build.to_json(), ensure_ascii=False, indent=1), encoding="utf-8")
    tracks = build.value["tracks"]
    total = max((c["at"] + (c["time"][1] - c["time"][0] if c.get("time") and len(c["time"]) == 2 else 0)) for t in tracks for c in t["clips"])
    print(f"→ {args.out}: {len(tracks)} tracks, {sum(len(t['clips']) for t in tracks)} clips, {total:.1f} s, {len(build.scenes)} scenes, {len(build.files)} subtitle files")
    for n in build.notes:
        print(f"  · {n}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
