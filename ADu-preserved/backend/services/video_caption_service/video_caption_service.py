"""Video caption — 看视频镜头关键帧反推 AIGC 视频生成提示词。

用 Gemini Flash 看 N 张关键帧 + 镜头时长，输出适合 Sora / Kling /
Seedance 等 AIGC 视频模型的标准化提示词字段，对应 popcut.shotCard
的关键字段（description / shot_type / camera_movement / lighting / mood /
dialogue），让"参考视频翻拍"功能能一键填进短剧分镜卡。

设计要点：
  • 复用 ``VideoProbeService`` 抽帧
  • 参照 ``voiceover.scene_analysis_agent`` 的 Gemini Flash + base64
    inline 模式 + api_key callable 注入
  • Prompt 工程是质量核心 —— 输出 schema 严格固定，避免下游解析失败
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol, cast

from gemini_client_factory import make_gemini_client
from services.video_probe_service import VideoProbeService

_logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-flash-latest"
_KEYFRAMES_PER_SHOT = 3
_MAX_ATTEMPTS = 3
_RETRY_SLEEP_SECONDS = 1.0


class VideoCaptionError(RuntimeError):
    """无 API key / Gemini 调用失败 / JSON 解析失败 / 关键帧抽取失败时抛。"""


@dataclass(frozen=True)
class ShotCaption:
    """一段镜头反推出的 AIGC 提示词字段，对应 popcut.shotCard 的关键字段。"""
    description: str
    shot_type: str            # ECU / CU / MCU / MS / MLS / LS / ELS
    camera_movement: str      # fixed / dolly_in / dolly_out / dolly_left / dolly_right / jib_up / jib_down / handheld / none
    lighting: str
    mood: str
    dialogue: str | None      # 能从口型/字幕看出说话内容时填，否则 None


class VideoCaptionService(Protocol):
    def caption_shot(
        self,
        video_path: Path,
        *,
        start_ms: int,
        end_ms: int,
    ) -> ShotCaption: ...


_SYSTEM_PROMPT = """你是 AIGC 视频生成提示词专家。看下面的视频镜头关键帧，反推出能让 Sora / Kling / Seedance 等模型重新生成相似镜头的标准化提示词。

输出严格 JSON，不要 markdown 围栏，不要解释：
{
  "description": "用 2-3 句中文描述这个镜头：主体+动作+背景+氛围。可以直接喂给 AIGC 视频模型生成相似镜头。例：'一名年轻女性穿浅色风衣，在雨夜街角缓慢走向镜头，霓虹反光在湿漉漉的地面上摇晃。'",
  "shot_type": "从下面选一个：ECU(极特写)/CU(特写)/MCU(中近景)/MS(中景)/MLS(中远景)/LS(远景)/ELS(极远景)；不确定填 MS",
  "camera_movement": "从下面选一个：fixed(固定), dolly_in(推近), dolly_out(拉远), dolly_left(左移), dolly_right(右移), jib_up(上升), jib_down(下降), handheld(手持), none(不确定)",
  "lighting": "用一句话描述光线，例如：'柔和窗光从左侧打入，背光剪影' 或 '高对比霓虹光，冷蓝主调'",
  "mood": "镜头情绪，例如：'紧张悬疑', '温馨日常', '史诗壮丽', '冷峻孤独'",
  "dialogue": null 或 "如果画面里能看出有角色在说话（口型张合明显或画面有字幕），写出大致台词的中文；不能凭空捏造 — 看不出就填 null"
}

仅输出 JSON，不要 ```json 围栏。"""


class VideoCaptionServiceImpl:
    """Gemini Flash backed implementation. 与 scene_analysis_agent 同样的
    api_key callable + REST transport 模式（运行时换 key 不用重启）。"""

    def __init__(
        self,
        *,
        api_key: str | Any,
        probe: VideoProbeService,
        model: str = _DEFAULT_MODEL,
    ) -> None:
        self._api_key_src = api_key if callable(api_key) else (lambda k=api_key: k)
        self._probe = probe
        self._model = model

    def caption_shot(
        self,
        video_path: Path,
        *,
        start_ms: int,
        end_ms: int,
    ) -> ShotCaption:
        from google.genai import types
        if not video_path.is_file():
            raise VideoCaptionError(f"video file not found: {video_path}")
        if end_ms <= start_ms:
            raise VideoCaptionError(f"invalid span: {start_ms} → {end_ms}")
        api_key = self._api_key_src()
        if not api_key:
            raise VideoCaptionError("需要登录 — 视频字幕生成要求账号登录")
        client = make_gemini_client(str(api_key))

        # 在镜头时间范围内均匀抽 3 帧
        span_ms = end_ms - start_ms
        keyframes_dir = video_path.parent / ".caption_kf"
        keyframes_dir.mkdir(parents=True, exist_ok=True)
        frames: list[Path] = []
        for i in range(1, _KEYFRAMES_PER_SHOT + 1):
            ts = start_ms + int(span_ms * i / (_KEYFRAMES_PER_SHOT + 1))
            fname = keyframes_dir / f"shot_{start_ms}_{end_ms}_kf{i}.jpg"
            try:
                self._probe.extract_keyframe(video_path, ts, fname)
                frames.append(fname)
            except Exception as exc:
                _logger.warning(
                    "[VideoCaption] keyframe extract failed at %dms: %s", ts, exc,
                )
        if not frames:
            raise VideoCaptionError("关键帧提取全部失败 — 检查 ffmpeg / 视频可读性")

        user_text = (
            f"镜头时长: {span_ms / 1000:.1f}s\n"
            f"镜头时间戳: {start_ms}ms → {end_ms}ms（在源视频中的位置）\n"
            f"关键帧数: {len(frames)}\n\n"
            "看完关键帧后输出 JSON。"
        )
        contents: list[Any] = [user_text]
        for p in frames:
            contents.append(types.Part.from_bytes(
                data=p.read_bytes(),
                mime_type="image/jpeg",
            ))

        config = types.GenerateContentConfig(system_instruction=_SYSTEM_PROMPT)

        last_exc: Exception | None = None
        reply_text = ""
        for attempt in range(1, _MAX_ATTEMPTS + 1):
            try:
                resp: Any = client.models.generate_content(
                    model=self._model,
                    contents=contents,
                    config=config,
                )
                reply_text = str(resp.text or "")
                break
            except Exception as exc:
                last_exc = exc
                _logger.warning(
                    "[VideoCaption] attempt %d/%d failed: %s",
                    attempt, _MAX_ATTEMPTS, exc,
                )
                if attempt < _MAX_ATTEMPTS:
                    time.sleep(_RETRY_SLEEP_SECONDS * attempt)

        # 抽完帧就 cleanup —— 调试时调 logger
        for f in frames:
            try:
                f.unlink(missing_ok=True)
            except OSError:
                pass

        if not reply_text:
            raise VideoCaptionError(
                f"Gemini 调用失败（{_MAX_ATTEMPTS} 次重试后）：{last_exc}"
            )

        return _parse_caption(reply_text)


# ── parser ────────────────────────────────────────────────────────────


_VALID_SHOT_TYPES = {"ECU", "CU", "MCU", "MS", "MLS", "LS", "ELS"}
_VALID_CAMERA = {
    "fixed", "dolly_in", "dolly_out", "dolly_left", "dolly_right",
    "jib_up", "jib_down", "handheld", "none",
}


def _parse_caption(reply: str) -> ShotCaption:
    raw = _extract_json(reply)
    if raw is None:
        raise VideoCaptionError(f"无法从 Gemini 输出提取 JSON: {reply[:200]}")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise VideoCaptionError(f"Gemini JSON 不合法: {exc}") from exc
    if not isinstance(data, dict):
        raise VideoCaptionError(f"Gemini 返回不是 object: {type(data).__name__}")
    d = cast(dict[str, Any], data)
    description = str(d.get("description", "")).strip()
    if not description:
        raise VideoCaptionError("description 为空")
    return ShotCaption(
        description=description,
        shot_type=_normalize_shot_type(str(d.get("shot_type", ""))),
        camera_movement=_normalize_camera(str(d.get("camera_movement", ""))),
        lighting=str(d.get("lighting", "")).strip(),
        mood=str(d.get("mood", "")).strip(),
        dialogue=_normalize_dialogue(d.get("dialogue")),
    )


def _normalize_shot_type(s: str) -> str:
    s = s.strip().upper()
    return s if s in _VALID_SHOT_TYPES else "MS"


def _normalize_camera(s: str) -> str:
    s = s.strip().lower()
    return s if s in _VALID_CAMERA else "none"


def _normalize_dialogue(v: Any) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    return s if s and s.lower() != "null" else None


def _extract_json(text: str) -> str | None:
    """从可能包裹在 ```json``` 围栏或周围解释文本中的 reply 提取 JSON 主体。"""
    text = text.strip()
    if text.startswith("```"):
        text = text.lstrip("`")
        if text.lower().startswith(("json\n", "json\r")):
            text = text[5:].lstrip()
        if text.endswith("```"):
            text = text[:-3]
    text = text.strip()
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end < 0 or end <= start:
        return None
    return text[start: end + 1]
