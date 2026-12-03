"""FakePhotoAvatarService — 测试用 + 用户未配置 RunningHub key 时的降级路径。

行为:把照片定格成一段视频(时长 = 配音时长)+ mux 配音。若 ffmpeg 不可用,
退化成只复制一张图占位,保证管线端到端能跑完。

这是优雅降级路径 —— UI 会提示"未配置数字人 key,产物为照片占位",而不是
预览时直接 HTTP 500。
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from services.photo_avatar_service.photo_avatar_service import (
    PhotoAvatarResult,
    PhotoAvatarService,
)


class FakePhotoAvatarService(PhotoAvatarService):
    """返回一段(照片定格 + 配音)的 mp4 代替真实数字人。"""

    def __init__(self, *, ffmpeg_path: str = "ffmpeg") -> None:
        self._ffmpeg = ffmpeg_path
        # 记每次调用,便于测试断言 handler 真的逐镜迭代而非缓存。
        self.calls: list[tuple[Path, Path]] = []

    def generate(
        self,
        *,
        photo_path: Path,
        audio_path: Path,
        out_dir: Path,
        basename: str,
        audio_duration_ms: int | None = None,
    ) -> PhotoAvatarResult:
        out_dir.mkdir(parents=True, exist_ok=True)
        target = out_dir / f"{basename}.mp4"
        if not photo_path.is_file():
            raise FileNotFoundError(f"photo missing: {photo_path}")
        if not audio_path.is_file():
            raise FileNotFoundError(f"audio missing: {audio_path}")
        self.calls.append((photo_path, audio_path))
        duration_ms = audio_duration_ms or _probe_duration_ms(audio_path) or 3000
        # 用 ffmpeg 把单图循环成视频 + 配音,-shortest 让视频跟音频等长。
        # **关键**:必须配 `-t` 硬上限 —— `-loop 1` 配不可解析的音频时 `-shortest`
        # 永不触发,ffmpeg 会无限循环这张图卡死。`-t` 给个上界兜底。再加 timeout 二保险。
        cap_sec = max(0.5, min(duration_ms / 1000.0, 600.0))
        try:
            subprocess.run(
                [
                    self._ffmpeg,
                    "-y",
                    "-loglevel", "error",
                    "-loop", "1",
                    "-t", f"{cap_sec:.3f}",
                    "-i", str(photo_path),
                    "-i", str(audio_path),
                    "-c:v", "libx264",
                    "-tune", "stillimage",
                    "-pix_fmt", "yuv420p",
                    "-c:a", "aac",
                    "-shortest",
                    str(target),
                ],
                check=True,
                capture_output=True,
                timeout=120,
            )
        except (subprocess.CalledProcessError, FileNotFoundError, subprocess.TimeoutExpired):
            # 连图都拷过去(改扩展名),至少产物路径存在。
            shutil.copy2(photo_path, target)
        return PhotoAvatarResult(
            output_path=str(target.resolve()),
            duration_ms=duration_ms,
            provider_job_id=None,
            consume_coins=None,
        )

    def is_configured(self) -> bool:
        # Fake 永远可用 —— 它就是兜底路径。
        return True


def _probe_duration_ms(path: Path) -> int | None:
    """best-effort 用 ffprobe 探时长,任何错误返回 None 让调用方用默认值。"""
    try:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(path),
            ],
            stderr=subprocess.DEVNULL,
        )
        sec = float(out.decode().strip())
        return int(sec * 1000)
    except Exception:
        return None
