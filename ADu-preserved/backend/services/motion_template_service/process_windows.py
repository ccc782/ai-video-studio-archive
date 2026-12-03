"""Windows: a Motion command's whole process tree in one Job Object (Windows-adapt 11-15).

POSIX keeps its independent guardian (process_supervisor.py): a lease fence, process groups and signals. Windows has
no process groups, no fork and no signals to forward, and killing the direct child leaves Chromium and FFmpeg
running. A Job Object gives the same guarantees from the kernel:

- the root is created suspended, put in the job and only then resumed, so every descendant (Python -> Node ->
  Chromium / FFmpeg) is in the job from its first instruction; the job allows no breakaway;
- the job is created with KILL_ON_JOB_CLOSE: when the backend ends for any reason (crash, kill, power-off of the App)
  its handle closes and the kernel ends the whole tree, so nothing owned keeps writing in the work directory after
  its owner is gone (the guardian process and its lease exist on POSIX for exactly this);
- cancellation, a timeout or the log limit terminate the job, and the call returns only once the job holds no live
  process, so the caller may clean the attempt directory as on POSIX.

Only service-made argument vectors run here (absolute executable, no shell), as on POSIX.
"""
from __future__ import annotations

from contextlib import ExitStack
import os
from pathlib import Path
import subprocess
import threading
import time
from typing import Any, Protocol

CREATE_SUSPENDED = 0x00000004
CREATE_NO_WINDOW = 0x08000000
_JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000
_JOB_OBJECT_BASIC_ACCOUNTING_INFORMATION = 1
_JOB_OBJECT_EXTENDED_LIMIT_INFORMATION = 9


class JobApi(Protocol):
    """The four Job Object operations a command needs; `windows_jobs()` is the kernel's, tests pass a fake."""

    def create(self) -> Any: ...
    def assign(self, job: Any, child: subprocess.Popen[bytes]) -> None: ...
    def resume(self, child: subprocess.Popen[bytes]) -> None: ...
    def terminate(self, job: Any) -> None: ...
    def active(self, job: Any) -> int: ...
    def close(self, job: Any) -> None: ...


class _KernelJobs:
    """kernel32 Job Objects through ctypes (Windows only; nothing here runs on import elsewhere)."""

    def __init__(self) -> None:
        import ctypes
        from ctypes import wintypes

        self._ctypes: Any = ctypes
        # Windows-only names (absent from the typeshed of other platforms): typed as Any here.
        kernel32: Any = getattr(ctypes, "WinDLL")("kernel32", use_last_error=True)
        ntdll: Any = getattr(ctypes, "WinDLL")("ntdll")

        class BasicLimit(ctypes.Structure):
            _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64), ("PerJobUserTimeLimit", ctypes.c_int64),
                        ("LimitFlags", wintypes.DWORD), ("MinimumWorkingSetSize", ctypes.c_size_t),
                        ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", wintypes.DWORD),
                        ("Affinity", ctypes.c_size_t), ("PriorityClass", wintypes.DWORD),
                        ("SchedulingClass", wintypes.DWORD)]

        class IoCounters(ctypes.Structure):
            _fields_ = [(name, ctypes.c_uint64) for name in ("ReadOperationCount", "WriteOperationCount",
                        "OtherOperationCount", "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

        class ExtendedLimit(ctypes.Structure):
            _fields_ = [("BasicLimitInformation", BasicLimit), ("IoInfo", IoCounters),
                        ("ProcessMemoryLimit", ctypes.c_size_t), ("JobMemoryLimit", ctypes.c_size_t),
                        ("PeakProcessMemoryUsed", ctypes.c_size_t), ("PeakJobMemoryUsed", ctypes.c_size_t)]

        class Accounting(ctypes.Structure):
            _fields_ = [("TotalUserTime", ctypes.c_int64), ("TotalKernelTime", ctypes.c_int64),
                        ("ThisPeriodTotalUserTime", ctypes.c_int64), ("ThisPeriodTotalKernelTime", ctypes.c_int64),
                        ("TotalPageFaultCount", wintypes.DWORD), ("TotalProcesses", wintypes.DWORD),
                        ("ActiveProcesses", wintypes.DWORD), ("TotalTerminatedProcesses", wintypes.DWORD)]

        self._ExtendedLimit, self._Accounting = ExtendedLimit, Accounting
        self._create = kernel32.CreateJobObjectW
        self._create.argtypes, self._create.restype = [ctypes.c_void_p, wintypes.LPCWSTR], wintypes.HANDLE
        self._set = kernel32.SetInformationJobObject
        self._set.argtypes, self._set.restype = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD], wintypes.BOOL
        self._query = kernel32.QueryInformationJobObject
        self._query.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD, ctypes.c_void_p]
        self._query.restype = wintypes.BOOL
        self._assign = kernel32.AssignProcessToJobObject
        self._assign.argtypes, self._assign.restype = [wintypes.HANDLE, wintypes.HANDLE], wintypes.BOOL
        self._terminate = kernel32.TerminateJobObject
        self._terminate.argtypes, self._terminate.restype = [wintypes.HANDLE, wintypes.UINT], wintypes.BOOL
        self._close = kernel32.CloseHandle
        self._close.argtypes, self._close.restype = [wintypes.HANDLE], wintypes.BOOL
        self._current_process = kernel32.GetCurrentProcess
        self._current_process.argtypes, self._current_process.restype = [], wintypes.HANDLE
        # NtResumeProcess resumes every thread of a process created suspended (subprocess keeps the process handle,
        # not the thread's). Stable since Windows XP; used by debuggers and process tools.
        self._resume = ntdll.NtResumeProcess
        self._resume.argtypes, self._resume.restype = [wintypes.HANDLE], ctypes.c_long

    def _fail(self, what: str) -> OSError:
        error = self._ctypes.get_last_error()  # type: ignore[attr-defined]
        return OSError(error, f"{what} failed (Windows error {error})")

    def create(self) -> Any:
        job = self._create(None, None)
        if not job:
            raise self._fail("CreateJobObjectW")
        info = self._ExtendedLimit()
        info.BasicLimitInformation.LimitFlags = _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if not self._set(job, _JOB_OBJECT_EXTENDED_LIMIT_INFORMATION, self._ctypes.byref(info), self._ctypes.sizeof(info)):
            error = self._fail("SetInformationJobObject")
            self._close(job)
            raise error
        return job

    def assign(self, job: Any, child: subprocess.Popen[bytes]) -> None:
        if not self._assign(job, int(child._handle)):  # type: ignore[attr-defined]
            raise self._fail("AssignProcessToJobObject")

    def assign_current(self, job: Any) -> None:
        """把调用者自己放进 `job`（GetCurrentProcess 的伪句柄无需关闭）。"""
        if not self._assign(job, self._current_process()):
            raise self._fail("AssignProcessToJobObject")

    def resume(self, child: subprocess.Popen[bytes]) -> None:
        status = self._resume(int(child._handle))  # type: ignore[attr-defined]
        if status != 0:
            raise OSError(status, f"NtResumeProcess failed (NTSTATUS {status & 0xFFFFFFFF:#010x})")

    def terminate(self, job: Any) -> None:
        if not self._terminate(job, 1):
            raise self._fail("TerminateJobObject")

    def active(self, job: Any) -> int:
        info = self._Accounting()
        if not self._query(job, _JOB_OBJECT_BASIC_ACCOUNTING_INFORMATION, self._ctypes.byref(info), self._ctypes.sizeof(info), None):
            raise self._fail("QueryInformationJobObject")
        return int(info.ActiveProcesses)

    def close(self, job: Any) -> None:
        self._close(job)


_kernel: list[_KernelJobs] = []


def _kernel_jobs() -> _KernelJobs:
    if not _kernel:
        _kernel.append(_KernelJobs())
    return _kernel[0]


def windows_jobs() -> JobApi:
    return _kernel_jobs()


def contain_current_process() -> Any:
    """把当前进程放进一个新的 KILL_ON_JOB_CLOSE Job，返回 Job 句柄（仅 Windows）。

    调用者必须一直持有句柄、不要关闭：进程无论怎样结束（崩溃、被强杀），内核都会在关闭最后一个句柄时结束 Job 里
    剩下的全部进程，也就是它此后启动的所有子孙。Windows 8 起 Job 可以嵌套，所以子进程照样能再进 run_job_command
    的命令 Job。只有在加入之后启动的进程才会被带走，因此要在启动任何子进程之前调用。
    """
    jobs = _kernel_jobs()
    job = jobs.create()
    try:
        jobs.assign_current(job)
    except OSError:
        jobs.close(job)
        raise
    return job


def jobs_available() -> bool:
    """Whether this Windows can make a kill-on-close job (a readiness probe; creates and closes an empty one)."""
    if os.name != "nt":
        return False
    try:
        jobs = windows_jobs()
        jobs.close(jobs.create())
        return True
    except (OSError, AttributeError):
        return False


def windows_environment(home: Path, temp: Path, base: dict[str, str] | None = None) -> dict[str, str]:
    """What a Windows child needs beside the POSIX-shaped environment: the system folders (Winsock, crypto and
    Chromium fail without SystemRoot) and a profile inside the work directory. child_environment puts System32 on PATH."""
    source = os.environ if base is None else base
    system_root = source.get("SystemRoot") or source.get("SYSTEMROOT") or "C:\\Windows"
    local, roaming = home / "AppData" / "Local", home / "AppData" / "Roaming"
    local.mkdir(parents=True, exist_ok=True)
    roaming.mkdir(parents=True, exist_ok=True)
    return {"SystemRoot": system_root, "WINDIR": source.get("WINDIR") or source.get("windir") or system_root,
            "SystemDrive": source.get("SystemDrive") or system_root[:2],
            "ComSpec": source.get("ComSpec") or str(Path(system_root) / "System32" / "cmd.exe"),
            "PATHEXT": source.get("PATHEXT") or ".COM;.EXE;.BAT;.CMD",
            "USERPROFILE": str(home), "LOCALAPPDATA": str(local), "APPDATA": str(roaming),
            "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}


def run_job_command(argv: list[str], *, cwd: Path, env: dict[str, str], cancel_event: threading.Event,
                    log_path: Path, check: Any, timeout: float = 3600, stdout_path: Path | None = None,
                    jobs: JobApi | None = None, creationflags: int | None = None) -> None:
    """Run one validated command (process.validate_command) in its own job until it and every descendant stopped.

    `check()` raises when a log is over its limit. `jobs` and `creationflags` exist for tests on other platforms.
    """
    from .process import MotionProcessError

    api = jobs if jobs is not None else windows_jobs()
    flags = (CREATE_SUSPENDED | CREATE_NO_WINDOW) if creationflags is None else creationflags
    deadline = time.monotonic() + timeout
    with ExitStack() as stack:
        log = stack.enter_context(log_path.open("xb"))
        output = stack.enter_context(stdout_path.open("xb")) if stdout_path is not None else log
        try:
            job = api.create()
        except OSError as exc:
            raise MotionProcessError("motion.process-job-failed", f"Cannot create a Windows job for the Motion command: {exc}") from exc
        stack.callback(api.close, job)
        child = subprocess.Popen(argv, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=output,
                                 stderr=log if stdout_path is not None else subprocess.STDOUT, shell=False,
                                 close_fds=True, creationflags=flags)
        try:
            api.assign(job, child)
            api.resume(child)
        except OSError as exc:
            child.kill()
            child.wait(timeout=5)
            raise MotionProcessError("motion.process-job-failed", f"Cannot put the Motion command in its Windows job: {exc}") from exc
        try:
            while True:
                check()
                if child.poll() is not None:
                    break
                if cancel_event.is_set():
                    raise MotionProcessError("motion.cancelled", "Motion build was cancelled.")
                if time.monotonic() >= deadline:
                    raise MotionProcessError("motion.command-timeout", "Motion command exceeded its time limit.")
                cancel_event.wait(0.05)
            check()
            if cancel_event.is_set():
                raise MotionProcessError("motion.cancelled", "Motion build was cancelled.")
            if child.returncode:
                raise MotionProcessError("motion.command-failed", f"Motion child exited with status {child.returncode}; inspect {log_path.name}.")
        finally:
            # As on POSIX: whatever the root did, descendants it left (a detached Chromium) stop with it.
            _stop_job(api, job, child)


def _stop_job(api: JobApi, job: Any, child: subprocess.Popen[bytes]) -> None:
    from .process import MotionProcessError

    try:
        if api.active(job):
            api.terminate(job)
    except OSError as exc:
        raise MotionProcessError("motion.process-cleanup-pending", f"Cannot stop the Motion command's Windows job: {exc}; work retained.") from exc
    try:
        child.wait(timeout=5)
    except subprocess.TimeoutExpired as exc:
        raise MotionProcessError("motion.cancel-timeout", "Child did not stop after its job was terminated.") from exc
    end = time.monotonic() + 5
    while api.active(job):
        if time.monotonic() >= end:
            raise MotionProcessError("motion.cancel-timeout", "Processes of the Motion command's job are still alive; work retained.")
        time.sleep(.025)
