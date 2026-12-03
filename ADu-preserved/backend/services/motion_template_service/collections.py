"""Prepare actual collection media from sealed files; never loop or pad input."""
from __future__ import annotations

import json
from pathlib import Path
import shutil
import threading
from typing import Any

from motion.build import file_sha256
from motion.media_collections import validate_collection
from .process import MotionProcessError, run_command


def peak_bytes(contract: dict[str, Any], unique: int) -> int:
    if contract["kind"] == "sequence":
        width, height = contract["size"]
        return width * height * contract["source_frames"] * 6
    width, height = contract["tile_size"]
    return width * height * 16 * (contract["display_items"] + unique + 1) * 6


def prepare_collection(binding: dict[str, Any], contract: dict[str, Any], assets: dict[str, dict[str, Any]],
                       paths: dict[str, Path], destination: Path, *, runtime: Path,
                       tools: dict[str, Path], env: dict[str, str], cancel: threading.Event) -> dict[str, Any]:
    checked = validate_collection(binding, contract, assets)
    def check_cancel() -> None:
        if cancel.is_set():
            raise MotionProcessError("motion.cancelled", "素材集合制备已取消")
    check_cancel()
    destination.mkdir(parents=True, exist_ok=False)
    reports: list[dict[str, Any]] = []

    def run(name: str, argv: list[str], stdout: Path | None = None) -> None:
        run_command(argv, cwd=destination, env=env, cancel_event=cancel,
                    log_path=destination / (name + ".log"), stdout_path=stdout)

    def extract(row: dict[str, Any], name: str, end: int, size: list[int], *, samples: list[int] | None = None) -> Path:
        source = paths[row["asset_id"]]
        digest = assets[row["asset_id"]]["sha256"]
        if source.is_symlink() or file_sha256(source) != digest:
            raise ValueError("封存视频内容已变化，未制备素材集合")
        color_path = destination / (name + "-color.json")
        run(name + "-color", [str(tools["python"]), "-I", "-B", str(runtime / "scripts/color_management.py"),
                             "--image", str(source)], color_path)
        color = json.loads(color_path.read_text())
        if color.get("source_sha256") != digest:
            raise ValueError("色彩制备来源与登记素材不一致")
        start = row["source_start_frame"]
        filters = ["fps=60", f"trim=start_frame={start}:end_frame={end}", "setpts=PTS-STARTPTS"]
        if samples is not None:
            filters.append("select=" + "+".join(f"eq(n\\,{n})" for n in samples))
        filters.append(color["filter"])
        width, height = size
        if contract.get("aspect") == "preserve":
            filters.append(f"scale={width}:{height}:force_original_aspect_ratio=decrease")
        else:
            filters += [f"scale={width}:{height}:force_original_aspect_ratio=increase", f"crop={width}:{height}"]
        frames = destination / ("_" + name)
        frames.mkdir()
        expected = len(samples) if samples is not None else end - start
        run(name + "-decode", [str(tools["ffmpeg"]), "-n", "-v", "error", "-i", str(source),
            "-map", "0:v:0", "-an", "-vf", ",".join(filters), "-fps_mode", "passthrough",
            "-frames:v", str(expected), "-q:v", "3", "-pix_fmt", "yuvj444p", str(frames / "f_%04d.jpg")])
        actual = sorted(frames.glob("*.jpg"))
        if ([p.name for p in actual] != [f"f_{i:04d}.jpg" for i in range(1, expected + 1)]
                or any(not p.stat().st_size for p in actual)):
            raise ValueError("视频实际解码帧数不足，不能循环或补帧满足模板")
        if file_sha256(source) != digest:
            raise ValueError("制备中封存视频发生变化")
        reports.append({"asset_id": row["asset_id"], "source_sha256": digest,
            "source_start_frame": start, "source_end_frame": end, "decoded_frames": len(actual),
            "sample_frames": samples, "color": color})
        return frames

    if checked["kind"] == "sequence":
        end = checked["source_start_frame"] + contract["source_frames"]
        frames = extract(checked, "sequence", end, contract["size"])
        step = 60 // contract["fps"]
        for i in range(contract["frames"]):
            check_cancel()
            (frames / f"f_{1 + i * step:04d}.jpg").rename(destination / f"f_{i + 1:04d}.jpg")
        shutil.rmtree(frames)  # This uniquely created folder contains only unused decoded frames.
        value = {"path": str(destination), "glob": "f_*.jpg"}
        count, unique = contract["frames"], 1
    else:
        sheets = destination / "_work-sheets"
        sheets.mkdir()
        works: list[dict[str, Any]] = []
        for i, row in enumerate(checked["works"]):
            span = row["source_end_frame"] - row["source_start_frame"]
            samples = [j * (span - 1) // 15 for j in range(16)]
            frames = extract(row, f"work-{i:03d}", row["source_end_frame"], contract["tile_size"], samples=samples)
            sheet = sheets / f"{i:03d}.jpg"
            run(f"work-{i:03d}-tile", [str(tools["ffmpeg"]), "-n", "-v", "error", "-framerate", "16",
                "-i", str(frames / "f_%04d.jpg"), "-vf", "tile=4x4", "-frames:v", "1", "-q:v", "3", str(sheet)])
            if not sheet.is_file() or not sheet.stat().st_size:
                raise ValueError("作品墙拼图未成功生成")
            shutil.rmtree(frames)
            works.append({**row, "slug": assets[row["asset_id"]]["sha256"],
                          "source_sha256": assets[row["asset_id"]]["sha256"]})
        count, unique = contract["display_items"], len(works)
        index: list[dict[str, Any]] = []
        for i in range(count):
            check_cancel()
            chosen = i % unique
            shutil.copyfile(sheets / f"{chosen:03d}.jpg", destination / f"{i:03d}.jpg")
            index.append({**works[chosen], "display_index": i, "unique_work_index": chosen})
        (destination / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n")
        (destination / "wall-meta.json").write_text(json.dumps({"uniqueWorks": unique, "displayTiles": count,
            "spriteGrid": [4, 4], "tileSize": contract["tile_size"], "works": works}, ensure_ascii=False, indent=2) + "\n")
        shutil.rmtree(sheets)
        value = {"path": str(destination), "glob": "*.jpg"}
    receipt = {"schema_version": 1, "kind": checked["kind"], "contract": contract,
               "binding": checked, "display_files": count, "unique_works": unique,
               "sources": reports, "policy": "explicit-source-intervals; no-loop-or-padding; retain-real-unique-count"}
    (destination / "collection-manifest.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n")
    return {"value": value, "receipt": receipt}
