"""Read-only timing check in an isolated child; no media or project code is read."""
from __future__ import annotations

import argparse
import importlib.util
import json
from pathlib import Path
import sys
from typing import Any


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    root = args.work.resolve()
    runtime = root / "runtime"
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from motion.runtime_identity import runtime_package, verify_frozen_runtime

    lock = verify_frozen_runtime(runtime)
    sys.path.insert(0, str(runtime / "scripts"))
    module_spec = importlib.util.spec_from_file_location("motion_official_timing", runtime / "scripts/adapt_project.py")
    if module_spec is None or module_spec.loader is None:
        raise ValueError("Could not load the frozen timing planner")
    planner = importlib.util.module_from_spec(module_spec)
    module_spec.loader.exec_module(planner)
    request = json.loads((root / "request.json").read_text())
    issues: list[dict[str, Any]] = []
    accepted: list[dict[str, Any]] = []
    # compile_plan uses the final target's end, rather than adding silence or
    # extending a narration clock, as the whole-film support for authored tails.
    total = request["groups"][-1]["end_frame"] if request["groups"] else 0
    tail_check = getattr(planner, "following_tail_issue", None)
    for index, group in enumerate(request["groups"]):
        package = group["package_id"]
        pack, _ = runtime_package(runtime, lock, package, group["package_version"])
        manifest = json.loads((pack / "manifest.json").read_text())
        source_index, source = next((i, scene) for i, scene in enumerate(manifest["scenes"]) if scene["id"] == group["group_id"])
        target = {"id": group["id"], "cues": group["cues"]}
        try:
            # The official output clock also determines real video's required
            # elapsed playback. No original file or user code is loaded here.
            scene = planner.timed_scene(source, target, source_index, group["start_frame"], group["end_frame"],
                                        60, manifest["fps"], [], group.get("media", {}), [])
            if callable(tail_check):
                tail_issue = tail_check(source, group["end_frame"], total, 60, manifest["fps"], group["id"])
                if tail_issue:
                    issues.append({"group_instance_id": group["id"], "group_index": index,
                        "group_id": group["group_id"], "kind": "sound_tail", "official_message": tail_issue})
                    continue
            row = {"group_instance_id": group["id"], "knots": scene["knots"], "motion_windows": scene["motionWindows"]}
            if "media" in group:
                clocks: list[dict[str, Any]] = []
                for slot in source["slots"]:
                    if slot["type"] != "video" or not slot.get("playback"):
                        continue
                    try:
                        # Narrow only the slot list, retaining all official
                        # timing/hold/rate rules; report each failing slot.
                        clocks.extend(planner.media_clocks({**source, "slots": [slot]}, scene, 60))
                    except planner.AdaptError as exc:
                        issues.append({"group_instance_id": group["id"], "group_index": index,
                            "group_id": group["group_id"], "slot_id": slot["id"], "kind": "display_video",
                            "official_message": str(exc)})
                row["media_clocks"] = clocks
            accepted.append(row)
        except planner.AdaptError as exc:
            issues.append({"group_instance_id": group["id"], "group_index": index,
                           "group_id": group["group_id"], "official_message": str(exc)})
    print(json.dumps({"issues": issues, "accepted": accepted}, ensure_ascii=False, allow_nan=False))


if __name__ == "__main__":
    main()
