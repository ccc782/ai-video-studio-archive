"""App-owned subprocess entry: frozen tracking hook, unmodified upstream builder.

Only service-generated paths inside one attempt are accepted. This script is
not an API and never evaluates client-supplied Python/JS or loads project code.
"""
from __future__ import annotations

import argparse
import importlib.util
import inspect
import json
from pathlib import Path
import sys


def local(root: Path, value: str) -> Path:
    path = Path(value)
    if path.is_symlink() or not path.resolve().is_relative_to(root):
        raise ValueError("Child input escaped its attempt directory")
    return path.resolve()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("attempt", type=Path)
    parser.add_argument("pack")
    args = parser.parse_args()
    root = args.attempt.resolve()
    runtime = root / "runtime"
    # -I excludes environment/module-path injection. Load the App-owned identity
    # verifier from this worker's installed backend, before any upstream import.
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from motion.runtime_identity import runtime_package, verify_frozen_runtime

    lock = verify_frozen_runtime(runtime)
    config = json.loads((root / "adapter-inputs.json").read_text())
    if config.get("engine_version", lock["engineVersion"]) != lock["engineVersion"]:
        raise ValueError("Worker input engine version differs from the verified runtime")
    if config.get("package_id", args.pack) != args.pack:
        raise ValueError("Worker input package differs from its explicit selection")
    pack, _ = runtime_package(runtime, lock, args.pack, config.get("package_version"))
    spec_path = local(root, str(root / "spec.json"))
    if json.loads(spec_path.read_text()).get("pack") != args.pack:
        raise ValueError("Worker spec package differs from its explicit selection")
    talk = local(root, config["talk"])
    face = json.loads(local(root, config["face"]).read_text())
    sys.path.insert(0, str(runtime / "scripts"))
    module_spec = importlib.util.spec_from_file_location("motion_official_builder", runtime / "scripts/build_macro_project.py")
    if module_spec is None or module_spec.loader is None:
        raise ValueError("Could not load the frozen macro builder")
    builder = importlib.util.module_from_spec(module_spec)
    module_spec.loader.exec_module(builder)
    if list(inspect.signature(builder.prepare_face).parameters) != ["stage", "spec", "needed", "fps", "frames"]:
        raise ValueError("Frozen builder tracking interface changed")

    def prepare_frozen_face(stage: Path, spec: dict, needed: bool, fps: int, frames: int) -> dict:
        if fps != 60 or frames != config["total_frames"]:
            raise ValueError("Narration import does not match frozen tracking clock")
        (stage / "face.js").write_text("const FACE=" + json.dumps(face, allow_nan=False) + ";\n")
        return {"mode": "app-frozen-tracking", "sha256": config["tracking_sha256"],
                "subjectId": config["subject_id"], "timebase": "output_frames"}

    # Intentional product adapter for upstream's explicit face-preparation seam.
    # No vendored source bytes are changed and no fixed/center crop is substituted.
    builder.prepare_face = prepare_frozen_face
    builder.build(pack, spec_path, talk,
                  root / "project", None)
    safe_subtitles = local(root, config["subtitles"])
    (root / "project/subtitles.js").write_bytes(safe_subtitles.read_bytes())


if __name__ == "__main__":
    main()
