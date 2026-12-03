"""No providers, paid APIs, private media or unittest.mock in these checks."""
from __future__ import annotations

from copy import deepcopy
from array import array
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import wave

from services.motion_template_service import MotionRuntimeError, MotionTemplateService
from services.motion_template_service.bridges import subtitle_script, tracking_face
from services.motion_template_service.master import normalize_media
from services.motion_template_service.process import MotionProcessError, child_environment, run_command
from services.motion_template_service.mixer import effective_settings, final_mix_graph


class MotionBridgeTests(unittest.TestCase):
    def test_structured_stdout_preserves_warnings_in_a_separate_log(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); log = root / "probe.log"; output = root / "probe.json"
            run_command([sys.executable, "-I", "-c",
                         "import sys; print('{\"frames\":59}'); print('sample count warning', file=sys.stderr)"],
                        cwd=root, env=child_environment(work=root, executables=[Path(sys.executable)], runtime=root),
                        cancel_event=threading.Event(), log_path=log, stdout_path=output)
            self.assertEqual(json.loads(output.read_text()), {"frames": 59})
            self.assertIn("sample count warning", log.read_text())

    def test_fast_structured_output_and_stderr_are_both_bounded(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for index, channel in enumerate(("stdout", "stderr")):
                with self.assertRaises(MotionProcessError) as result:
                    run_command([sys.executable, "-I", "-c", f"import sys; sys.{channel}.write('x'*100)"],
                                cwd=root, env=child_environment(work=root, executables=[Path(sys.executable)], runtime=root),
                                cancel_event=threading.Event(), log_path=root / f"large-{index}.log",
                                stdout_path=root / f"large-{index}.json", max_log_bytes=32)
                self.assertEqual(result.exception.code, "motion.log-limit")

    def test_structured_output_cannot_escape_share_log_or_follow_links(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); log = root / "child.log"
            link = root / "linked.json"; link.symlink_to(root / "target.json")
            outside = root.parent / (root.name + "-escaped.json")
            for output in (outside, log, link):
                with self.assertRaises(MotionProcessError) as result:
                    run_command([sys.executable, "-I", "-c", "print('{}')"], cwd=root,
                                env=child_environment(work=root, executables=[Path(sys.executable)], runtime=root),
                                cancel_event=threading.Event(), log_path=log, stdout_path=output)
                self.assertEqual(result.exception.code, "motion.invalid-output-path")
            self.assertFalse(log.exists()); self.assertFalse(outside.exists()); self.assertFalse((root/"target.json").exists())

    def tracking(self) -> dict:
        return {"schema_version": 1, "timebase": "output_frames", "coordinate_space": "normalized",
                "subject_id": "synthetic", "total_frames": 121,
                "samples": [{"frame": frame, "cx": .5, "cy": .4, "h": .2} for frame in (0, 60, 120)]}

    def test_tracking_converts_frame_origin_once(self) -> None:
        self.assertEqual(tracking_face(self.tracking(), {"subject_id": "synthetic"}, 121)["clip_000"]["f"], [1, 61, 121])

    def test_tracking_rejects_missing_start_end_and_gap(self) -> None:
        for indices in ((1, 2), (0, 1), (0, 2)):
            data = self.tracking(); data["samples"] = [data["samples"][i] for i in indices]
            with self.assertRaises(ValueError):
                tracking_face(data, {"subject_id": "synthetic"}, 121)

    def test_tracking_rejects_identity_coordinates_and_duplicates(self) -> None:
        for change in ("subject", "coordinate", "duplicate"):
            data = self.tracking()
            if change == "subject": data["subject_id"] = "another-person"
            elif change == "coordinate": data["samples"][1]["cx"] = float("nan")
            else: data["samples"][1]["frame"] = 0
            with self.assertRaises(ValueError):
                tracking_face(data, {"subject_id": "synthetic"}, 121)

    def test_subtitles_keep_text_and_exact_intervals_without_html(self) -> None:
        text = '嗯啊 <img src=x onerror=alert(1)>\nOne & two'
        script = subtitle_script([{"id": "c1", "start_ms": 17, "end_ms": 999, "text": text}], fps=60, total_frames=60,
                                 cue_ranges=[{"id": "c1", "start_frame": 1, "end_frame": 60}])
        rows = json.loads(script.split(" = ", 1)[1].split(";\n", 1)[0])
        self.assertEqual(rows, [{"id": "c1", "start": 1 / 60, "end": 1, "text": text,
                                "start_frame": 1, "end_frame": 60, "source_start_ms": 17, "source_end_ms": 999}])
        self.assertIn("caption.textContent", script)
        self.assertNotIn("innerHTML", script)
        self.assertNotIn("karaoke", script)

    def test_subtitles_reject_outside_master(self) -> None:
        with self.assertRaises(ValueError):
            subtitle_script([{"id": "c1", "start_ms": 0, "end_ms": 1017, "text": "hello"}], fps=60, total_frames=60,
                            cue_ranges=[{"id": "c1", "start_frame": 0, "end_frame": 61}])

    def test_terminal_half_frame_uses_frozen_range_without_padding(self) -> None:
        script = subtitle_script([{"id": "end", "start_ms": 11800, "end_ms": 11858, "text": "end"}], fps=60, total_frames=711,
                                 cue_ranges=[{"id": "end", "start_frame": 708, "end_frame": 711}])
        rows = json.loads(script.split(" = ", 1)[1].split(";\n", 1)[0])
        self.assertEqual(rows[0]["end"], 711 / 60)
        self.assertEqual(rows[0]["source_end_ms"], 11858)

    def test_zero_frame_and_mismatched_subtitle_id_are_rejected(self) -> None:
        cue = [{"id": "c1", "start_ms": 1, "end_ms": 2, "text": "short"}]
        for ranges in ([{"id": "c1", "start_frame": 0, "end_frame": 0}],
                       [{"id": "different", "start_frame": 0, "end_frame": 1}]):
            with self.assertRaises(ValueError):
                subtitle_script(cue, fps=60, total_frames=60, cue_ranges=ranges)

    def test_environment_does_not_inherit_process_credentials_or_injection(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            env = child_environment(work=root, executables=[Path(sys.executable)], runtime=root)
            self.assertNotIn("NODE_OPTIONS", env)
            self.assertNotIn("PYTHONPATH", env)
            self.assertNotIn("HTTP_PROXY", env)
            self.assertEqual(env["HOME"], str(root / ".home"))

    def test_frozen_source_and_tamper_detection(self) -> None:
        service = MotionTemplateService()
        original = service.runtime_root
        lock, errors = service._verify_source()
        self.assertIsNotNone(lock, errors)
        # The only engine's lock format and group count (3.13: packages, schema /2).
        profile = service.engine_profile
        self.assertEqual(lock["schema"], profile.lock_schema)
        packages = lock["packages"]
        expected = sum(binding[3] for binding in profile.package_bindings)
        self.assertEqual(sum(len(p["groups"]) for p in packages), expected)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for relative in [*lock["files"], "baseline.lock.json", "source-tree.json"]:
                destination = root / relative
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(original / relative, destination)
            tampered = next(relative for relative in lock["files"] if relative.startswith("scripts/"))
            (root / tampered).write_text("// unexpected change\n")
            verified, blockers = MotionTemplateService(root)._verify_source()
            self.assertIsNone(verified)
            self.assertEqual(blockers[0]["code"], "motion.runtime-integrity")

    def test_build_rejects_untrusted_and_cancelled_inputs(self) -> None:
        service = MotionTemplateService()
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(MotionRuntimeError) as caught:
                service.build({"executable_trust": "untrusted-import"}, Path(directory), threading.Event())
            self.assertEqual(caught.exception.code, "motion.untrusted-import")
            cancel = threading.Event(); cancel.set()
            with self.assertRaises(MotionRuntimeError) as caught:
                service.build({}, Path(directory), cancel)
            self.assertEqual(caught.exception.code, "motion.cancelled")

    def test_nonexistent_python_path_is_a_typed_blocker(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            data, blockers = MotionTemplateService(python_executable=Path(directory) / "missing-python")._probe_python()
            self.assertIsNone(data)
            self.assertEqual(blockers[0]["code"], "motion.python-executable-invalid")

    @unittest.skipUnless(Path("/bin/false").is_file(), "POSIX false executable")
    def test_non_python_executable_is_not_accepted(self) -> None:
        data, blockers = MotionTemplateService(python_executable="/bin/false")._probe_python()
        self.assertIsNone(data)
        self.assertEqual(blockers[0]["code"], "motion.python-probe-failed")

    def test_constructor_override_wins_over_server_environment(self) -> None:
        previous = os.environ.get("ADUDIR_MOTION_PYTHON")
        try:
            os.environ["ADUDIR_MOTION_PYTHON"] = "/missing/server/python"
            self.assertEqual(str(MotionTemplateService().python_executable), "/missing/server/python")
            service = MotionTemplateService(python_executable=sys.executable)
            self.assertEqual(str(service.python_executable), sys.executable)
            data, _ = service._probe_python()
            self.assertIsNotNone(data)
        finally:
            if previous is None: os.environ.pop("ADUDIR_MOTION_PYTHON", None)
            else: os.environ["ADUDIR_MOTION_PYTHON"] = previous

    @unittest.skipUnless(os.environ.get("ADUDIR_MOTION_TEST_PYTHON"), "Explicit pinned runtime interpreter required")
    def test_exact_dependencies_are_probed_in_isolated_venv(self) -> None:
        runtime_python = str(Path(os.environ["ADUDIR_MOTION_TEST_PYTHON"]).absolute())
        service = MotionTemplateService(python_executable=runtime_python)
        data, blockers = service._probe_python()
        self.assertIsNotNone(data)
        self.assertEqual(blockers, [])
        self.assertEqual(data["packages"]["numpy"], "2.5.3")
        self.assertEqual(service.availability()["tools"]["python"], runtime_python)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); log = root / "isolated-python.log"
            run_command([str(service.python_executable), "-I", "-c",
                         "import importlib.metadata; print(importlib.metadata.version('numpy'))"],
                        cwd=root, env=child_environment(work=root, executables=[service.python_executable], runtime=service.runtime_root),
                        cancel_event=threading.Event(), log_path=log)
            self.assertEqual(log.read_text().strip(), "2.5.3")

    def test_mixer_rejects_non_numeric_and_out_of_range_controls(self) -> None:
        for value in ({"music_gain": "0;evil"}, {"sfx_gain": float("nan")}, {"voice_gain": 5}, {"music_enabled": 0}):
            with self.assertRaises(ValueError):
                effective_settings(value)
        graph, effective = final_mix_graph(180, 60)
        self.assertEqual(effective["mixerCount"], 1)
        self.assertEqual(graph.count("[0:a]"), 1)
        self.assertEqual(graph.count("amix="), 1)
        self.assertIn("[v][sh][bd][s]amix", graph)
        self.assertNotIn(",volume=1.0,asplit", graph)

    @unittest.skipUnless(shutil.which("ffmpeg"), "Installed FFmpeg required")
    def test_real_mix_music_mute_retains_sfx_and_independent_gain(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            inputs = []
            for name, frequency in (("voice", 440), ("show", 0), ("bgm", 880), ("sfx", 1760)):
                path = root / (name + ".wav"); inputs.append(path)
                pcm = array("h")
                for i in range(144000):
                    value = round(1800 * math.sin(2 * math.pi * frequency * i / 48000)) if frequency else 0
                    pcm.extend((value, value))
                with wave.open(str(path), "wb") as stream:
                    stream.setnchannels(2); stream.setsampwidth(2); stream.setframerate(48000); stream.writeframes(pcm.tobytes())
            def mix(label: str, settings: dict) -> list[int]:
                output = root / (label + ".wav")
                graph, _ = final_mix_graph(180, 60, settings)
                argv = [shutil.which("ffmpeg"), "-n", "-v", "error"]
                for path in inputs: argv.extend(["-i", str(path)])
                subprocess.run([*argv, "-filter_complex", graph, "-map", "[out]", "-c:a", "pcm_s16le", str(output)], check=True)
                with wave.open(str(output), "rb") as stream:
                    self.assertEqual(stream.getnframes(), 144000)
                    stream.setpos(48000)
                    return array("h", stream.readframes(48000))[::2]
            def amplitude(samples: list[int], frequency: int) -> float:
                real = sum(v * math.cos(2 * math.pi * frequency * i / 48000) for i, v in enumerate(samples))
                imag = sum(v * math.sin(2 * math.pi * frequency * i / 48000) for i, v in enumerate(samples))
                return math.hypot(real, imag) / len(samples)
            sfx_only = mix("sfx-only", {"voice_gain": 0, "music_enabled": False})
            self.assertGreater(amplitude(sfx_only, 1760), 100 * amplitude(sfx_only, 880))
            self.assertGreater(amplitude(sfx_only, 1760), 1)
            bgm_only = mix("bgm-only", {"voice_gain": 0, "sfx_enabled": False})
            self.assertGreater(amplitude(bgm_only, 880), 100 * amplitude(bgm_only, 1760))
            silent = mix("silent", {"voice_gain": 0, "music_enabled": False, "sfx_enabled": False})
            self.assertEqual(max(abs(v) for v in silent), 0)
            full = mix("music-full", {"sfx_enabled": False})
            half = mix("music-half", {"sfx_enabled": False, "music_gain": .5})
            ratio = (amplitude(half, 880) / amplitude(half, 440)) / (amplitude(full, 880) / amplitude(full, 440))
            self.assertGreater(ratio, .35); self.assertLess(ratio, .65)

    @unittest.skipUnless(os.name == "posix", "POSIX process-group cancellation required")
    def test_cancel_stops_detached_descendant(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); script = root / "launch.py"
            script.write_text('import subprocess,sys,time,pathlib\np=subprocess.Popen([sys.executable,"-c","import time;time.sleep(120)"],start_new_session=True)\npathlib.Path("child.pid").write_text(str(p.pid))\ntime.sleep(120)\n')
            event = threading.Event(); errors = []
            def run() -> None:
                try:
                    run_command([sys.executable, str(script)], cwd=root,
                                env=child_environment(work=root, executables=[Path(sys.executable)], runtime=root),
                                cancel_event=event, log_path=root / "process.log")
                except MotionProcessError as exc:
                    errors.append(exc.code)
            task = threading.Thread(target=run); task.start()
            try:
                for _ in range(100):
                    if (root / "child.pid").is_file(): break
                    time.sleep(.03)
                self.assertTrue((root / "child.pid").is_file())
                pid = int((root / "child.pid").read_text()); time.sleep(.2)
            finally:
                event.set(); task.join(10)
            self.assertFalse(task.is_alive())
            self.assertEqual(errors, ["motion.cancelled"])
            # macOS has no /proc. Inspect the actual child with the same native
            # ps surface used by production process-tree ownership checks.
            state = subprocess.run(["/bin/ps", "-p", str(pid), "-o", "stat="],
                                   capture_output=True, text=True, timeout=5)
            self.assertTrue(not state.stdout.strip() or state.stdout.strip().startswith("Z"))

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "Installed FFmpeg required")
    def test_real_vfr_normalization_exact_frame_clock_and_audio(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); source = root / "source.mp4"; output = root / "attempt"; output.mkdir()
            subprocess.run([shutil.which("ffmpeg"), "-n", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x120:rate=30:duration=1",
                            "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1",
                            "-vf", r"select=not(eq(mod(n\,3)\,1))", "-fps_mode", "vfr", "-c:v", "libx264", "-c:a", "aac", str(source)], check=True)
            result = normalize_media(source, output, threading.Event(), ffmpeg=Path(shutil.which("ffmpeg")),
                                     ffprobe=Path(shutil.which("ffprobe")), runtime=MotionTemplateService().runtime_root)
            self.assertEqual(result["total_frames"], 60)
            self.assertEqual(result["duration_ms"], 1000)
            self.assertTrue(Path(result["path"]).is_file())


if __name__ == "__main__":
    unittest.main()
