"""视频模型能力契约(后端侧)—— 提交前参数校验 + ratio→size 解析。

现状:各 ``*_video_gen_service`` 自己硬编码 ratio/resolution 映射(jimeng
``_resolution_from_height``/``_ratio_from_wh``),没有统一契约;非法比例/时长要到 Ark/Veo
返 400 才发现(已扣费/已排队)。本模块把"每个模型支持什么"集中成确定性注册表,提供:
  · ``resolve_capability(model)`` —— 前缀匹配拿能力声明
  · ``validate_video_options(...)`` —— 提交前校验比例/分辨率/时长,返回 issues(空=合法)
  · ``ratio_to_size(ratio, resolution)`` —— 比例×分辨率 → (w,h);供参考帧画幅与视频对齐

数值与 ``frontend/lib/models.ts MODEL_CAPS`` + ``seedance_lint._DURATION_BY_MODEL`` 同源
(改一处三处对齐)。各 service 可增量采纳,不强制改现有签名(本轮零回归)。
"""

from __future__ import annotations

from dataclasses import dataclass, field

# 分辨率短码 → 高度(px)。宽度由比例推。
_RES_HEIGHT: dict[str, int] = {"480p": 480, "540p": 540, "720p": 720, "1080p": 1080, "2k": 1440}
# 比例 → w/h 比值
_RATIO_VALUE: dict[str, float] = {
    "16:9": 16 / 9, "9:16": 9 / 16, "4:3": 4 / 3, "3:4": 3 / 4, "1:1": 1.0, "21:9": 21 / 9,
}

_ALL_RES = frozenset({"720p", "1080p", "2k"})
_COMMON_ASPECT = frozenset({"16:9", "9:16", "4:3", "3:4", "1:1", "21:9"})
_SEEDANCE_ASPECT = _COMMON_ASPECT | {"adaptive"}


@dataclass(frozen=True)
class VideoCapability:
    provider: str
    aspect_ratios: frozenset[str]
    resolutions: frozenset[str]
    duration_min: int = 5
    duration_max: int = 15
    duration_discrete: tuple[int, ...] = field(default=())   # 非空 → 只接受这些离散值
    supports_seed: bool = False
    supports_audio: bool = False
    supports_watermark: bool = False
    supports_last_frame: bool = False

    def duration_ok(self, seconds: float) -> bool:
        if seconds == -1:   # 智能时长 sentinel
            return True
        if self.duration_discrete:
            return int(seconds) in self.duration_discrete
        return self.duration_min <= seconds <= self.duration_max


# 前缀匹配注册表(按 model id / provider 的前缀)。顺序:更具体的前缀在前。
_REGISTRY: tuple[tuple[str, VideoCapability], ...] = (
    ("doubao-seedance-2-0-fast", VideoCapability(
        "ark", _SEEDANCE_ASPECT, frozenset({"480p", "720p"}), 4, 15,
        supports_seed=True, supports_audio=True, supports_watermark=True, supports_last_frame=True)),
    ("doubao-seedance-2-0-mini", VideoCapability(
        "ark", _SEEDANCE_ASPECT, frozenset({"480p", "720p"}), 4, 15,
        supports_seed=True, supports_audio=True, supports_watermark=True, supports_last_frame=True)),
    ("doubao-seedance-2-0", VideoCapability(
        "ark", _SEEDANCE_ASPECT, frozenset({"480p", "720p", "1080p"}), 4, 15,
        supports_seed=True, supports_audio=True, supports_watermark=True, supports_last_frame=True)),
    ("doubao-seedance", VideoCapability(   # 1.x / pro
        "ark", _COMMON_ASPECT, _ALL_RES, 5, 15,
        supports_seed=True, supports_audio=True, supports_watermark=True, supports_last_frame=True)),
    ("veo", VideoCapability(
        "veo", frozenset({"16:9", "9:16"}), frozenset({"720p", "1080p"}), 4, 8,
        duration_discrete=(4, 6, 8), supports_audio=True)),
    ("grok", VideoCapability(
        "grok", _COMMON_ASPECT, frozenset({"720p"}), 1, 10)),
    ("kling", VideoCapability(
        "kling", frozenset({"16:9", "9:16", "1:1"}), frozenset({"720p", "1080p"}), 5, 10)),
)

# 未识别模型回退(本 app 创作主档 = Seedance 2.0)。
_DEFAULT = _REGISTRY[2][1]


def resolve_capability(model: str) -> VideoCapability:
    m = (model or "").lower()
    for prefix, cap in _REGISTRY:
        if m.startswith(prefix) or prefix in m:
            return cap
    return _DEFAULT


def ratio_to_size(aspect_ratio: str, resolution: str) -> tuple[int, int]:
    """比例×分辨率 → (width, height),偶数对齐。

    分辨率短码按**短边**约定(与前端/jimeng 一致:720p=短边 720),方向由比例定:
    横屏/方(w/h≥1)短边=高;竖屏(w/h<1)短边=宽。未知比例按 16:9,未知分辨率按 720p。
    """
    short = _RES_HEIGHT.get(resolution.lower(), 720)
    rv = _RATIO_VALUE.get(aspect_ratio, 16 / 9)
    if rv >= 1:               # 横屏 / 方:短边是高
        h = short
        w = int(round(h * rv))
    else:                     # 竖屏:短边是宽
        w = short
        h = int(round(w / rv))
    # 编码器友好:宽高都取偶数
    return (w - (w % 2), h - (h % 2))


def validate_video_options(
    model: str, *,
    aspect_ratio: str = "",
    resolution: str = "",
    duration: float | None = None,
) -> list[str]:
    """提交前校验,返回 issue 文案列表(空=合法)。比 Ark/Veo 返 400 早一步拦。"""
    cap = resolve_capability(model)
    issues: list[str] = []
    if aspect_ratio and aspect_ratio not in cap.aspect_ratios:
        issues.append(f"{cap.provider} 不支持比例 {aspect_ratio}(支持 {sorted(cap.aspect_ratios)})")
    if resolution and resolution.lower() not in cap.resolutions:
        issues.append(f"{cap.provider} 不支持分辨率 {resolution}(支持 {sorted(cap.resolutions)})")
    if duration is not None and not cap.duration_ok(duration):
        if cap.duration_discrete:
            issues.append(f"{cap.provider} 时长仅支持 {list(cap.duration_discrete)}s,收到 {duration}s")
        else:
            issues.append(f"{cap.provider} 时长 {duration}s 超出 {cap.duration_min}-{cap.duration_max}s")
    return issues


__all__ = [
    "VideoCapability", "resolve_capability", "ratio_to_size", "validate_video_options",
]
