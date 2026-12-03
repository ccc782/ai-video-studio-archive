"""制作风格模板时,给模板自带的固定配乐算拍点网格,写进 ``vlog/styles/<id>/music.json``。

模板的配乐是固定的几首(曲库 id),所以拍点在做模板时一次算好、人工校过再入库,运行时不再测节拍:
编译器直接读这份网格把剪辑点吸到拍上。

每首给出:BPM、每一拍(文件秒)、强拍(4/4 的第一拍)、每拍的能量(0–1)、建议入点(第一个够响的强拍)、
循环区间(两个强拍之间,片段比曲子长时在这里接回去)。

用法::

    uv run python scripts/vlog_style_music.py hustle \\
        opener=bgm_aed586ea6c76 groove=bgm_03f273018ecd groove2=bgm_8582969472cc high=bgm_f9b31301eb9f

曲库位置默认 ``~/Library/Application Support/ADuDir/bgm-library``(``--library`` 可改)。
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

STYLES = Path(__file__).resolve().parent.parent / "vlog" / "styles"
from vlog.music_grid import analyze  # noqa: E402 — 拍点算法在应用里(用户导入自己的歌时也用)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("style")
    ap.add_argument("tracks", nargs="+", help="role=曲库id,或 role=file:music/xx.mp3(模板文件夹里自带的音乐,署名许可写在 music/credits.json)")
    ap.add_argument("--library", default=str(Path.home() / "Library/Application Support/ADuDir/bgm-library"))
    args = ap.parse_args()
    lib = Path(args.library)
    style_root = STYLES / args.style
    catalog: dict[str, dict[str, Any]] = {}
    if any(not t.partition("=")[2].startswith("file:") for t in args.tracks):
        catalog = {e["id"]: e for e in json.loads((lib / "catalog.json").read_text(encoding="utf-8"))["entries"]}
    credits_file = style_root / "music" / "credits.json"
    credits: dict[str, dict[str, Any]] = json.loads(credits_file.read_text(encoding="utf-8")) if credits_file.is_file() else {}
    out: list[dict[str, Any]] = []
    for spec in args.tracks:
        role, _, track_id = spec.partition("=")
        if track_id.startswith("file:"):
            rel = track_id[5:]
            fpath = style_root / rel
            if not fpath.is_file():
                print(f"模板里没有 {rel}", file=sys.stderr)
                return 2
            meta = credits.get(Path(rel).name, {})
            grid = analyze(fpath)
            title = f"{meta.get('artist')} - {meta.get('title')}" if meta.get("artist") else str(meta.get("title") or Path(rel).stem)
            out.append({"role": role, "id": f"{args.style}-{role}", "file": rel, "title": title, "license": str(meta.get("license") or ""),
                        "remote_url": str(meta.get("source") or ""), **grid})
            print(f"{role:8s} {title:40.40s} {grid['bpm']:6.1f} BPM  拍 {len(grid['beats'])}  强拍相位置信 {grid['confidence']}  入点 {grid['entry']}s")
            continue
        entry = catalog.get(track_id)
        if not entry:
            print(f"曲库里没有 {track_id}", file=sys.stderr)
            return 2
        path = lib / str(entry["filename"])
        if not path.is_file():
            print(f"{track_id} 还没下载到本机:{path}", file=sys.stderr)
            return 2
        grid = analyze(path)
        out.append({"role": role, "id": track_id, "title": entry.get("title") or track_id, "license": entry.get("license") or "",
                    "remote_url": entry.get("remote_url") or "", **grid})
        print(f"{role:8s} {entry.get('title')!s:40.40s} {grid['bpm']:6.1f} BPM  拍 {len(grid['beats'])}  强拍相位置信 {grid['confidence']}"
              f"  入点 {grid['entry']}s  平移 {grid['shiftMs']}ms  底鼓比 {grid['kickRatio']}{'  (挪了半拍)' if grid['phaseFlipped'] else ''}")
    target = STYLES / args.style / "music.json"
    target.write_text(json.dumps({"version": 1, "tracks": out}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"写入 {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
