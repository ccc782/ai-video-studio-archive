"""Generate voice sample MP3 files via Volcengine 大模型 TTS 2.0 (V3).

Why Volcengine instead of edge-tts: the app synthesizes narration via
Volcengine at runtime. Generating previews with a *different* engine
(edge-tts) meant the sample clip users heard in the picker didn't match
what they'd actually get. This script rewrites the preview corpus to
call the exact same backend as runtime synthesis → truthful previews.

Usage (new console — preferred):
    export VOLCENGINE_TTS_API_KEY=...
    uv run backend/generate_voice_samples.py

Usage (legacy console — still honored):
    export VOLCENGINE_TTS_APP_ID=...
    export VOLCENGINE_TTS_ACCESS_TOKEN=...
    uv run backend/generate_voice_samples.py

Output: ../frontend/public/voices/{preset_id}.mp3

Coverage strategy:
Volcengine ships ~50 _bigtts voices but only a handful are provisioned
for most accounts. We build 21 differentiated previews from 4 base
voices by varying ``speech_rate`` (-50..100) and pitch (-12..12
semitones, under additions.post_process.pitch) — same pattern the old
edge-tts script used. A production deployment with more voices
provisioned should update ``PRESETS`` below.
"""

import base64
import json
import logging
import os
import sys
import time
import uuid
from typing import Any
from pathlib import Path

try:
    import requests
except ImportError:
    print("请先安装 requests: pip install requests")
    raise

logging.basicConfig(level=logging.INFO, format="%(message)s")
_logger = logging.getLogger("voice-samples")

_ENDPOINT = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"
# Our 4 base speakers (_moon_bigtts / _wvae_bigtts) belong to the 1.0
# catalog. seed-tts-2.0 rejects them with "resource ID is mismatched with
# speaker related resource". If you later switch to _uranus_bigtts /
# saturn_ voices, set this to "seed-tts-2.0".
_RESOURCE_ID = "seed-tts-1.0"
_AUDIO_FORMAT = "mp3"
_SAMPLE_RATE = 24_000
_TIMEOUT = (15, 90)
_MAX_RETRIES = 3
_SUCCESS_CODE = 20_000_000

# Base Volcengine 大模型 2.0 speakers known to be provisioned across standard
# accounts (same IDs used in volcengine_tts_service._VOICE_TO_SPEAKER).
_M_WARM  = "zh_male_ahu_conversation_wvae_bigtts"     # 阿虎：男声，温暖对话
_M_NEWS  = "zh_male_beijingxiaoye_moon_bigtts"        # 北京小爷：男声，沉稳播音
_F_WARM  = "zh_female_shuangkuaisisi_moon_bigtts"     # 爽快思思：女声，清亮默认
_F_NEWS  = "zh_female_wanwanxiaohe_moon_bigtts"       # 湾湾小何：女声，台味播报

# (preset_id, speaker, speech_rate, pitch_rate, sample_text)
#   speech_rate: -50..100 (percent), 0 = default
#   pitch_rate:  -12..12  (semitones), 0 = default
PRESETS: list[tuple[str, str, int, int, str]] = [
    # ── 男声 ──
    ("male_young",    _M_WARM, 5,   2,
     "大家好！我是一个充满活力的少年，每天都有新的冒险在等着我。你准备好了吗？让我们一起出发吧！"),
    ("male_warm",     _M_WARM, 0,   0,
     "你好，很高兴认识你。今天的天气不错，适合出去走走，我来给你讲个故事吧。"),
    ("male_magnetic", _M_WARM, -5, -3,
     "夜深了，城市的灯光渐渐暗淡下来。在这个安静的夜晚，让我用声音陪伴你，走过每一段旅程。"),
    ("male_serious",  _M_NEWS, 0,   0,
     "各位观众朋友们，大家好。今天我们要关注的话题，涉及到每一个人的切身利益。"),
    ("male_elder",    _M_NEWS, -20, -4,
     "孩子啊，爷爷年轻的时候，也经历过不少风雨。人这一辈子，最重要的就是踏踏实实，一步一个脚印。"),
    ("male_heroic",   _M_NEWS, 3,   1,
     "兄弟们，跟我上！不管前方有多少困难，只要我们齐心协力，就没有什么能阻挡我们！"),
    # ── 女声 ──
    ("female_gentle", _F_WARM, 0,   0,
     "你好呀，今天过得怎么样？别着急，慢慢来，我在这里陪着你，什么事情都会好起来的。"),
    ("female_lively", _F_WARM, 5,   3,
     "哇！太棒了！你猜怎么着？我今天发现了一个超级有趣的事情，快来听我说！"),
    ("female_mature", _F_NEWS, -5, -3,
     "在职场这么多年，我明白了一个道理：真正的优雅，是面对任何局面都能从容不迫。"),
    ("female_cold",   _F_WARM, -3, -3,
     "这件事，我已经说得很清楚了。没有必要再重复。你自己考虑清楚吧。"),
    ("female_elder",  _F_NEWS, -20, -5,
     "乖孩子，奶奶给你讲个故事。从前啊，在一个小村庄里，住着一个善良的小姑娘。"),
    ("female_strong", _F_NEWS, 0,   0,
     "各位同事，这个季度的目标已经明确了。时间紧任务重，我们需要马上行动起来。"),
    # ── 中性 ──
    ("neutral_child", _F_WARM, 8,  10,
     "妈妈妈妈！你看你看，那边有一只好大的蝴蝶！我可以去抓它吗？求你了嘛！"),
    ("neutral_gentle",_F_WARM, -3,  0,
     "欢迎收听今天的节目。接下来，让我带你走进一段温暖的故事。"),
    # ── 粤语（无专用 Volcengine 音色，降级为普通话）──
    ("cantonese_male",   _M_WARM, 0,   0,
     "大家好，我係粵語男聲。今日嘅天氣好靚，我哋一齊出去行下啦。"),
    ("cantonese_female", _F_WARM, 0,   0,
     "你好呀，我係粵語女聲。多謝你嚟聽我講嘢，希望你鍾意。"),
    ("cantonese_lady",   _F_NEWS, -3, -1,
     "各位觀眾朋友，歡迎收睇今日嘅節目。我哋即刻開始啦。"),
    # ── 台湾国语 ── (湾湾小何 自带台味)
    ("taiwan_male",   _M_WARM, 0,   1,
     "嗨，大家好。今天我要跟你們分享一個很有趣的故事，你們一定會喜歡的。"),
    ("taiwan_female", _F_NEWS, 0,   0,
     "你好呀，歡迎來到我的節目。今天的主題是關於生活中的小確幸，一起來聊聊吧。"),
    ("taiwan_lady",   _F_NEWS, -3, -1,
     "各位朋友，歡迎收聽今天的分享。讓我們用心感受生活中每一個美好的瞬間。"),
]

OUTPUT_DIR = Path(__file__).parent.parent / "frontend" / "public" / "voices"


def _assemble_audio_from_chunked(resp: requests.Response) -> bytes:  # pyright: ignore[reportUnusedFunction] -- intentionally-kept inline mirror of the backend helper
    """Mirror of volcengine_tts_service._assemble_audio_from_chunked — kept
    inline so this script has no backend-package imports and can run from
    a slim venv with just ``requests``."""
    parts: list[bytes] = []
    for raw_line in resp.iter_lines(decode_unicode=False):
        if not raw_line:
            continue
        try:
            chunk = json.loads(raw_line.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            continue
        code = chunk.get("code")
        if code == _SUCCESS_CODE:
            break
        data = chunk.get("data")
        if isinstance(data, str) and data:
            try:
                parts.append(base64.b64decode(data))
            except (ValueError, TypeError):
                continue
    return b"".join(parts)


def generate_one(
    preset_id: str,
    speaker: str,
    speech_rate: int,
    pitch_rate: int,
    text: str,
    creds: dict[str, str],
) -> bool:
    out_path = OUTPUT_DIR / f"{preset_id}.mp3"
    _logger.info(
        "  生成: %-22s [%s] rate=%+d pitch=%+d",
        out_path.name, speaker, speech_rate, pitch_rate,
    )
    headers: dict[str, str] = {
        "Content-Type":      "application/json",
        "X-Api-Resource-Id": _RESOURCE_ID,
        "X-Api-Request-Id":  uuid.uuid4().hex,
    }
    if creds.get("api_key"):
        headers["X-Api-Key"] = creds["api_key"]
    else:
        headers["X-Api-App-Id"] = creds["app_id"]
        headers["X-Api-Access-Key"] = creds["access_token"]
    audio_params: dict[str, object] = {
        "format":      _AUDIO_FORMAT,
        "sample_rate": _SAMPLE_RATE,
    }
    if speech_rate != 0:
        audio_params["speech_rate"] = speech_rate
    req_params: dict[str, object] = {
        "text":         text,
        "speaker":      speaker,
        "audio_params": audio_params,
    }
    # Pitch in V3 lives at req_params.additions.post_process.pitch
    # (-12..12 semitones), NOT inside audio_params. Server expects
    # ``additions`` to be a JSON-stringified payload (type = jsonstring
    # per the doc), not an object — the Go struct field is typed as
    # string and will 55000000 if we send a raw dict here.
    if pitch_rate != 0:
        req_params["additions"] = json.dumps({"post_process": {"pitch": pitch_rate}})
    body: dict[str, Any] = {
        "user":       {"uid": "adudir_voice_samples"},
        "namespace":  "BidirectionalTTS",
        "req_params": req_params,
    }
    for attempt in range(1, _MAX_RETRIES + 1):
        try:
            resp = requests.post(
                _ENDPOINT, headers=headers, json=body,
                timeout=_TIMEOUT, stream=True,
            )
            if not resp.ok:
                _logger.warning(
                    "    HTTP %s (attempt %d/%d): %s",
                    resp.status_code, attempt, _MAX_RETRIES, resp.text[:300],
                )
                time.sleep(1.5 * attempt)
                continue
            # Debug: log the first non-empty raw chunk + any error codes seen
            # so we can diagnose "空响应" (HTTP 200 but no audio bytes) issues.
            raw_chunks: list[str] = []
            audio_parts: list[bytes] = []
            for raw_line in resp.iter_lines(decode_unicode=False):
                if not raw_line:
                    continue
                try:
                    line_str = raw_line.decode("utf-8")
                except UnicodeDecodeError:
                    continue
                if len(raw_chunks) < 3:
                    raw_chunks.append(line_str[:200])
                try:
                    chunk = json.loads(line_str)
                except json.JSONDecodeError:
                    continue
                code = chunk.get("code")
                if code == _SUCCESS_CODE:
                    break
                if code not in (0, None, _SUCCESS_CODE):
                    _logger.warning(
                        "    业务错误 code=%s msg=%s",
                        code, chunk.get("message", ""),
                    )
                data = chunk.get("data")
                if isinstance(data, str) and data:
                    try:
                        audio_parts.append(base64.b64decode(data))
                    except (ValueError, TypeError):
                        continue
            audio = b"".join(audio_parts)
            if not audio:
                _logger.warning(
                    "    空响应 (attempt %d/%d). 前 3 个原始 chunk: %s",
                    attempt, _MAX_RETRIES, raw_chunks,
                )
                time.sleep(1.5 * attempt)
                continue
            out_path.write_bytes(audio)
            time.sleep(0.8)  # polite rate limit
            return True
        except Exception as exc:
            _logger.warning(
                "    异常 (attempt %d/%d): %s", attempt, _MAX_RETRIES, exc,
            )
            time.sleep(1.5 * attempt)
    _logger.error("    ❌ 失败，跳过: %s", preset_id)
    return False


def main() -> int:
    api_key = os.environ.get("VOLCENGINE_TTS_API_KEY", "").strip()
    app_id = os.environ.get("VOLCENGINE_TTS_APP_ID", "").strip()
    token = os.environ.get("VOLCENGINE_TTS_ACCESS_TOKEN", "").strip()
    if not api_key and not (app_id and token):
        _logger.error(
            "缺少 Volcengine 凭证。任选一种方式：\n"
            "  新版控制台：export VOLCENGINE_TTS_API_KEY=<api_key>\n"
            "  旧版控制台：export VOLCENGINE_TTS_APP_ID=<app_id> "
            "&& export VOLCENGINE_TTS_ACCESS_TOKEN=<access_token>",
        )
        return 1

    creds: dict[str, str] = {}
    if api_key:
        creds["api_key"] = api_key
        _logger.info("鉴权方式: 新版 API Key")
    else:
        creds["app_id"] = app_id
        creds["access_token"] = token
        _logger.info("鉴权方式: 旧版 APP ID + Access Token")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    # SAFETY: never delete the ``v2_*`` demos — those are real distinct voices
    # downloaded from Volcengine's CDN / generated by gen_character_voice_demos.py.
    # This legacy script only owns the pitch-shifted ``PRESETS`` ids below.
    _owned = {pid for pid, *_ in PRESETS}
    for f in OUTPUT_DIR.glob("*.mp3"):
        if f.stem not in _owned:
            continue
        f.unlink()
        _logger.info("  删除旧文件: %s", f.name)
    _logger.info("输出目录: %s\n", OUTPUT_DIR)

    ok = 0
    for preset_id, speaker, speech_rate, pitch_rate, text in PRESETS:
        if generate_one(preset_id, speaker, speech_rate, pitch_rate, text, creds):
            ok += 1

    _logger.info("\n完成：%d / %d 成功", ok, len(PRESETS))
    return 0 if ok == len(PRESETS) else 2


if __name__ == "__main__":
    sys.exit(main())
