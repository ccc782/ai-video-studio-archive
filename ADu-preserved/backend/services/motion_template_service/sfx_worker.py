"""Observe one official synthesis, then alter explicitly selected wet events.

The shared generator RNG and track normalizer run exactly once, unmodified.
Sparse event stems reuse that same reverb impulse. Default WAV bytes stay intact.
"""
from __future__ import annotations

import argparse
from copy import deepcopy
import hashlib
import importlib
import io
import json
from pathlib import Path
import sys
from typing import Any


def local(root: Path, value: str) -> Path:
    path = Path(value)
    if path.is_symlink() or not path.resolve().is_relative_to(root):
        raise ValueError("Sound worker input escaped its attempt")
    return path.resolve()


def render(project: Path, manifest: dict[str, Any], macro: Any, A: Any, np: Any, wavfile: Any) -> dict[str, Any]:
    cues = json.loads((project / "sfx.json").read_text())["sfx"]
    events = manifest["events"]
    if len(events) != len(cues):
        raise ValueError("Observed identities do not cover the actual sound list")
    dry_events: list[tuple[int, Any]] = []
    stable_order: dict[int, tuple[int, Any]] = {}
    reverb_state: dict[str, Any] | None = None
    official_sfx, official_reverb = A.render_sfx, A.reverb
    reverb_calls = 0

    def captured_sfx(actual: list[dict[str, Any]]) -> Any:
        if actual != cues:
            raise ValueError("Official synthesis used a different event list")
        official_event = A.render_event
        indices = {id(cue): index for index, cue in enumerate(actual)}
        def captured_event(cue: dict[str, Any], *, wet: bool = False) -> Any:
            data = official_event(cue, wet=wet)
            index = indices.get(id(cue))
            if wet or index is None or index in stable_order:
                raise ValueError("Official stable event interface changed")
            start = max(0, round(cue["t"] * A.SR))
            dry = data[max(0, -round(cue["t"] * A.SR)):][:max(0, A.N - start)].copy()
            stable_order[index] = (start, dry)
            dry_events.append((start, dry))
            return data
        A.render_event = captured_event
        try:
            return official_sfx(actual)
        finally:
            A.render_event = official_event

    def captured_reverb(x: Any, dec: float = 1.6, mix: float = .25, pre: float = .012, **kwargs: Any) -> Any:
        nonlocal reverb_calls, reverb_state
        reverb_calls += 1
        if reverb_calls == 2:
            if (dec, mix, pre) != (.9, .12, .012) or (kwargs and kwargs != {"ir_seed": 29011}):
                raise ValueError("Official sound reverb contract changed")
            reverb_state = deepcopy(A.rng.bit_generator.state)
        return official_reverb(x, dec, mix, pre, **kwargs)

    A.render_sfx, A.reverb = captured_sfx, captured_reverb
    try:
        macro.render(project)
    finally:
        A.render_sfx, A.reverb = official_sfx, official_reverb
    if (len(dry_events) != len(cues) or int(reverb_calls) < 2
            or reverb_state is None or len(stable_order) != len(cues)):
        raise ValueError("Official synthesis event/reverb interface changed")
    final_rng = deepcopy(A.rng.bit_generator.state)
    # Recover the original normalization factor from the sum of the captured
    # dry events with exactly the original impulse, without rerunning generators.
    whole_dry = np.zeros((A.N, 2))
    for start, dry in dry_events:
        whole_dry[start:start + len(dry)] += dry
    A.rng.bit_generator.state = deepcopy(reverb_state)
    full_wet = official_reverb(whole_dry, .9, .12)
    rate, baseline = wavfile.read(project / "sfx.wav")
    if rate != A.SR or baseline.dtype != np.int16 or baseline.ndim != 2 or baseline.shape[1] != 2:
        raise ValueError("Official baseline sound PCM contract changed")
    samples = len(baseline)
    divisor = max(float(np.max(np.abs(full_wet[:samples]))) * 1.1, 1e-9)
    if not np.array_equal((np.clip(full_wet[:samples] / divisor, -1, 1) * 32767).astype('<i2'), baseline):
        raise ValueError("Captured event sum differs from the original sound PCM")
    del full_wet, whole_dry
    # Reconstruct in the renderer's actual summation order, then present the
    # catalog in the App collector's source-event order, even for equal times.
    dry_events = [stable_order[index] for index in range(len(cues))]
    original_sha = hashlib.sha256((project / "sfx.wav").read_bytes()).hexdigest()
    edited = baseline.astype(np.float64) / 32768
    settings = {row["event_id"]: row for row in manifest.get("overrides", [])}
    if len(settings) != len(manifest.get("overrides", [])) or set(settings) - {event["event_id"] for event in events}:
        raise ValueError("An adopted event is absent from this template arrangement; restore it before rebuilding")
    stem_dir = project / "sfx-stems"
    stem_dir.mkdir()
    catalog = []
    changed = False
    for event, cue, (start, dry) in zip(events, cues, dry_events, strict=True):
        if event["start_sample"] != start:
            raise ValueError("Event identity is not aligned with official PCM")
        length = min(max(0, samples - start), len(dry) + int(A.SR * .9))
        if length <= 0:
            raise ValueError("Mapped template event has no output sound window")
        local_dry = np.zeros((len(dry) + int(A.SR * .9), 2))
        local_dry[:len(dry)] = dry
        A.rng.bit_generator.state = deepcopy(reverb_state)
        wet = official_reverb(local_dry, .9, .12)[:length] / divisor * (32767 / 32768)
        identity = hashlib.sha256(event["event_id"].encode()).hexdigest()
        stem = stem_dir / (identity + ".wav")
        wavfile.write(stem, A.SR, wet.astype(np.float32))
        row = {**event, "type": cue["type"], "samples": length, "sample_rate": A.SR,
               "stem_path": stem.relative_to(project).as_posix(), "stem_sha256": hashlib.sha256(stem.read_bytes()).hexdigest()}
        override = settings.get(event["event_id"])
        if override:
            if override["source_cue_sha256"] != event["source_cue_sha256"]:
                raise ValueError("Adopted sound belongs to a different authored event; restore its template default")
            options = override["options"]
            mode, gain = options["mode"], options.get("gain", 1)
            if mode not in ("mute", "gain", "replace"):
                raise ValueError("Unknown adopted sound operation")
            if mode != "gain" or gain != 1:
                changed = True
                edited[start:start + length] -= wet
                if mode == "gain":
                    edited[start:start + length] += wet * gain
                elif mode == "replace":
                    replacement_path = local(project.parent, override["prepared_path"])
                    replacement_bytes = replacement_path.read_bytes()
                    if hashlib.sha256(replacement_bytes).hexdigest() != override["prepared_sha256"]:
                        raise ValueError("Prepared replacement changed before sound synthesis")
                    replacement_rate, replacement = wavfile.read(io.BytesIO(replacement_bytes))
                    if replacement_rate != A.SR or replacement.dtype != np.float32 or replacement.ndim != 2 or replacement.shape[1] != 2 or not np.isfinite(replacement).all():
                        raise ValueError("Replacement must be sealed finite stereo PCM")
                    available = samples - start
                    if len(replacement) > available and not options.get("trim_at_film_end"):
                        raise ValueError("Replacement extends beyond the film; explicitly permit trimming or choose a shorter segment")
                    count = min(len(replacement), available)
                    edited[start:start + count] += replacement[:count] * gain
                row["override"] = {k: v for k, v in override.items() if k != "prepared_path"}
        catalog.append(row)
    A.rng.bit_generator.state = final_rng
    if changed:
        # Keep baseline quantized PCM unchanged outside selected event windows.
        # Float output avoids extra clipping/normalization before the ONE mixer.
        (project / "template-sfx.wav").write_bytes((project / "sfx.wav").read_bytes())
        wavfile.write(project / "sfx.wav", A.SR, edited.astype(np.float32))
    return {"schema_version": 1, "shape_sha256": manifest["shape_sha256"], "events": catalog,
            "template_sfx_sha256": original_sha, "sfx_sha256": hashlib.sha256((project / "sfx.wav").read_bytes()).hexdigest(),
            "normalization": "fixed official baseline divisor", "divisor": divisor,
            "random_state": "stable event identity and fixed official impulse",
            "boundary_policy": "continuous template tails; replacement film-end trimming only when explicitly adopted"}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("attempt", type=Path)
    args = parser.parse_args()
    root = args.attempt.resolve()
    runtime = root / "runtime"
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from motion.runtime_identity import verify_frozen_runtime
    verify_frozen_runtime(runtime)
    sys.path.insert(0, str(runtime / "scripts"))
    macro = importlib.import_module("macro_audio")
    A = importlib.import_module("audiolib")
    np = importlib.import_module("numpy")
    wavfile = importlib.import_module("scipy.io.wavfile")
    manifest = json.loads((root / "sfx-inputs.json").read_text())
    report = render(root / "project", manifest, macro, A, np, wavfile)
    (root / "project/sfx-catalog.json").write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
