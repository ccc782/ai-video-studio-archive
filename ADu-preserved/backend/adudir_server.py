"""FastAPI composition root for the ADuDir backend server."""
import os
import sys
import warnings


def _configure_utf8_standard_streams() -> None:
    """Electron decodes the backend's stdout and stderr pipes as UTF-8."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            reconfigure(encoding="utf-8", errors="backslashreplace")


_configure_utf8_standard_streams()

# Windows-adapt 11-15: before anything imports subprocess's names, console programs the backend starts open no window.
from windows_console import hide_child_consoles  # noqa: E402

hide_child_consoles()

# Silence the ``google.generativeai`` deprecation FutureWarning at process
# startup, before any transitive import pulls it in. Google renamed the
# official SDK to ``google-genai`` and froze the old package — code still
# works, but every cold-start emits a multi-line warning to stderr that
# the Electron log pipe misleadingly prefixes as ``[Python Error]``,
# making real errors harder to spot. Remove this filter once we migrate
# the 7 Gemini call sites to ``google-genai``.
warnings.filterwarnings(
    "ignore",
    category=FutureWarning,
    module=r"google\.generativeai.*",
)
warnings.filterwarnings(
    "ignore",
    message=r"All support for the `google\.generativeai` package has ended.*",
    category=FutureWarning,
)

if os.environ.get("BACKEND_DEBUG") == "1":
    try:
        import debugpy  # type: ignore[reportMissingImports]

        if not bool(debugpy.is_client_connected()):  # type: ignore[reportUnknownMemberType]
            try:
                # Connect to an already-listening IDE debugger (compound launch)
                debugpy.connect(("127.0.0.1", 5678))  # type: ignore[reportUnknownMemberType]
            except (ConnectionRefusedError, ConnectionError, OSError):
                # IDE not listening — start a debug server for manual attach
                debugpy.listen(("127.0.0.1", 5678))  # type: ignore[reportUnknownMemberType]
    except (ImportError, RuntimeError) as exc:
        print(f"Debugpy setup failed: {exc}", file=sys.stderr)

import logging
from pathlib import Path

from state.app_settings import AppSettings

# ============================================================
# Logging Configuration
# ============================================================

import platform

# Backend logs to console only — Electron captures stdout/stderr and writes
# them to the session log file. This ensures *all* output (including early
# import errors and unhandled tracebacks) reaches the log, not just messages
# that go through Python's logging module.
console_handler = logging.StreamHandler(sys.stdout)
console_handler.setLevel(logging.INFO)

logging.basicConfig(level=logging.INFO, handlers=[console_handler])
logger = logging.getLogger(__name__)

# 后端随桌面主进程退出（Windows 上连同它的子孙）：要在构建状态、启动任何子进程之前，才能把它们都带上
from desktop_lifetime import bind_to_desktop  # noqa: E402

bind_to_desktop()


def _resolve_app_data_dir() -> Path:
    env_path = os.environ.get("ADUDIR_APP_DATA_DIR")
    if not env_path:
        raise RuntimeError(
            "ADUDIR_APP_DATA_DIR environment variable must be set. "
            "When running standalone, set it to the desired data directory."
        )
    candidate = Path(env_path)
    candidate.mkdir(parents=True, exist_ok=True)
    return candidate


APP_DATA_DIR = _resolve_app_data_dir()

OUTPUTS_DIR = APP_DATA_DIR / "outputs"
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)

# ============================================================
# Settings
# ============================================================

SETTINGS_DIR = APP_DATA_DIR
SETTINGS_DIR.mkdir(parents=True, exist_ok=True)
SETTINGS_FILE = SETTINGS_DIR / "settings.json"

DEFAULT_APP_SETTINGS = AppSettings()

from app_factory import DEFAULT_ALLOWED_ORIGINS, create_app
from desktop_cors import desktop_allowed_origins
from state import RuntimeConfig, build_initial_state

runtime_config = RuntimeConfig(
    outputs_dir=OUTPUTS_DIR,
    settings_file=SETTINGS_FILE,
)

# A test instance never reads or writes the person's projects (11-09: a test install's template sync rebound every
# director project in ~/Movies/ADu Director Assets): it stops here and says why, before anything opens them.
from services.app_paths import PersonProjectsProtectedError, projects_root as _checked_projects_root
try:
    _checked_projects_root()
except PersonProjectsProtectedError as _protected:
    logger.error("%s", _protected)
    sys.exit(78)

handler = build_initial_state(runtime_config, DEFAULT_APP_SETTINGS)

auth_token = os.environ.get("ADUDIR_AUTH_TOKEN", "")
admin_token = os.environ.get("ADUDIR_ADMIN_TOKEN", "")

app = create_app(handler=handler, allowed_origins=desktop_allowed_origins(DEFAULT_ALLOWED_ORIGINS, os.environ.get("ADUDIR_RENDERER_ORIGIN")), auth_token=auth_token,
                 admin_token=admin_token, template_sync_enabled=os.environ.get('ADUDIR_TEMPLATE_SYNC', '1') != '0',
                 # 阿杜接活：外部助手专用的窄令牌(Electron 生成，只开 /api/assistant-gateway/agent/)。
                 assistant_token=os.environ.get("ADUDIR_ASSISTANT_TOKEN", ""))


def log_hardware_info() -> None:
    """Log runtime hardware and environment details."""
    logger.info(f"Platform: {platform.system()} ({platform.machine()})")
    logger.info(f"Python: {sys.version.split()[0]}")


if __name__ == "__main__":
    import asyncio
    import uvicorn

    port = int(os.environ.get("ADUDIR_PORT") or 0)
    logger.info("=" * 60)
    logger.info("ADu Director Backend (FastAPI + Uvicorn)")
    log_hardware_info()
    logger.info("=" * 60)

    # Use our root logging config so uvicorn logs go to stdout (not its
    # default stderr), letting Electron tag them correctly as INFO.
    log_config: dict[str, object] = {
        "version": 1,
        "disable_existing_loggers": False,
        # No query-string secret reaches a log line (uvicorn writes a WebSocket's ?token= when it accepts it).
        "filters": {"query_secrets": {"()": "logging_policy.QuerySecretFilter"}},
        "handlers": {
            "default": {
                "class": "logging.StreamHandler",
                "stream": "ext://sys.stdout",
                "filters": ["query_secrets"],
            },
        },
        "loggers": {
            "uvicorn": {"handlers": ["default"], "level": "INFO"},
            "uvicorn.error": {"handlers": ["default"], "level": "INFO", "propagate": False},
            "uvicorn.access": {"handlers": ["default"], "level": "INFO", "propagate": False},
        },
    }

    import socket as _socket

    # Bind the socket ourselves so we know the actual port before uvicorn starts.
    sock = _socket.socket(_socket.AF_INET, _socket.SOCK_STREAM)
    if os.name == "nt":
        # Windows-adapt 11-15: SO_REUSEADDR there lets a second socket take a port still in use (a crash restart
        # reusing its port next to a backend that never died); exclusive use refuses that instead.
        sock.setsockopt(_socket.SOL_SOCKET, getattr(_socket, "SO_EXCLUSIVEADDRUSE", -5), 1)
    else:
        sock.setsockopt(_socket.SOL_SOCKET, _socket.SO_REUSEADDR, 1)
    sock.bind(("127.0.0.1", port))
    actual_port = int(sock.getsockname()[1])

    config = uvicorn.Config(app, host="127.0.0.1", port=actual_port, log_level="info", access_log=False, log_config=log_config)
    server = uvicorn.Server(config)

    _orig_startup = server.startup

    async def _startup_with_ready_msg(sockets: list[_socket.socket] | None = None) -> None:
        await _orig_startup(sockets=sockets)
        if server.started:
            # Keep the newline in the same write so a background logger cannot insert a line between them.
            sys.stdout.write(f"Server running on http://127.0.0.1:{actual_port}\n")
            sys.stdout.flush()

    server.startup = _startup_with_ready_msg  # type: ignore[assignment]

    asyncio.run(server.serve(sockets=[sock]))
