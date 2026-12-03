"""Read-only runtime readiness and a fail-closed App-to-official-engine boundary.

The upstream runtime (3.13.0-rc.2, the only registered engine) is real and byte-for-byte frozen. Its public macro
CLI is wrapped by explicit App-owned tracking/subtitle/mixer bridges. Missing
dependencies and unsupported inputs are typed blockers, never a pretend build
or a fallback to TPL. Executability is separate from visual release acceptance.
"""
from __future__ import annotations

from copy import deepcopy
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import threading
from typing import Any, cast

from motion.contracts import validate_film_plan
from motion.person_tracking import TRACKING_PLATFORM_MESSAGE
from motion.runtime_identity import (DEFAULT_ENGINE_VERSION, RuntimeIdentityError,
                                     runtime_profile, verify_frozen_runtime)
from .toolchain import NODE_PACKAGES, ToolchainError, VerifiedToolchain, host_identity, verify_toolchain

_DEFAULT_PROFILE = runtime_profile()
# Compatibility exports for existing diagnostics; execution uses its profile.
COMMIT = _DEFAULT_PROFILE.commit
CLOSURE_SHA256 = _DEFAULT_PROFILE.closure_sha256
SOURCE_TREE_SHA256 = _DEFAULT_PROFILE.source_tree_sha256
PACK_COUNTS = dict(_DEFAULT_PROFILE.packs)
# 主线集成漏洞分类 11-16：工具链的 Pillow 升到 13.0.0（12.3.0 有 JPEG 解码堆溢出等）；冻结运行时里的 requirements 仍写 12.3.0（哈希锁住，不改）
PYTHON_PACKAGES = {"numpy": "2.5.3", "pillow": "13.0.0", "scipy": "1.18.1",
                   "opencv-python-headless": "5.0.0.93"}
_PYTHON_PROBE = """import importlib.metadata,json,sys
packages={}
for name in ('numpy','pillow','scipy','opencv-python-headless'):
    try: packages[name]=importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError: packages[name]=None
print(json.dumps({'executable':sys.executable,'version':list(sys.version_info[:3]),'packages':packages}))
"""


class MotionRuntimeError(RuntimeError):
    def __init__(self, code: str, message: str, blockers: list[dict[str, Any]] | None = None) -> None:
        super().__init__(message)
        self.code, self.message = code, message
        self.blockers = blockers or []

    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "blockers": deepcopy(self.blockers)}


def _playwright_headless_shells() -> list[Path]:
    """Playwright's chrome-headless-shell builds on this computer, newest first (PLAYWRIGHT_BROWSERS_PATH, or its cache)."""
    roots = [Path(p) for p in (os.environ.get("PLAYWRIGHT_BROWSERS_PATH"),) if p and p != "0"]
    roots += [Path.home() / "Library/Caches/ms-playwright", Path.home() / ".cache/ms-playwright"]
    found: list[Path] = []
    for root in roots:
        try:
            found += sorted(root.glob("chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell"),
                            key=lambda p: int(p.parts[-3].rsplit("-", 1)[-1]) if p.parts[-3].rsplit("-", 1)[-1].isdigit() else 0,
                            reverse=True)
        except OSError:
            continue
    return found


def _blocker(code: str, message: str, **details: Any) -> dict[str, Any]:
    return {"code": code, "message": message, **details}


def default_toolchain_root(default: Path, *, packaged: bool, explicit_python: object = None) -> Path | None:
    """The bundled toolchain root when no explicit one is configured.

    A packaged App uses its fixed Resources path as is (verification still
    requires an unlinked real directory). A development worktree commonly links
    resources/motion-toolchain to one shared copy: only that default path is
    resolved to its real directory here, and the whole closure is then verified
    from the resolved root, so a link inside the toolchain is still rejected.
    """
    if packaged:
        return default
    if explicit_python or not default.exists():
        return None
    return default.resolve(strict=True)


class MotionTemplateService:
    def probe_audio(self, path: Path) -> dict[str, Any]:
        from .sfx import probe_audio
        installed, blockers = self._toolchain(force=True)
        if blockers:
            raise MotionRuntimeError("motion.toolchain-integrity", "安装的 Motion 运行依赖未通过核验。", blockers)
        executable = str(installed.tools["ffprobe"]) if installed else shutil.which("ffprobe")
        if not executable:
            raise ValueError("音效信息服务缺少 FFprobe")
        return probe_audio(path, Path(executable).resolve())

    def __init__(self, runtime_root: Path | None = None,
                 python_executable: Path | str | None = None, *,
                 toolchain_root: Path | str | None = None, packaged: bool | None = None,
                 engine_version: str = DEFAULT_ENGINE_VERSION) -> None:
        try:
            self.engine_profile = runtime_profile(engine_version)
        except RuntimeIdentityError as exc:
            raise MotionRuntimeError("motion.engine-version-unsupported", str(exc)) from exc
        resources = Path(__file__).resolve().parents[3] / "resources"
        self.runtime_root = Path(runtime_root or os.environ.get("ADUDIR_MOTION_RUNTIME_ROOT") or
                                 resources / "motion-runtime" / self.engine_profile.version).expanduser().resolve()
        self.packaged = os.environ.get("ADUDIR_MOTION_PACKAGED") == "1" if packaged is None else packaged
        selected = toolchain_root or os.environ.get("ADUDIR_MOTION_TOOLCHAIN_ROOT")
        system, architecture = host_identity()
        default = resources / "motion-toolchain" / f"{system}-{architecture}"
        explicit_python = python_executable or os.environ.get("ADUDIR_MOTION_PYTHON")
        # Preparing installer resources must not silently override an explicit
        # development interpreter. Packaged Apps and explicit bundles stay closed.
        self.toolchain_root = (Path(selected).expanduser() if selected else
                               default_toolchain_root(default, packaged=self.packaged, explicit_python=explicit_python))
        self._toolchain_cache: VerifiedToolchain | None = None
        # Trusted server configuration only, never a field in a project snapshot
        # or a frontend request. Preserve the venv path: resolving its executable
        # symlink to base Python would discard the selected virtual environment.
        self.python_executable = Path(explicit_python or sys.executable).expanduser()
        self._engine_services: dict[str, MotionTemplateService] = {self.engine_profile.version: self}
        self._engine_services_lock = threading.RLock()

    def for_engine(self, engine_version: str = DEFAULT_ENGINE_VERSION) -> MotionTemplateService:
        """Select only registered versions in the trusted launcher's runtime family."""
        try:
            profile = runtime_profile(engine_version)
        except RuntimeIdentityError as exc:
            raise MotionRuntimeError("motion.engine-version-unsupported", str(exc)) from exc
        with self._engine_services_lock:
            service = self._engine_services.get(profile.version)
            if service is None:
                service = MotionTemplateService(self.runtime_root.parent / profile.version,
                    python_executable=self.python_executable, toolchain_root=self.toolchain_root,
                    packaged=self.packaged, engine_version=profile.version)
                service._engine_services = self._engine_services
                service._engine_services_lock = self._engine_services_lock
                self._engine_services[profile.version] = service
            return service

    def _toolchain(self, *, force: bool = False) -> tuple[VerifiedToolchain | None, list[dict[str, Any]]]:
        if self.toolchain_root is None:
            return None, []
        try:
            cached = self._toolchain_cache
            if force or cached is None or not cached.unchanged():
                cached = verify_toolchain(self.toolchain_root)
                self._toolchain_cache = cached
            # Concurrent metadata requests may invalidate the shared cache;
            # this call must retain its own verified result, never fall back.
            return cached, []
        except ToolchainError as exc:
            self._toolchain_cache = None
            return None, [_blocker(exc.code, str(exc), path=str(self.toolchain_root), packaged=self.packaged)]

    def _probe_python(self, executable: Path | None = None) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
        if executable is None:
            installed, blockers = self._toolchain()
            if blockers:
                return None, blockers
            executable = installed.tools["python"] if installed else self.python_executable
        if not executable.is_absolute() or not executable.is_file() or not os.access(executable, os.X_OK):
            return None, [_blocker("motion.python-executable-invalid", "ADUDIR_MOTION_PYTHON must name an existing absolute executable path to a trusted Motion Python environment.", path=str(executable))]
        # -I ignores PYTHONPATH/PYTHONHOME and user-site injection. Only package
        # metadata is read; no scientific module or upstream engine is imported.
        env = {"PATH": os.pathsep.join([str(executable.parent), "/usr/bin", "/bin"]),
               "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "TZ": "UTC",
               "PYTHONNOUSERSITE": "1", "PYTHONDONTWRITEBYTECODE": "1"}
        try:
            result = subprocess.run([str(executable), "-I", "-B", "-c", _PYTHON_PROBE],
                                    stdin=subprocess.DEVNULL, capture_output=True, text=True,
                                    env=env, cwd=self.runtime_root if self.runtime_root.is_dir() else None,
                                    timeout=10, shell=False, close_fds=True)
            if result.returncode:
                raise ValueError(f"Python metadata probe exited with status {result.returncode}")
            data = json.loads(result.stdout)
            if (not isinstance(data, dict) or not isinstance(data.get("packages"), dict)
                    or len(data.get("version", [])) != 3 or tuple(data["version"]) < (3, 12, 0)):
                raise ValueError("Motion requires a Python 3.12+ interpreter with readable dependency metadata")
        except (OSError, subprocess.TimeoutExpired, ValueError, TypeError) as exc:
            return None, [_blocker("motion.python-probe-failed", str(exc), path=str(executable))]
        blockers = []
        for package, expected in PYTHON_PACKAGES.items():
            installed = data["packages"].get(package)
            if installed != expected:
                blockers.append(_blocker("motion.python-dependency", f"The selected Motion Python requires {package}=={expected}.",
                                         package=package, expected=expected, installed=installed,
                                         python=str(executable)))
        return data, blockers

    def _verify_source(self) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
        failures: list[dict[str, Any]] = []
        try:
            lock = verify_frozen_runtime(self.runtime_root, engine_version=self.engine_profile.version)
            return lock, failures
        except (OSError, ValueError, KeyError, TypeError) as exc:
            failures.append(_blocker("motion.runtime-integrity", str(exc)))
            return None, failures

    def _check_project_engine(self, snapshot: dict[str, Any]) -> None:
        from motion.selection import snapshot_profile
        try:
            profile = snapshot_profile(snapshot)
        except ValueError as exc:
            raise MotionRuntimeError("motion.project-engine-mismatch", "编排与风格选择的引擎或版式不一致，不能自动改写。") from exc
        if profile.version != self.engine_profile.version:
            raise MotionRuntimeError("motion.project-engine-mismatch", "工程引擎与当前已核验运行版本不一致，不能自动迁移或替换模板。")

    def availability(self) -> dict[str, Any]:
        """No upstream imports/downloads/installs; only a read-only Python metadata probe."""
        lock, blockers = self._verify_source()
        installed, toolchain_blockers = self._toolchain()
        blockers.extend(toolchain_blockers)
        if toolchain_blockers:
            python_probe = None
        else:
            python_probe, python_blockers = self._probe_python(installed.tools["python"] if installed else self.python_executable)
            blockers.extend(python_blockers)
        if os.name == "nt":
            # Windows-adapt 11-15: a command's process tree runs in a kill-on-close Job Object (process_windows.py).
            from .process_windows import jobs_available
            if not jobs_available():
                blockers.append(_blocker("motion.platform-unsupported", "Windows could not create the job object that stops a Motion command's process tree."))
        elif os.name != "posix":
            blockers.append(_blocker("motion.platform-unsupported", "This platform lacks verified process-tree cancellation; use macOS or Windows."))
        if hasattr(socket, "AF_UNIX"):
            try:
                with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM):
                    pass
            except OSError as exc:
                blockers.append(_blocker("motion.local-ipc-unavailable", "The host blocks the local IPC sockets required by Chromium; browser rendering cannot run here.", detail=str(exc)))
        tools = ({name: str(path) for name, path in installed.tools.items()} if installed else
                 {name: None for name in ("node", "ffmpeg", "ffprobe")} if toolchain_blockers else
                 {name: shutil.which(name) for name in ("node", "ffmpeg", "ffprobe")})
        for name, path in tools.items():
            if not path:
                blockers.append(_blocker("motion.tool-missing", f"Required local tool is missing: {name}", tool=name))
        # ADuDir (c5 11-09): Playwright's chrome-headless-shell before the person's own Chrome. A Chrome .app that is
        # killed (a cancelled render, a test timeout) leaves a code-signing clone in /var/folders/…/X that macOS never
        # removes; the headless shell is a plain binary and makes none. The person's Chrome is the last resort.
        browser_candidates = [*_playwright_headless_shells(),
                              Path("/Applications/Chromium.app/Contents/MacOS/Chromium"),
                              Path("/usr/bin/chromium"), Path("/usr/bin/google-chrome"),
                              Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")]
        browser = (str(installed.tools["browser"]) if installed else None if toolchain_blockers else
                   next((str(p) for p in browser_candidates if p.is_file() and os.access(p, os.X_OK)), None))
        if browser is None:
            blockers.append(_blocker("motion.browser-missing", "A locally installed Chromium/Chrome executable is required; no browser is downloaded automatically."))
        node_modules = installed.node_modules if installed else self.runtime_root / "node_modules"
        if lock is not None and not toolchain_blockers:
            for package, expected in NODE_PACKAGES.items():
                metadata = node_modules / package / "package.json"
                try:
                    installed_version = json.loads(metadata.read_text()).get("version")
                except (OSError, ValueError):
                    installed_version = None
                if installed_version != expected:
                    blockers.append(_blocker("motion.node-dependency", f"Install the frozen runtime's locked {package} package explicitly.",
                                             package=package, expected=expected, installed=installed_version))
        master_blockers = list(blockers)
        preview_blockers = list(blockers)
        # 总指挥 11-15: the original sound needs no Vision and is prepared everywhere; only the person tracking needs macOS
        # (master.py publishes the narration master without it there). The editor reads track_person to say so quietly.
        # 总指挥 11-15: Vision on macOS, YuNet elsewhere (master.person_tracker); unsupported only when neither is there
        from .master import person_tracker
        track_person_blockers = [] if person_tracker(host_identity()[0]) else [
            _blocker("motion.tracking-platform-unsupported", TRACKING_PLATFORM_MESSAGE)]
        if not self.engine_profile.master_adapter_ready:
            master_blockers.append(_blocker("motion.master-integration-pending", "此引擎的原声与人物跟踪适配尚未验收。"))
        if not self.engine_profile.preview_adapter_ready:
            preview_blockers.append(_blocker("motion.preview-integration-pending", "此引擎的有声预览适配尚未验收。"))
        if not self.engine_profile.app_adapter_ready:
            blockers.append(_blocker("motion.candidate-integration-pending", "新版完整导出尚未通过验收；可先按预览检查条件制备有声预览。"))
        packages: list[dict[str, Any]] = []
        if lock is not None:
            packages = cast(list[dict[str, Any]], lock.get("packages", []))
        stable = [package for package in packages if package.get("status", "stable") == "stable"]
        return {"available": not blockers, "blockers": blockers,
                "operations": {"prepare_master": {"available": not master_blockers, "blockers": master_blockers},
                               "track_person": {"available": not track_person_blockers, "blockers": track_person_blockers},
                               "prepare_preview": {"available": not preview_blockers, "blockers": preview_blockers},
                               "build": {"available": not blockers, "blockers": list(blockers)}},
                "can_execute": not blockers, "production_certified": False,
                "engineBaseline": self.engine_profile.baseline(),
                "sourceVerified": lock is not None, "runtimePath": str(self.runtime_root),
                "dependencyClosureSha256": self.engine_profile.closure_sha256 if lock is not None else None,
                "stablePackCount": len(stable), "stableGroupCount": sum(len(package["groups"]) for package in stable),
                "packageVersionCount": len(packages),
                "validationScope": "Default engine: preview and whole-film export run through the App adapter (real local project copies exported 2026-11-14); visual and listening release acceptance is not claimed.",
                "pythonRuntime": python_probe,
                "nodeModulesPath": str(node_modules) if not toolchain_blockers else None,
                "toolchain": installed.receipt() if installed else {"verified": False, "packaged": self.packaged},
                "tools": {**tools, "python": str(installed.tools["python"]) if installed else
                          None if toolchain_blockers else str(self.python_executable), "browser": browser}}

    def prepare_master(self, snapshot: dict[str, Any], attempt_dir: Path,
                       cancel_event: threading.Event) -> dict[str, Any]:
        from .master import prepare
        if Path(attempt_dir).is_symlink():
            raise MotionRuntimeError("motion.invalid-attempt", "Master preparation cannot use a linked attempt directory.")
        self._check_project_engine(snapshot)
        if not self.engine_profile.master_adapter_ready:
            raise MotionRuntimeError("motion.master-integration-pending", "此引擎的原声与人物跟踪适配尚未验收。")
        lock, blockers = self._verify_source()
        if lock is None:
            raise MotionRuntimeError("motion.runtime-integrity", "Cannot prepare with a changed official runtime.", blockers)
        installed, blockers = self._toolchain(force=True)
        if blockers:
            raise MotionRuntimeError("motion.toolchain-integrity", "安装的 Motion 运行依赖未通过核验。", blockers)
        return prepare(snapshot, Path(attempt_dir).resolve(), self.runtime_root, cancel_event, toolchain=installed)

    def validate_timing(self, plan: dict[str, Any], cancel_event: threading.Event | None = None, *,
                        media_slots: list[dict[str, dict[str, float]]] | None = None) -> dict[str, Any]:
        """Use official frozen choreography, without reading any project media."""
        from .timing import check
        from .process import MotionProcessError
        lock, blockers = self._verify_source()
        if lock is None:
            return {"valid": False, "issues": [{"code": "motion.runtime-integrity", "severity": "error",
                     "path": "groups", "message": "模板源码未通过完整性核验，暂时无法检查动作窗口。", "blockers": blockers}]}
        try:
            installed, toolchain_blockers = self._toolchain(force=True)
            if toolchain_blockers:
                raise MotionRuntimeError("motion.toolchain-integrity", "安装的 Motion 运行依赖未通过核验。", toolchain_blockers)
            python = installed.tools["python"] if installed else self.python_executable
            return check(plan, self.runtime_root, lock, python, cancel_event or threading.Event(), media_slots=media_slots)
        except (MotionRuntimeError, MotionProcessError, OSError, ValueError, KeyError, TypeError) as exc:
            return {"valid": False, "issues": [{"code": getattr(exc, "code", "motion.timing-failed"), "severity": "error",
                     "path": "groups", "message": "模板动作检查未完成，请检查本机运行环境后重试。", "detail": str(exc)}]}

    def validate_snapshot_timing(self, snapshot: dict[str, Any], cancel_event: threading.Event | None = None) -> dict[str, Any]:
        """Check video ranges against the official output clock before heavy IO.

        Registered duration is a capacity preflight. The adapter still seals,
        probes and decodes the actual files before the official compiler runs.
        Draft/director checks continue to use validate_timing without media.
        """
        from .media_timing import registered_media
        if cancel_event is not None and cancel_event.is_set():
            return {"valid": False, "issues": [{"code": "motion.cancelled", "severity": "error",
                "path": "groups", "message": "模板检查已取消。"}]}
        media, issues = registered_media(snapshot)
        if issues:
            return {"valid": False, "issues": issues, "scope": "registered-display-video-metadata"}
        return self.validate_timing(snapshot["film_plan"], cancel_event, media_slots=media)

    def build(self, snapshot: dict[str, Any], attempt_dir: Path,
              cancel_event: threading.Event, *, export_video: bool = True) -> dict[str, Any]:
        """Validate the immutable snapshot, then invoke the supported adapter.

        The handler persists snapshot.json and tracks the failed/blocked attempt.
        This function never marks an empty directory as a successful artifact.
        """
        if cancel_event.is_set():
            raise MotionRuntimeError("motion.cancelled", "Motion build was cancelled before execution.")
        if snapshot.get("executable_trust") != "local":
            raise MotionRuntimeError("motion.untrusted-import", "Imported executable project content is read-only until independently verified.")
        attempt = Path(attempt_dir)
        if attempt.is_symlink() or not attempt.is_dir():
            raise MotionRuntimeError("motion.invalid-attempt", "Build attempt must be a fresh local directory created by the task handler.")
        persisted = attempt / "snapshot.json"
        if persisted.is_symlink() or not persisted.is_file():
            raise MotionRuntimeError("motion.snapshot-required", "A persisted immutable build snapshot is required.")
        try:
            stored = json.loads(persisted.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise MotionRuntimeError("motion.snapshot-invalid", "The persisted build snapshot cannot be read.") from exc
        if stored != snapshot:
            raise MotionRuntimeError("motion.snapshot-mismatch", "The supplied snapshot differs from the persisted build snapshot.")
        self._check_project_engine(snapshot)
        report = validate_film_plan(snapshot.get("film_plan"), snapshot.get("narration_master"))
        if not report["ready_for_build" if export_video else "ready_for_preview"]:
            raise MotionRuntimeError("motion.plan-incomplete", "The full-film plan has blocking validation errors.",
                                     report["issues" if export_video else "preview_blockers"])
        if export_video:
            from motion.tracking_review import require_review_metadata
            try:
                require_review_metadata(snapshot["narration_master"])
            except ValueError as exc:
                raise MotionRuntimeError("motion.tracking-review-required", str(exc)) from exc
        readiness = self.availability()
        operation = "build" if export_video else "prepare_preview"
        operation_readiness = readiness.get("operations", {}).get(operation, readiness)
        if not operation_readiness["available"]:
            raise MotionRuntimeError("motion.runtime-not-ready", "Motion runtime integration is not ready for this operation.", operation_readiness["blockers"])
        timing = self.validate_snapshot_timing(snapshot, cancel_event)
        if not timing["valid"]:
            raise MotionRuntimeError("motion.timing-blocked", "先修正分镜的动作窗口和展示视频取用区间，再制备预览或整片。", timing["issues"])
        from .adapter import execute
        installed, toolchain_blockers = self._toolchain(force=True)
        if toolchain_blockers:
            raise MotionRuntimeError("motion.toolchain-integrity", "安装的 Motion 运行依赖未通过核验。", toolchain_blockers)
        return execute(snapshot, attempt.resolve(), self.runtime_root, readiness, cancel_event,
                       export_video=export_video, toolchain=installed)

    def prepare_preview(self, snapshot: dict[str, Any], attempt_dir: Path,
                        cancel_event: threading.Event) -> dict[str, Any]:
        return self.build(snapshot, attempt_dir, cancel_event, export_video=False)
