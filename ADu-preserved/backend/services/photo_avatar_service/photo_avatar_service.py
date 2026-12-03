"""Photo-avatar service Protocol — (photo, audio) → talking-head mp4 of the
person in the photo mouthing the audio.

口播助手的 `photo_avatar` source_kind 用它:从**一张静态人像 + 一段配音**直接
生成会说话的数字人视频。这跟对口型 lipsync(驱动**已有视频**的嘴,见
``lipsync_service``)不同 —— 这里只有一张图,模型要自己生成头部/口型/手势动作。

Two implementations live alongside:
  • ``RunningHubPhotoAvatarService`` — RunningHub 云 ComfyUI(WanVideo2.1
    multitalk workflow)。RH币计费,CN-hosted。上传图+音 → 跑 workflow →
    轮询 → 下载 mp4。
  • ``FakePhotoAvatarService`` — 把照片定格成视频 + mux 配音,用于测试 +
    "未配置 key" 的降级路径,让管线端到端能跑完。

Key handling: 真实现从 admin-panel batch / env 读 ``runninghub-api-key``,
该 key NEVER serialized/logged/written to disk by this module.
"""

from __future__ import annotations

from pathlib import Path
from typing import Protocol, TypedDict


class PhotoAvatarResult(TypedDict, total=False):
    """One generated talking-head output.

    ``output_path`` 是绝对路径,指向一段视频:照片中的人脸念着输入音频。
    时长约等于输入音频(供应商可能补几百 ms 收尾)。
    ``duration_ms`` 产物时长。``provider_job_id`` 上游任务 id(fake 为 None);
    ``consume_coins`` 实际消耗的供应商计量单位(RunningHub RH币;fake 为 None)
    —— 计费 settle 时可读它做精确对账。
    """
    output_path: str
    duration_ms: int
    provider_job_id: str | None
    consume_coins: int | None


class PhotoAvatarError(Exception):
    """生成不可恢复地失败时抛出(网络/配额/内容被拒/输入文件不可达/超时)。"""


class PhotoAvatarService(Protocol):
    """从 (photo, audio) 生成数字人口播视频。

    实现是同步阻塞(轮询式)的 —— voiceover handler 已在线程池里跑,webhook
    异步留给将来需要的调用方。

    Inputs:
      - ``photo_path``: 本地人物照片(真实人脸,jpg/png)。供应商从中提取人脸/身形。
      - ``audio_path``: 本地 mp3/wav 配音。
      - ``out_dir``: 产物落地目录(不存在则创建)。
      - ``basename``: 输出文件名主干(无扩展名)。
      - ``audio_duration_ms``: 可选预算时长,省一次本地探测。None = 让实现自己探。

    Output: ``PhotoAvatarResult``,含绝对 output_path。
    """

    def generate(
        self,
        *,
        photo_path: Path,
        audio_path: Path,
        out_dir: Path,
        basename: str,
        audio_duration_ms: int | None = None,
    ) -> PhotoAvatarResult:
        ...

    def is_configured(self) -> bool:
        """能否做真实生成(key 在/依赖齐)。handler 据此决定弹"去配置 key"
        提示,而非让调用直接炸。"""
        ...
