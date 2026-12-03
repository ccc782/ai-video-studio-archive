"""D1 (02 11-12): what the person reads never names the company or model behind our own services.

The services keep their own wording in logs (``logging_policy``); what goes back to the app as an error is said by what
it does — 配音、语音识别、视频生成、AI 服务 — at the HTTP boundary (``app_factory``). Names of the person's own assistants
(Claude Code, Codex, 豆包 …, DECISIONS 16) are not ours and are not touched here.
"""

from __future__ import annotations

import re

# longest first: a whole phrase is replaced before its parts
_RULES: tuple[tuple[re.Pattern[str], str], ...] = tuple(
    (re.compile(pattern), plain)
    for pattern, plain in (
        # keys and settings named after a company: the person only needs to know a service key is missing
        # (an environment variable's name; error codes such as GEMINI_API_KEY_MISSING are the app's own and stay)
        (r"\b[A-Z_]*(?:GEMINI|XAI|ANTHROPIC|CHATGPT|OPENAI|VOLC|VOLCENGINE|FAL|RUNNINGHUB|WAVESPEED|TIKHUB|JIMENG|SEEDANCE|ELEVENLABS|VIDU|KLING)[A-Z_]*_(?:KEY|TOKEN|SECRET|URL|ID)\b", "服务密钥"),
        (r"(?i)\bfal(?:\.ai)? ?key\b", "服务密钥"),
        (r"Volcengine (?:V1 )?TTS|火山(?:引擎)? ?TTS", "配音服务"),
        (r"Volcengine 声音复刻|火山(?:引擎)?声音复刻", "声音复刻"),
        (r"火山(?:引擎)?(?:大模型)? ?ASR|火山语音识别", "快速语音识别"),
        (r"Gemini (?:TTS|dubbing TTS)", "多语言配音"),
        (r"Gemini (?:ASR|多语言转录)|Gemini 语音识别", "语音识别"),
        (r"(?:Seedance|即梦)(?: 2\.0)?(?: CLI| Pro| Fast| Mini)?|Dreamina(?: CLI)?|Doubao[- ]?Seedream|Seedream(?: [\d.]+)?", "视频生成"),
        (r"\b(?:Veo|Grok)(?: [\d.]+)?(?: Imagine)?\b|\bxAI\b|Kling|可灵", "视频生成"),
        (r"RunningHub(?: InfiniteTalk)?|WaveSpeed|\bVidu\b|OmniHuman", "云端渠道"),
        (r"MiniMax H3", "视频生成"),
        (r"ElevenLabs(?: Scribe)?", "云端音频服务"),
        (r"TikHub", "下载线路"),
        (r"GPT (?:图片服务)", "图片服务"),
        (r"ChatGPT 代理|ChatGPT|OpenAI|Anthropic(?: Claude)?|Claude chat|谷歌 Gemini|Gemini(?: [\d.]+)?(?: Pro| Flash(?: Lite)?)?(?: vision)?", "AI 服务"),
        (r"\bGPT(?:[-‑ ]?[\d.]+)?(?: (?:Sol|Luna|Astra|Terra))?", "AI"),
        (r"\b(?:Sol|Luna) [\d.]+\b", "AI"),
        (r"火山引擎|火山方舟|火山|Volcengine|\bArk\b", "云服务"),
        (r"\bfal\b", "云端"),
    )
)


# a message that is only an error code (the app matches it as it is)
_CODE = re.compile(r"[A-Z][A-Z0-9_]+")


def plain_vendor_text(text: str) -> str:
    """The same message with our providers said by what they do."""
    if not text or _CODE.fullmatch(text.strip()):
        return text
    for pattern, plain in _RULES:
        text = pattern.sub(plain, text)
    return text
