"""Argument-vector-only child execution with bounded logs and process-group cancellation."""
from __future__ import annotations

import os
from contextlib import ExitStack
import json
from pathlib import Path
import signal
import secrets
import socket
import subprocess
import sys
import threading
import time
from typing import Any, Callable, cast

from .process_ownership import MARKER, owns_process, supported


class MotionProcessError(RuntimeError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def child_environment(*, work: Path, executables: list[Path], runtime: Path,
                      browser: Path | None = None) -> dict[str, str]:
    """Never inherit auth, proxies, Python/Node injection or the user's home."""
    home, temp = work / ".home", work / ".tmp"
    home.mkdir(mode=0o700, exist_ok=True)
    temp.mkdir(mode=0o700, exist_ok=True)
    search = list(dict.fromkeys(str(p.resolve().parent) for p in executables))
    result = {"PATH": os.pathsep.join(search), "HOME": str(home), "TMPDIR": str(temp),
              "TEMP": str(temp), "TMP": str(temp), "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8",
              "TZ": "UTC", "PYTHONHASHSEED": "0", "PYTHONNOUSERSITE": "1",
              "PYTHONDONTWRITEBYTECODE": "1", "ADU_MOTION_VIDEO_ROOT": str(runtime)}
    if os.name == "nt":
        # Windows-adapt 11-15: the system folders and a profile in the work directory (process_windows.py), and
        # System32 last on PATH (taskkill, which the toolchain's Node helpers use to stop a tree).
        from .process_windows import windows_environment
        result.update(windows_environment(home, temp))
        result["PATH"] = os.pathsep.join([*search, str(Path(result["SystemRoot"]) / "System32")])
    if browser is not None:
        result["CHROME"] = str(browser.resolve())
    return result


def _process_table() -> dict[int, tuple[int, str, str]]:
    """Track detached browser descendants too; Playwright may create new groups."""
    result = subprocess.run(["/bin/ps", "-A", "-o", "pid=,ppid=,lstart=,stat="],
                            stdin=subprocess.DEVNULL, capture_output=True, text=True,
                            timeout=5, env={"PATH": "/usr/bin:/bin", "LC_ALL": "C"})
    if result.returncode:
        raise MotionProcessError("motion.process-inspection-failed", "Cannot safely inspect renderer child processes.")
    table: dict[int, tuple[int, str, str]] = {}
    for line in result.stdout.splitlines():
        fields = line.split()
        if len(fields) >= 4:
            table[int(fields[0])] = (int(fields[1]), " ".join(fields[2:-1]), fields[-1])
    return table


def _descendants(root_pid: int, known: dict[int, str], *, token: str | None = None,
                 baseline: dict[int, tuple[int, str, str]] | None = None) -> None:
    table = _process_table()
    if token is not None:
        for pid, row in table.items():
            if (pid != root_pid and not row[2].startswith("Z")
                    and (baseline is None or baseline.get(pid, (0, "", ""))[1] != row[1])
                    and owns_process(pid, token)):
                known[pid] = row[1]
    parents = {root_pid, *(pid for pid, started in known.items()
                           if pid in table and table[pid][1] == started)}
    while True:
        found = {pid for pid, (parent, _, _) in table.items() if parent in parents} - parents
        if not found:
            break
        parents.update(found)
    for pid in parents - {root_pid}:
        if pid in table:
            known[pid] = table[pid][1]


def _terminate_group(child: subprocess.Popen[bytes], descendants: dict[int, str], *, token: str | None = None,
                     baseline: dict[int, tuple[int, str, str]] | None = None) -> None:
    # The entire process group includes the Python -> Node -> Chromium/FFmpeg
    # descendants. Even an already-exited leader may leave children alive.
    def alive_owned(table: dict[int, tuple[int, str, str]]) -> list[int]:
        return [pid for pid, started in descendants.items()
                if pid in table and table[pid][1] == started and not table[pid][2].startswith("Z")]
    for sig, grace in ((signal.SIGTERM, 2.0), (signal.SIGKILL, 0.0)):
        _descendants(child.pid, descendants, token=token, baseline=baseline)
        try:
            table = _process_table()
        except (OSError, subprocess.TimeoutExpired, MotionProcessError):
            table = {}  # Still terminate the known owned process group below.
        # Reap a completed leader before addressing its numeric group ID.
        # A fast probe may already be gone; never signal an unrelated reused
        # group just because its ID equals an old child PID.
        group_owned = False
        if child.poll() is None:
            try:
                group_owned = os.getpgid(child.pid) == child.pid
            except ProcessLookupError:
                pass
        if not group_owned:
            for pid, started in descendants.items():
                if pid in table and table[pid][1] == started and not table[pid][2].startswith("Z"):
                    try:
                        if os.getpgid(pid) == child.pid:
                            group_owned = True
                            break
                    except ProcessLookupError:
                        pass
        for pid, started in descendants.items():
            # Guard against signalling an unrelated process after PID reuse.
            if pid in table and table[pid][1] == started and not table[pid][2].startswith("Z"):
                try:
                    os.kill(pid, sig)
                except ProcessLookupError:
                    pass
        if group_owned:
            try:
                os.killpg(child.pid, sig)
            except ProcessLookupError:
                pass
        if grace and group_owned:
            end = time.monotonic() + grace
            while time.monotonic() < end:
                if child.poll() is not None:
                    current = _process_table()
                    if not alive_owned(current):
                        break
                time.sleep(0.05)
    try:
        child.wait(timeout=5)
    except subprocess.TimeoutExpired as exc:
        raise MotionProcessError("motion.cancel-timeout", "Child did not stop after process-group kill.") from exc
    # Sending SIGKILL is not evidence that a detached descendant has exited.
    # Recheck identity and native state before returning the terminal result;
    # zombies cannot write and must not keep cancellation pending indefinitely.
    end = time.monotonic() + 5
    while True:
        # A detached child can fork during SIGTERM. Refresh inherited ownership
        # after signalling too, rather than declaring success from an old list.
        _descendants(child.pid, descendants, token=token, baseline=baseline)
        alive = alive_owned(_process_table())
        if not alive:
            break
        for pid in alive:
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        if time.monotonic() >= end:
            raise MotionProcessError("motion.cancel-timeout", "Owned descendants are still alive after process-group kill.")
        time.sleep(.025)


def validate_command(argv: list[str], *, cwd: Path, cancel_event: threading.Event, log_path: Path,
                     stdout_path: Path | None) -> Path:
    """A fixed absolute executable and plain argument strings; logs inside the attempt. Returns the resolved cwd."""
    def valid_argument(value: object) -> bool:
        return isinstance(value, str) and "\0" not in value
    if not argv or any(not valid_argument(a) for a in argv) or not Path(argv[0]).is_absolute():
        raise MotionProcessError("motion.invalid-command", "A fixed executable and explicit argument vector are required.")
    if cancel_event.is_set():
        raise MotionProcessError("motion.cancelled", "Motion build was cancelled before launch.")
    cwd = cwd.resolve()
    if log_path.is_symlink() or not log_path.resolve().is_relative_to(cwd):
        raise MotionProcessError("motion.invalid-log-path", "Child logs must be inside the build attempt.")
    if stdout_path is not None and (stdout_path.is_symlink() or not stdout_path.resolve().is_relative_to(cwd)
                                   or stdout_path.resolve() == log_path.resolve()):
        raise MotionProcessError("motion.invalid-output-path", "Child structured output needs a separate local attempt file.")
    return cwd


def _log_limit(log_path: Path, stdout_path: Path | None, max_log_bytes: int) -> Callable[[], None]:
    def check_limits() -> None:
        if any(path.stat().st_size > max_log_bytes for path in (log_path, stdout_path) if path is not None):
            raise MotionProcessError("motion.log-limit", "Motion child exceeded the bounded output/log limit.")
    return check_limits


def run_guarded_command(argv: list[str], *, cwd: Path, env: dict[str, str],
                cancel_event: threading.Event, log_path: Path,
                timeout: float = 3600, max_log_bytes: int = 8 * 1024 * 1024,
                stdout_path: Path | None = None, guard_until_stopped: bool = False) -> None:
    """Execute a service-created argv, never a client command or shell program.

    Native Windows is rejected until a job-object implementation is supplied;
    killing only the direct child would leave renderers running there.
    """
    if os.name != "posix" or not supported():
        raise MotionProcessError("motion.process-tree-unsupported", "Motion process ownership currently supports macOS and Linux.")
    cwd = validate_command(argv, cwd=cwd, cancel_event=cancel_event, log_path=log_path, stdout_path=stdout_path)
    check_limits = _log_limit(log_path, stdout_path, max_log_bytes)
    deadline = time.monotonic() + timeout
    baseline = _process_table()  # Fail before launch if cancellation cannot be monitored.
    token = secrets.token_hex(32)
    with ExitStack() as stack:
        log = stack.enter_context(log_path.open("xb"))
        output = stack.enter_context(stdout_path.open("xb")) if stdout_path is not None else log
        child = subprocess.Popen(argv, cwd=cwd, env={**env, MARKER: token}, stdin=subprocess.DEVNULL,
                                 stdout=output, stderr=log if stdout_path is not None else subprocess.STDOUT, shell=False,
                                 start_new_session=True, close_fds=True)
        descendants: dict[int, str] = {}
        try:
            while True:
                _descendants(child.pid, descendants, token=token, baseline=baseline)
                check_limits()
                if child.poll() is not None:
                    break
                if cancel_event.is_set():
                    raise MotionProcessError("motion.cancelled", "Motion build was cancelled.")
                if time.monotonic() >= deadline:
                    raise MotionProcessError("motion.command-timeout", "Motion command exceeded its time limit.")
                cancel_event.wait(0.05)
            check_limits()
            if cancel_event.is_set():
                raise MotionProcessError("motion.cancelled", "Motion build was cancelled.")
            if child.returncode:
                raise MotionProcessError("motion.command-failed", f"Motion child exited with status {child.returncode}; inspect {log_path.name}.")
        finally:
            # A guardian retains its kernel fence if an uninterruptible child
            # or a transient native inspection failure prevents exit proof.
            # The App may report cleanup pending, but must not delete its work.
            while True:
                try:
                    _terminate_group(child, descendants, token=token, baseline=baseline)
                    break
                except (OSError, subprocess.TimeoutExpired, MotionProcessError):
                    if not guard_until_stopped:
                        raise
                    time.sleep(.2)


def run_command(argv: list[str], *, cwd: Path, env: dict[str, str],
                cancel_event: threading.Event, log_path: Path,
                timeout: float = 3600, max_log_bytes: int = 8 * 1024 * 1024,
                stdout_path: Path | None = None) -> None:
    """Run a fixed command with a parent-death lifeline and recovery fence."""
    if os.name == "nt":
        # Windows-adapt 11-15: no guardian or lease there; the command and all its descendants run in a kill-on-close
        # Job Object owned by this process (process_windows.py), which the kernel ends if this process ends.
        from .process_windows import run_job_command
        cwd = validate_command(argv, cwd=cwd, cancel_event=cancel_event, log_path=log_path, stdout_path=stdout_path)
        run_job_command(argv, cwd=cwd, env=env, cancel_event=cancel_event, log_path=log_path,
                        check=_log_limit(log_path, stdout_path, max_log_bytes), timeout=timeout, stdout_path=stdout_path)
        return

    from .process_lease import create_lease, remove_stopped_lease

    if os.name != "posix":
        raise MotionProcessError("motion.process-tree-unsupported", "Motion requires POSIX process-group cancellation.")
    if cancel_event.is_set():
        raise MotionProcessError("motion.cancelled", "Motion build was cancelled before launch.")
    cwd = cwd.resolve()
    data = {"argv": argv, "cwd": str(cwd), "env": env, "log_path": str(log_path),
            "timeout": timeout, "max_log_bytes": max_log_bytes,
            "stdout_path": str(stdout_path) if stdout_path is not None else None}
    request = json.dumps(data, ensure_ascii=False, allow_nan=False).encode("utf-8") + b"\n"
    if len(request) > 256 * 1024:
        raise MotionProcessError("motion.invalid-command", "Motion command exceeds the bounded execution protocol.")
    lease_fd, lease_path = create_lease(cwd)
    try:
        control, inherited = socket.socketpair()
    except BaseException:
        try:
            remove_stopped_lease(lease_fd, lease_path)
        finally:
            os.close(lease_fd)
        raise
    child: subprocess.Popen[bytes] | None = None
    response = bytearray()
    try:
        # Isolated Python ignores PYTHONDONTWRITEBYTECODE; use -B explicitly
        # so importing the supervisor cannot mutate a signed application bundle.
        child = subprocess.Popen(
            [sys.executable, "-I", "-B", str(Path(__file__).with_name("process_supervisor.py")),
             str(inherited.fileno()), str(lease_fd), str(lease_path)],
            cwd=cwd, env={"PATH": "/usr/bin:/bin", "LANG": "C", "LC_ALL": "C", "TZ": "UTC"},
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            pass_fds=(inherited.fileno(), lease_fd), start_new_session=True, close_fds=True,
        )
        inherited.close()
        control.settimeout(10)
        control.sendall(request)
        control.settimeout(.05)
        deadline = time.monotonic() + timeout + 15
        cancel_sent = False
        while b"\n" not in response:
            if cancel_event.is_set() and not cancel_sent:
                try:
                    control.sendall(b"C")
                except (BrokenPipeError, ConnectionResetError):
                    pass
                cancel_sent = True
                deadline = min(deadline, time.monotonic() + 15)
            try:
                block = control.recv(4096)
                if not block:
                    break
                response.extend(block)
                if len(response) > 64 * 1024:
                    raise MotionProcessError("motion.supervisor-response-invalid", "Motion supervisor response exceeded its limit.")
            except socket.timeout:
                pass
            if time.monotonic() >= deadline:
                raise MotionProcessError("motion.process-cleanup-pending", "Motion process cleanup has not finished; work retained.")
        if not response:
            raise MotionProcessError("motion.supervisor-exited", "Motion supervisor exited without a stopped-process receipt; work retained.")
        packet: object = json.loads(response)
        if not isinstance(packet, dict):
            raise MotionProcessError("motion.supervisor-response-invalid", "Invalid Motion supervisor receipt.")
        reply = cast(dict[str, Any], packet)
        if reply.get("ok") is not True:
            raise MotionProcessError(str(reply.get("code", "motion.command-failed")), str(reply.get("message", "Motion child failed")))
        if cancel_event.is_set():
            raise MotionProcessError("motion.cancelled", "Motion build was cancelled; owned process tree stopped.")
    finally:
        # EOF reaches the guardian on any Python exception as well as when the
        # OS closes our descriptors after SIGKILL. Never kill the guardian while
        # it still holds the lease protecting a native command's work files.
        control.close()
        inherited.close()
        pending = False
        try:
            if child is not None:
                try:
                    child.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    pending = True
            if not pending:
                remove_stopped_lease(lease_fd, lease_path)
        finally:
            os.close(lease_fd)
        if pending:
            raise MotionProcessError("motion.process-cleanup-pending", "Motion guardian is still stopping owned children; work retained.")
