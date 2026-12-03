"""即梦 video generation via the official dreamina CLI binary.

Wraps `dreamina text2video`, `dreamina multimodal2video`, and `dreamina query_result`
commands to provide Seedance 2.0 video generation without needing web sessionid.

Auth: dreamina CLI credential stored at ~/.dreamina_cli/credential.json
(obtained via `dreamina login` or `dreamina login --headless`).
"""

from __future__ import annotations

import json
import logging
import shutil
import subprocess
from pathlib import Path
from typing import Any, cast

logger = logging.getLogger(__name__)

_CREDENTIAL_PATH = Path.home() / ".dreamina_cli" / "credential.json"

# Map our internal model IDs to dreamina CLI --model_version values
_MODEL_MAP: dict[str, str] = {
    "jimeng-cli-2-0-pro":  "seedance2.0",
    "jimeng-cli-2-0-fast": "seedance2.0fast",
}

# Map (width, height) → dreamina CLI --ratio
_RATIO_MAP: dict[tuple[int, int], str] = {
    (1280, 720):  "16:9",
    (720, 1280):  "9:16",
    (960, 720):   "4:3",
    (720, 960):   "3:4",
    (720, 720):   "1:1",
    (1024, 576):  "16:9",
    (576, 1024):  "9:16",
}


def _find_dreamina() -> str:
    """Locate the dreamina binary, raising RuntimeError if not found."""
    path = shutil.which("dreamina")
    if path is None:
        raise RuntimeError(
            "未找到 dreamina CLI。请安装即梦官方 CLI 工具后重试。"
        )
    return path


def _run_cli(args: list[str], *, timeout: int = 30) -> str:
    """Run a dreamina CLI command and return stdout.

    Raises RuntimeError with a user-friendly message on failure.
    """
    bin_path = _find_dreamina()
    cmd = [bin_path, *args]
    logger.info("[dreamina-cli] running: %s", " ".join(cmd))
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        raise RuntimeError(f"dreamina CLI 命令超时 ({timeout}s)")

    stdout = result.stdout.strip()
    stderr = result.stderr.strip()

    if result.returncode != 0:
        # Try to extract a meaningful error
        err_msg = stderr or stdout or f"exit code {result.returncode}"
        logger.error("[dreamina-cli] failed (rc=%d): %s", result.returncode, err_msg)
        if "未检测到有效登录态" in err_msg or "credential" in err_msg.lower():
            raise RuntimeError(
                "即梦 CLI 未登录。请在「设置 → 通用」中使用扫码登录。"
            )
        raise RuntimeError(f"dreamina CLI 错误: {err_msg}")

    logger.info("[dreamina-cli] stdout: %s", stdout[:500])
    return stdout


def _parse_json_output(raw: str) -> dict[str, Any]:
    """Parse JSON from CLI output, handling possible prefix text."""
    # The CLI may print non-JSON lines before the actual JSON
    for line in raw.splitlines():
        line = line.strip()
        if line.startswith("{"):
            try:
                return json.loads(line)  # type: ignore[return-value]
            except json.JSONDecodeError:
                continue
    # Try parsing the whole thing
    try:
        return json.loads(raw)  # type: ignore[return-value]
    except json.JSONDecodeError:
        raise RuntimeError(f"无法解析 dreamina CLI 输出: {raw[:300]}")


def _resolve_ratio(width: int, height: int) -> str:
    """Map pixel dimensions to a dreamina ratio string."""
    ratio = _RATIO_MAP.get((width, height))
    if ratio:
        return ratio
    # Fallback: compute from aspect
    if width > height:
        return "16:9"
    elif height > width:
        return "9:16"
    return "1:1"


def _extract_video_url(data: dict[str, Any]) -> str:
    """Extract video URL from various possible CLI output structures."""
    url = str(data.get("video_url", "") or data.get("result_url", "") or data.get("url", ""))
    if url:
        return url
    nested = data.get("result")
    if isinstance(nested, dict):
        d = cast("dict[str, Any]", nested)
        url = str(d.get("video_url", "") or d.get("url", ""))
        if url:
            return url
    items_val = data.get("items") or data.get("results")
    if isinstance(items_val, list) and items_val:
        first_item = cast("Any", items_val[0])
        if isinstance(first_item, dict):
            d2 = cast("dict[str, Any]", first_item)
            url = str(d2.get("video_url", "") or d2.get("url", ""))
    return url


class DreaminaCliVideoGenService:
    """VideoGenService implementation using the dreamina CLI binary."""

    @staticmethod
    def is_logged_in() -> bool:
        """Check if dreamina CLI has a valid credential."""
        if not _CREDENTIAL_PATH.exists():
            return False
        try:
            data = json.loads(_CREDENTIAL_PATH.read_text())
            return bool(data.get("auth_token"))
        except (json.JSONDecodeError, OSError):
            return False

    def submit_text_to_video(
        self,
        *,
        prompt: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        material_paths: list[str] | None = None,
    ) -> str:
        """Submit a video generation task via dreamina CLI. Returns submit_id."""
        model_version = _MODEL_MAP.get(model, "seedance2.0fast")
        ratio = _resolve_ratio(width, height)

        # If we have material images, use multimodal2video (全能参考 mode)
        if material_paths:
            args = ["multimodal2video"]
            for img_path in material_paths:
                # Resolve file:// URLs to plain paths
                p = img_path
                if p.startswith("file://"):
                    p = p[7:]
                if Path(p).exists():
                    args.extend(["--image", p])
            if prompt:
                args.extend(["--prompt", prompt])
            args.extend([
                "--duration", str(duration),
                "--ratio", ratio,
                "--model_version", model_version,
                "--poll", "0",
            ])
        else:
            args = [
                "text2video",
                "--prompt", prompt,
                "--duration", str(duration),
                "--ratio", ratio,
                "--model_version", model_version,
                "--poll", "0",
            ]

        raw = _run_cli(args, timeout=60)
        data = _parse_json_output(raw)

        submit_id = data.get("submit_id") or data.get("task_id") or data.get("id")
        if not submit_id:
            # Some CLI versions may just print the submit_id as plain text
            for line in raw.splitlines():
                line = line.strip()
                if line and not line.startswith("{") and not line.startswith("["):
                    submit_id = line
                    break

        if not submit_id:
            raise RuntimeError(f"dreamina CLI 未返回 submit_id: {raw[:300]}")

        logger.info("[dreamina-cli] submitted task: %s", submit_id)
        return str(submit_id)

    def submit_image_to_video(
        self,
        *,
        prompt: str,
        image_url: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
    ) -> str:
        """Submit an image-to-video task via dreamina CLI."""
        model_version = _MODEL_MAP.get(model, "seedance2.0fast")
        ratio = _resolve_ratio(width, height)

        # Resolve file:// URL
        image_path = image_url
        if image_path.startswith("file://"):
            image_path = image_path[7:]

        args = [
            "image2video",
            "--image", image_path,
            "--duration", str(duration),
            "--ratio", ratio,
            "--model_version", model_version,
            "--poll", "0",
        ]
        if prompt:
            args.extend(["--prompt", prompt])

        raw = _run_cli(args, timeout=60)
        data = _parse_json_output(raw)

        submit_id = data.get("submit_id") or data.get("task_id") or data.get("id")
        if not submit_id:
            for line in raw.splitlines():
                line = line.strip()
                if line and not line.startswith("{") and not line.startswith("["):
                    submit_id = line
                    break

        if not submit_id:
            raise RuntimeError(f"dreamina CLI 未返回 submit_id: {raw[:300]}")

        logger.info("[dreamina-cli] submitted i2v task: %s", submit_id)
        return str(submit_id)

    def get_task_status(self, task_id: str) -> dict[str, object]:
        """Poll task status via dreamina query_result.

        Returns dict with:
          - status: "pending" | "running" | "done" | "error"
          - video_url: str (when done)
          - error: str (when error)
        """
        raw = _run_cli(["query_result", "--submit_id", task_id], timeout=30)
        data = _parse_json_output(raw)

        # Normalize status from CLI output
        cli_status = str(data.get("gen_status") or data.get("status") or "unknown").lower()

        if cli_status in ("success", "done", "completed"):
            video_url = _extract_video_url(data)
            if video_url:
                return {"status": "done", "video_url": video_url}
            return {"status": "running"}  # Got success but no URL yet

        if cli_status in ("failed", "error", "failure"):
            err_val = str(data.get("error") or data.get("message") or data.get("fail_msg") or "生成失败")
            return {"status": "error", "error": err_val}

        if cli_status in ("pending", "submitted", "queued", "waiting"):
            return {"status": "pending"}

        # Default: treat as running
        return {"status": "running"}
