"""Photo-avatar service: (photo, audio) → 数字人口播 mp4。

口播助手的 ``photo_avatar`` source_kind 用它:一张人像 + 一段配音 → 会说话的
talking-head。区别于对口型 lipsync(驱动已有视频的嘴)—— 这里只有静态图,模型
要自己生成头部/口型/手势。

多实现,app_handler 按 env/admin key 选(``PHOTO_AVATAR_PROVIDER`` 可切换):
  • ``WaveSpeedPhotoAvatarService`` — WaveSpeedAI(同款 InfiniteTalk/MultiTalk,~2min,
    快 8-15×)。海外平台,输入要公网 URL。RunningHub 太慢的快速替代。
  • ``RunningHubPhotoAvatarService`` — RunningHub 云 ComfyUI(WanVideo2.1 multitalk)。
    CN-hosted,慢(15-30min),现降为**兜底**。
  • ``OmniHumanPhotoAvatarService`` — 火山引擎 OmniHuman1.5(智能视觉服务,国内直连、中文口型强)。
    鉴权 **AK/SK V4 签名**(omnihuman-ak/sk 或 volcengine-ak/sk,非 Ark 单 key);输入要公网 URL。
  • ``FakePhotoAvatarService`` — 照片定格 + mux 配音。测试 + 无 key 兜底,保证
    管线端到端跑完。
"""

from services.photo_avatar_service.photo_avatar_service import (
    PhotoAvatarError,
    PhotoAvatarResult,
    PhotoAvatarService,
)
from services.photo_avatar_service.fake_photo_avatar_service import FakePhotoAvatarService
from services.photo_avatar_service.runninghub_photo_avatar_service import (
    RunningHubPhotoAvatarService,
)
from services.photo_avatar_service.wavespeed_photo_avatar_service import (
    WaveSpeedPhotoAvatarService,
)
from services.photo_avatar_service.omnihuman_photo_avatar_service import (
    OmniHumanPhotoAvatarService,
)

__all__ = [
    "PhotoAvatarError",
    "PhotoAvatarResult",
    "PhotoAvatarService",
    "FakePhotoAvatarService",
    "RunningHubPhotoAvatarService",
    "WaveSpeedPhotoAvatarService",
    "OmniHumanPhotoAvatarService",
]
