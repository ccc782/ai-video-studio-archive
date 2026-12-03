"""App-owned process guardian; only the fixed parent entry point invokes it."""
from __future__ import annotations

import json
import os
from pathlib import Path
import signal
import socket
import sys
import threading
from types import FrameType
from typing import Any, cast

# -I excludes cwd and user Python injection. Import only the installed App
# backend containing this immutable supervisor, never the work directory.
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from services.motion_template_service.process import MotionProcessError, run_guarded_command
from services.motion_template_service.process_lease import mark_lease, remove_stopped_lease


def main() -> None:
    control_fd, lease_fd = int(sys.argv[1]), int(sys.argv[2])
    lease_path = Path(sys.argv[3])
    control = socket.socket(fileno=control_fd)
    cancel = threading.Event()
    def cancel_signal(_signum: int, _frame: FrameType | None) -> None:
        cancel.set()
    signal.signal(signal.SIGTERM, cancel_signal)
    signal.signal(signal.SIGINT, cancel_signal)
    safe_to_release = False
    reply: dict[str, Any] = {"ok": False, "code": "motion.supervisor-failed", "message": "Motion process supervisor failed"}
    try:
        request = bytearray()
        while not request.endswith(b"\n"):
            block = control.recv(1)
            if not block:
                mark_lease(lease_fd, lease_path, "stopped")
                safe_to_release = True
                return  # The App died before authorizing any command.
            request.extend(block)
            if len(request) > 256 * 1024:
                raise ValueError("Motion process request exceeds the bounded protocol")
        raw: object = json.loads(request)
        if not isinstance(raw, dict):
            raise ValueError("Invalid Motion process request")
        data = cast(dict[str, Any], raw)

        def watch_parent() -> None:
            try:
                control.recv(1)  # Explicit cancellation or EOF from parent death.
            except OSError:
                pass
            cancel.set()

        threading.Thread(target=watch_parent, name="motion-parent-lifeline", daemon=True).start()
        mark_lease(lease_fd, lease_path, "started")
        try:
            run_guarded_command(
                data["argv"], cwd=Path(data["cwd"]), env=data["env"], cancel_event=cancel,
                log_path=Path(data["log_path"]), timeout=data["timeout"], max_log_bytes=data["max_log_bytes"],
                stdout_path=Path(data["stdout_path"]) if data["stdout_path"] is not None else None,
                guard_until_stopped=True,
            )
            reply = {"ok": True}
        except MotionProcessError as exc:
            reply = {"ok": False, "code": exc.code, "message": str(exc)}
        except Exception as exc:
            reply = {"ok": False, "code": "motion.command-failed", "message": f"{type(exc).__name__}: {exc}"}
        # The executor's guarded finally cannot return with tracked children
        # still writing. A crash of this supervisor itself never reaches here.
        mark_lease(lease_fd, lease_path, "stopped")
        safe_to_release = True
        try:
            control.sendall(json.dumps(reply, ensure_ascii=False).encode("utf-8") + b"\n")
        except OSError:
            pass  # Parent death is precisely why this process is independent.
    finally:
        if safe_to_release:
            remove_stopped_lease(lease_fd, lease_path)
        control.close()
        os.close(lease_fd)


if __name__ == "__main__":
    main()
