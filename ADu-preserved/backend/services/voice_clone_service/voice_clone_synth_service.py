"""Zero-shot 声音克隆合成 Protocol — (文本 + 参考音频) → 克隆音色的配音。

跟 ``VolcengineMegaTtsService``(火山复刻:先训练拿持久 ``S_xxx`` speaker_id,再用
火山 TTS 合成)不同:这条是**零样本**——每次给一段 5–15s 参考音频 + 文本,云端
当场克隆音色念出来,没有持久 speaker_id。用于"用户上传自己的声音 → 数字人用它说话"。

两个实现并列:
  • ``RunningHubVoiceCloneService`` —— RunningHub 云 ComfyUI(IndexTTS2 零样本 workflow)。
    RH币计费,CN-hosted。上传参考音频 + 文本 → 跑 workflow → 轮询 → 下载中性输出。
  • ``FakeRunningHubVoiceCloneService`` —— 写一段确定性占位音频 + SRT,用于测试 +
    "未配置 key" 的降级路径,让管线端到端能跑完。

返回 ``VoiceCloneSynthResult``,字段对齐 ``tts_service.TtsResult``(audio_path/
caption_path/duration_ms)→ 在 voiceover handler 的每个 TTS 分支点可直接顶替火山结果。
"""

from __future__ import annotations

from pathlib import Path
from typing import Protocol, TypedDict


class VoiceCloneSynthResult(TypedDict, total=False):
    """一次零样本克隆合成的产物。

    ``audio_path`` / ``caption_path`` / ``duration_ms`` 三件套与 ``TtsResult`` 同形,
    使本结果在 handler 的 TTS 分支点可作 drop-in 顶替火山合成结果。
    ``provider_job_id`` 上游任务 id(fake 为 None);``consume_coins`` 实际消耗 RH币
    (fake 为 None)—— 计费 settle 时可读它做精确对账。
    """
    audio_path: str
    caption_path: str
    duration_ms: int
    provider_job_id: str | None
    consume_coins: int | None


class VoiceCloneSynthError(Exception):
    """零样本克隆合成不可恢复地失败时抛出(网络/配额/内容被拒/输入不可达/超时)。"""


class VoiceCloneSynthService(Protocol):
    """从 (文本, 参考音频) 零样本克隆合成一段配音。

    实现是同步阻塞(轮询式)的 —— voiceover handler 已在线程池里跑。

    Inputs:
      - ``text``: 要合成的文字。
      - ``reference_audio_path``: 本地 5–15s 参考音频(mp3/wav),克隆它的音色。
      - ``out_dir``: 产物落地目录(不存在则创建)。
      - ``basename``: 输出文件名主干(无扩展名)。

    Output: ``VoiceCloneSynthResult``,含绝对 audio_path + caption_path(自生成 SRT)+ duration_ms。
    """

    def synthesize_clone(
        self,
        *,
        text: str,
        reference_audio_path: Path,
        out_dir: Path,
        basename: str,
        emotion: str | None = None,
    ) -> VoiceCloneSynthResult: ...

    def is_configured(self) -> bool: ...
