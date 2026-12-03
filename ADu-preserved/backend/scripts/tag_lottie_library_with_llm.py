"""P0b · LLM 给 Lottie 库打编导级语义标签.

对 resources/lottie/_annotations.json 里每个未打标的 Lottie，调一次
LLM（默认 GPT-5 via ADuDir API，跟 backend/app_handler 同源）拿到 6 维
编导语义标签写回。

输出字段（每个 entry 新增）：
    semantic_tags       list[str]   3-5 个核心概念词
    imagery_type        str         concrete / abstract / action / data / emotional
    function            str         announce / explain / contrast / amplify / soothe / transition
    mood                {polarity: float -1..1, intensity: float 0..1}
    metaphor_targets    list[str]   适合表达的隐喻
    cliche_score        float       0=新颖 ~ 1=陈词滥调

幂等：已含 semantic_tags 的 entry 默认跳过；每 N 条增量写盘，Ctrl+C 安全。

Usage:
    # 默认从 admin 缓存读 key + base URL
    python backend/scripts/tag_lottie_library_with_llm.py

    # 调试小规模
    python backend/scripts/tag_lottie_library_with_llm.py --limit 20

    # 强制重新打标
    python backend/scripts/tag_lottie_library_with_llm.py --force

    # 自定义并发 / 批次大小
    python backend/scripts/tag_lottie_library_with_llm.py --concurrency 8 --save-every 100
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, cast

import requests

REPO = Path(__file__).resolve().parent.parent.parent
BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from scripts.credential_loader import (  # noqa: E402
    load_provider_keys,
    resolve_gemini_credential,
)

ANNOT = REPO / "resources" / "lottie" / "_annotations.json"
TS_META = REPO / "frontend" / "lib" / "lottie-preset-meta.ts"


# ─── Config loading ────────────────────────────────────────────────────

def load_llm_config(
    provider: str, cli_base: str | None, cli_key: str | None, model: str,
) -> tuple[str, str, str]:
    """Resolve base_url + api_key + model. CLI flags > env > authenticated bootstrap.

    Supports 'chatgpt' (ADuDir API) and 'gemini' (direct Google API).
    """
    if provider == "gemini":
        bootstrap_key, source = resolve_gemini_credential()
        key = cli_key or os.environ.get("GEMINI_API_KEY", "") or bootstrap_key
        default_base = (
            "https://relay.openaicut.com"
            if "relay" in source
            else "https://generativelanguage.googleapis.com"
        )
        base = cli_base or os.environ.get("GEMINI_BASE_URL", "") or default_base
        if not key:
            print(
                "ERROR: Gemini credential missing. Pass --api-key, set GEMINI_API_KEY, "
                "or provide ADUDIR_USER_ACCESS_TOKEN.",
                file=sys.stderr,
            )
            sys.exit(2)
        return base.rstrip("/"), key, model
    # chatgpt proxy default
    keys = load_provider_keys()
    base = (
        cli_base
        or os.environ.get("CHATGPT_PROXY_BASE_URL", "")
        or keys.get("chatgpt-proxy-base-url", "")
    )
    key = (
        cli_key
        or os.environ.get("CHATGPT_PROXY_API_KEY", "")
        or keys.get("chatgpt-proxy-api-key", "")
    )
    if not base or not key:
        print("ERROR: ChatGPT proxy base_url / api_key missing.", file=sys.stderr)
        sys.exit(2)
    return base.rstrip("/"), key, model


# Map preset → (title, category) from frontend/lib/lottie-preset-meta.ts
_PRESET_META_RE = re.compile(
    r"\{\s*preset:\s*'([^']+)'\s*,\s*category:\s*'([^']+)'\s*,\s*title:\s*'([^']+)'",
)


def load_preset_meta() -> dict[str, dict[str, str]]:
    """Return {preset → {title, category}}."""
    if not TS_META.exists():
        return {}
    src = TS_META.read_text()
    out: dict[str, dict[str, str]] = {}
    for m in _PRESET_META_RE.finditer(src):
        out[m.group(1)] = {"category": m.group(2), "title": m.group(3)}
    return out


# ─── Prompt + LLM call ─────────────────────────────────────────────────

_SYSTEM_PROMPT = """你是经验丰富的视频编导，正在给一个 Lottie 动画资源库打编导级语义标签。

每个动画的描述会给你以下信息：
- preset：snake_case 文件名（最重要的语义来源）
- title：中文标题（如有）
- category：分类（hero/icons/data/business 等）
- source：原始素材 slug
- layers_count：层数（越多越复杂）
- duration_s：时长
- has_text：是否含文字
- dominant_hue / saturation / color_bucket：色彩信息

你的任务是回答这个动画在视频里能"指代什么概念 + 适合什么叙事角色 + 情绪如何 + 适合表达哪些隐喻 + 老套程度"。

严格按 JSON 输出，无任何 markdown 或额外文字。"""

_USER_PROMPT_TPL = """{lottie_desc}

请输出 JSON：
{{
  "semantic_tags": [3-5 个核心概念词，英文小写 snake_case，例如 "growth", "money", "ai_robot"],
  "imagery_type": "concrete / abstract / action / data / emotional 选一个",
  "function": "announce / explain / contrast / amplify / soothe / transition 选一个",
  "mood": {{ "polarity": -1.0~1.0, "intensity": 0.0~1.0 }},
  "metaphor_targets": [2-4 个适合表达的隐喻，英文小写，例如 "growth", "wealth"],
  "cliche_score": 0.0~1.0
}}"""


def build_lottie_desc(preset: str, ann: dict[str, Any], preset_meta: dict[str, str] | None) -> str:
    parts: list[str] = [f"preset: {preset}"]
    if preset_meta:
        if preset_meta.get("title"):
            parts.append(f"title (zh): {preset_meta['title']}")
        if preset_meta.get("category"):
            parts.append(f"category: {preset_meta['category']}")
    if ann.get("source"):
        parts.append(f"source: {ann['source']}")
    parts.append(f"layers_count: {ann.get('layers_count', 0)}")
    parts.append(f"duration_s: {ann.get('duration_s', 0)}")
    parts.append(f"has_text: {bool(ann.get('has_text'))}")
    if ann.get("dominant_hue") is not None:
        parts.append(
            f"color: hue={ann.get('dominant_hue', 0):.0f}° "
            f"sat={ann.get('dominant_saturation', 0):.2f} "
            f"bucket={ann.get('color_bucket', '')}"
        )
    if ann.get("use_tags"):
        parts.append(f"use_tags: {', '.join(ann['use_tags'][:3])}")
    return "\n".join(parts)


_VALID_IMAGERY = {"concrete", "abstract", "action", "data", "emotional"}
_VALID_FUNCTION = {"announce", "explain", "contrast", "amplify", "soothe", "transition"}


def validate_response(parsed: Any) -> dict[str, Any] | None:
    """Validate + normalize an LLM JSON response. Returns cleaned dict or
    None if the response is unrecoverable."""
    if not isinstance(parsed, dict):
        return None
    d = cast("dict[str, Any]", parsed)
    tags = d.get("semantic_tags")
    if not isinstance(tags, list) or not tags:
        return None
    semantic_tags = [str(t).lower().strip() for t in cast("list[Any]", tags) if isinstance(t, str)][:6]
    if not semantic_tags:
        return None
    imagery = str(d.get("imagery_type", "abstract")).lower().strip()
    if imagery not in _VALID_IMAGERY:
        imagery = "abstract"
    function_ = str(d.get("function", "explain")).lower().strip()
    if function_ not in _VALID_FUNCTION:
        function_ = "explain"
    mood_raw = d.get("mood")
    polarity = 0.0
    intensity = 0.5
    if isinstance(mood_raw, dict):
        m = cast("dict[str, Any]", mood_raw)
        p = m.get("polarity")
        i = m.get("intensity")
        if isinstance(p, (int, float)):
            polarity = max(-1.0, min(1.0, float(p)))
        if isinstance(i, (int, float)):
            intensity = max(0.0, min(1.0, float(i)))
    metaphors_raw = d.get("metaphor_targets")
    metaphors: list[str] = []
    if isinstance(metaphors_raw, list):
        metaphors = [str(m).lower().strip() for m in cast("list[Any]", metaphors_raw) if isinstance(m, str)][:4]
    cliche = d.get("cliche_score", 0.5)
    cliche_score = 0.5
    if isinstance(cliche, (int, float)):
        cliche_score = max(0.0, min(1.0, float(cliche)))
    return {
        "semantic_tags": semantic_tags,
        "imagery_type": imagery,
        "function": function_,
        "mood": {"polarity": round(polarity, 2), "intensity": round(intensity, 2)},
        "metaphor_targets": metaphors,
        "cliche_score": round(cliche_score, 2),
    }


def _extract_json(content: str) -> dict[str, Any] | None:
    """Parse raw LLM text → dict. Handles ```json fences + leading text."""
    if not content:
        return None
    s = content.strip()
    if s.startswith("```"):
        s = re.sub(r"^```[a-z]*\n?", "", s)
        s = re.sub(r"\n?```$", "", s)
    # Some models prepend a friendly preamble; pull first {...} block
    m = re.search(r"\{[\s\S]*\}", s)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return None


def call_llm_chatgpt(
    base: str, api_key: str, model: str, lottie_desc: str,
    timeout: int = 60, retries: int = 2,
) -> dict[str, Any] | None:
    url = f"{base}/chat/completions"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    body: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": _USER_PROMPT_TPL.format(lottie_desc=lottie_desc)},
        ],
        "response_format": {"type": "json_object"},
        "max_completion_tokens": 400,
    }
    last_err: str = ""
    for attempt in range(retries + 1):
        try:
            r = requests.post(url, headers=headers, json=body, timeout=timeout)
            if r.status_code != 200:
                last_err = f"HTTP {r.status_code}: {r.text[:200]}"
                if r.status_code in (429, 502, 503, 504):
                    time.sleep(2 ** attempt)
                    continue
                return None
            data = r.json()
            content = (data.get("choices") or [{}])[0].get("message", {}).get("content", "")
            parsed = _extract_json(content)
            if parsed is None:
                last_err = f"unparseable: {content[:200]}"
                continue
            return validate_response(parsed)
        except (requests.RequestException, ValueError) as e:
            last_err = f"{type(e).__name__}: {e}"
            time.sleep(2 ** attempt)
    print(f"  FAIL after {retries+1} attempts: {last_err}", file=sys.stderr)
    return None


def call_llm_gemini(
    base: str, api_key: str, model: str, lottie_desc: str,
    timeout: int = 60, retries: int = 2,
) -> dict[str, Any] | None:
    """Gemini generateContent for direct Google or the authenticated relay."""
    url = f"{base}/v1beta/models/{model}:generateContent"
    # Google and the relay both accept x-goog-api-key. Keeping credentials out
    # of the query string prevents proxy/access logs from recording them.
    headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
    body: dict[str, Any] = {
        "contents": [
            {"role": "user", "parts": [{"text": _USER_PROMPT_TPL.format(lottie_desc=lottie_desc)}]},
        ],
        "systemInstruction": {"parts": [{"text": _SYSTEM_PROMPT}]},
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.4,
            # Gemini 2.5 uses some tokens for "thinking" before outputting;
            # set generous cap so the JSON isn't truncated mid-array.
            "maxOutputTokens": 1500,
            # Disable thinking mode to halve latency + cost (flash doesn't
            # need it for this kind of structured output).
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }
    last_err: str = ""
    for attempt in range(retries + 1):
        try:
            r = requests.post(url, headers=headers, json=body, timeout=timeout)
            if r.status_code != 200:
                last_err = f"HTTP {r.status_code}: {r.text[:200]}"
                if r.status_code in (429, 502, 503, 504):
                    time.sleep(2 ** attempt + 1)
                    continue
                return None
            data = r.json()
            candidates = data.get("candidates") or []
            if not candidates:
                last_err = f"no candidates: {str(data)[:200]}"
                continue
            content_parts = candidates[0].get("content", {}).get("parts") or []
            text = "".join(p.get("text", "") for p in content_parts if isinstance(p, dict))
            parsed = _extract_json(text)
            if parsed is None:
                last_err = f"unparseable: {text[:200]}"
                continue
            return validate_response(parsed)
        except (requests.RequestException, ValueError) as e:
            last_err = f"{type(e).__name__}: {e}"
            time.sleep(2 ** attempt + 1)
    print(f"  FAIL after {retries+1} attempts: {last_err}", file=sys.stderr)
    return None


def call_llm(
    provider: str, base: str, api_key: str, model: str, lottie_desc: str,
    timeout: int = 60, retries: int = 2,
) -> dict[str, Any] | None:
    if provider == "gemini":
        return call_llm_gemini(base, api_key, model, lottie_desc, timeout, retries)
    return call_llm_chatgpt(base, api_key, model, lottie_desc, timeout, retries)


# ─── Main loop ─────────────────────────────────────────────────────────


def main() -> int:
    ap = argparse.ArgumentParser(description="P0b — LLM tag the Lottie library")
    ap.add_argument("--provider", choices=("chatgpt", "gemini"), default="gemini",
                    help="LLM provider (default: gemini — chatgpt-proxy hits subscription cap fast)")
    ap.add_argument("--base-url", help="LLM proxy base URL (default: env/authenticated bootstrap)")
    ap.add_argument("--api-key", help="LLM API key (default: env/authenticated bootstrap)")
    ap.add_argument("--model", default="gemini-2.5-flash",
                    help="Model id (default: gemini-2.5-flash; alts: gemini-2.5-pro / gpt-5.6-terra)")
    ap.add_argument("--concurrency", type=int, default=4, help="Parallel workers")
    ap.add_argument("--save-every", type=int, default=50, help="Save back to disk every N successes")
    ap.add_argument("--limit", type=int, default=0, help="Stop after N entries (0=all). Useful for testing")
    ap.add_argument("--force", action="store_true", help="Re-tag even already-tagged entries")
    ap.add_argument("--timeout", type=int, default=60)
    args = ap.parse_args()

    base, key, model = load_llm_config(args.provider, args.base_url, args.api_key, args.model)
    print(f"using provider={args.provider}  model={model}  base={base[:50]}...")

    if not ANNOT.exists():
        print(f"ERROR: {ANNOT} not found", file=sys.stderr)
        return 1
    print(f"reading {ANNOT}")
    data: dict[str, Any] = json.loads(ANNOT.read_text())
    preset_meta = load_preset_meta()
    total = len(data)
    print(f"total entries: {total}; preset meta loaded: {len(preset_meta)}")

    # Build work list (skip already-tagged if not forced)
    todo: list[str] = []
    for preset, entry in data.items():
        if not isinstance(entry, dict):
            continue
        if not args.force and entry.get("semantic_tags"):
            continue
        todo.append(preset)
    if args.limit > 0:
        todo = todo[: args.limit]
    print(f"to tag: {len(todo)} entries  concurrency={args.concurrency}  save-every={args.save_every}")
    if not todo:
        print("nothing to do — all entries already tagged")
        return 0

    save_lock = threading.Lock()
    success = [0]
    failed = [0]
    last_save_at = [time.time()]

    def save_progress() -> None:
        with save_lock:
            print(f"  saving... ({success[0]} ok / {failed[0]} fail / {len(todo)} total)")
            ANNOT.write_text(json.dumps(data, ensure_ascii=False))
            last_save_at[0] = time.time()

    def worker(preset: str) -> tuple[str, bool]:
        entry = data.get(preset)
        if not isinstance(entry, dict):
            return preset, False
        desc = build_lottie_desc(preset, entry, preset_meta.get(preset))
        result = call_llm(args.provider, base, key, model, desc, timeout=args.timeout)
        if result is None:
            return preset, False
        # Merge into entry under save_lock to avoid clobbering parallel writes
        with save_lock:
            entry.update(result)
        return preset, True

    t_start = time.time()
    try:
        with ThreadPoolExecutor(max_workers=args.concurrency) as ex:
            futures = {ex.submit(worker, p): p for p in todo}
            done = 0
            for f in as_completed(futures):
                done += 1
                preset, ok = f.result()
                if ok:
                    success[0] += 1
                else:
                    failed[0] += 1
                if done % args.save_every == 0:
                    save_progress()
                if done % 20 == 0:
                    elapsed = time.time() - t_start
                    rate = done / max(1, elapsed)
                    eta = (len(todo) - done) / max(1e-6, rate)
                    print(
                        f"  [{done}/{len(todo)}] ok={success[0]} fail={failed[0]} "
                        f"rate={rate:.1f}/s eta={eta:.0f}s"
                    )
    except KeyboardInterrupt:
        print("\n^C — saving partial progress…")
        save_progress()
        return 130

    save_progress()
    elapsed = time.time() - t_start
    print(f"\ndone in {elapsed:.0f}s.  ok={success[0]}  fail={failed[0]}  rate={len(todo)/max(1,elapsed):.1f}/s")
    return 0 if failed[0] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
