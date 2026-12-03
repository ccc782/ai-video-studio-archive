"""从 Freesound 抓 CC0 音效 + BGM,生成 curated 种子清单(一次性,带 token)。

为什么这样做(对标其它开源剪辑软件的音源做法):
  • Kdenlive/Shotcut 自身不内置音乐,靠用户导入;CapCut 等内置库走自家 CDN。
  • 开源可复制的合法海量免费源:Freesound(CC0/CC-BY,API)、OpenGameArt(CC0,直链)、
    Jamendo(CC,API,需 client_id)、Sonniss GDC 包(商用免费,巨型直链,需手动)。
  • Pixabay 音频虽好但**无 API**(只图片/视频),只能爬,放弃。
  • 本脚本选 Freesound:我们已配 token + 它的 ``preview-hq-mp3`` 是公开 CDN、
    **免 token 可下**,所以把 curated 清单烤进种子后,app 运行时免 token 从 CDN 懒下载
    (与现有 OpenGameArt 种子同模型)。严格只取 **CC0**(公共领域、免署名、商用安全)。

产物(覆盖写):
  • services/sfx_library_service/curated_catalog.json  —— SFX(9 分类)
  • services/bgm_library_service/freesound_bgm_seeds.json —— BGM(按情绪)

跑法:
  cd backend && .venv/bin/python -m scripts.fetch_freesound_seeds
  token 来源:env FREESOUND_TOKEN；受控维护环境也可经 ADMIN_SERVICE_TOKEN
  从后台内存加载。用户 JWT 接口不会下发该离线抓取凭据。
"""

from __future__ import annotations

from typing import cast

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from scripts.credential_loader import resolve_provider_key

FREESOUND_BASE = "https://freesound.org/apiv2"
CC0_FILTER = 'license:"Creative Commons 0"'

# SFX:category(CATEGORY_VOCAB)→ 查询词组 + 默认 tags(中英)。
SFX_QUERIES: dict[str, list[tuple[str, list[str]]]] = {
    "impact": [("impact hit", ["impact", "撞击"]), ("boom bass drop", ["boom", "重低音"]), ("punch thud", ["punch", "击打"])],
    "whoosh": [("whoosh", ["whoosh", "嗖"]), ("swoosh swish", ["swoosh", "挥动"])],
    "ui": [("ui click button", ["click", "点击"]), ("pop tap", ["pop", "气泡"]), ("notification ding", ["notification", "提示"])],
    "foley": [("footsteps", ["footsteps", "脚步"]), ("door open close", ["door", "门"]),
              ("paper page turn", ["paper", "翻页"]), ("keyboard typing", ["keyboard", "键盘"]), ("water drop", ["water", "水滴"])],
    "ambient_short": [("rain ambience", ["rain", "雨"]), ("wind ambience", ["wind", "风"]),
                      ("forest birds", ["forest", "森林"]), ("city street ambience", ["city", "街道"])],
    "vocal": [("applause clapping", ["applause", "掌声"]), ("crowd cheer", ["cheer", "欢呼"])],
    "tech": [("glitch digital", ["glitch", "故障"]), ("beep interface", ["beep", "蜂鸣"]), ("robot sci-fi", ["robot", "科技"])],
    "magic": [("magic sparkle", ["magic", "魔法"]), ("chime shimmer", ["chime", "叮咚"]), ("twinkle bell", ["twinkle", "闪烁"])],
    "transition": [("transition sweep", ["transition", "转场"]), ("riser rise", ["riser", "上升"]), ("swoosh transition", ["swoosh", "过场"])],
}

# BGM:mood → 查询词。Freesound 的 music loop 适合短视频垫底。
BGM_QUERIES: list[tuple[str, str, list[str]]] = [
    ("calm", "calm ambient music loop", ["calm", "ambient"]),
    ("uplifting", "uplifting upbeat music loop", ["uplifting", "upbeat"]),
    ("cinematic", "cinematic emotional music", ["cinematic", "emotional"]),
    ("lofi", "lofi chill beat loop", ["lofi", "chill"]),
    ("suspense", "suspense tension music", ["suspense", "tension"]),
    ("happy", "happy cheerful music loop", ["happy", "cheerful"]),
    ("corporate", "corporate inspiring background music", ["corporate", "inspiring"]),
    ("sad", "sad melancholic piano music", ["sad", "piano"]),
]

PER_QUERY = 6          # 每个查询取前 N(按下载量排序,质量优先)
SFX_MAX_DUR = 18.0     # SFX 时长上限(秒)
SFX_MIN_DUR = 0.2
BGM_MIN_DUR = 20.0     # BGM 至少 20s 才算可垫底


def _token() -> str:
    return (
        resolve_provider_key("freesound-client-secret", "FREESOUND_TOKEN")
        or resolve_provider_key("freesound", "FREESOUND_TOKEN")
    )


def _get(path: str, params: dict[str, Any], token: str) -> dict[str, Any]:
    params = {**params, "token": token}
    url = f"{FREESOUND_BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "ADuDir-seed/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:  # noqa: S310
        return json.loads(resp.read().decode("utf-8"))


def _search(query: str, token: str, *, min_dur: float, max_dur: float | None, n: int) -> list[dict[str, Any]]:
    flt = f'{CC0_FILTER} duration:[{min_dur} TO {max_dur if max_dur else "*"}]'
    try:
        data = _get("/search/text/", {
            "query": query, "filter": flt, "sort": "downloads_desc",
            "fields": "id,name,duration,previews,tags,license", "page_size": n,
        }, token)
    except Exception as exc:  # noqa: BLE001
        print(f"  ! 查询失败 {query!r}: {exc}", file=sys.stderr)
        return []
    return list(data.get("results") or [])


def _entry_from_hit(hit: dict[str, Any]) -> dict[str, Any] | None:
    previews = cast("dict[str, Any]", hit.get("previews") or {})
    prev = previews.get("preview-hq-mp3")
    if not prev or not isinstance(prev, str):
        return None
    raw_tags = cast("list[Any]", hit.get("tags") or [])
    tags: list[str] = [str(t) for t in raw_tags][:8]
    return {
        "fs_id": hit["id"],
        "title": str(hit.get("name") or "").rsplit(".", 1)[0][:80] or f"sound-{hit['id']}",
        "duration_sec": round(float(hit.get("duration") or 0.0), 2),
        "remote_url": prev,
        "fs_tags": tags,
    }


def fetch_sfx(token: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    seen: set[int] = set()
    for category, queries in SFX_QUERIES.items():
        for query, default_tags in queries:
            for hit in _search(query, token, min_dur=SFX_MIN_DUR, max_dur=SFX_MAX_DUR, n=PER_QUERY):
                e = _entry_from_hit(hit)
                if not e or e["fs_id"] in seen:
                    continue
                seen.add(e["fs_id"])
                tags = list(dict.fromkeys(default_tags + e["fs_tags"]))[:10]
                out.append({
                    "id": f"fs-{e['fs_id']}",
                    "title": e["title"],
                    "category": category,
                    "tags": tags,
                    "duration_sec": e["duration_sec"],
                    "license": "CC0",
                    "note": f"Freesound CC0 · {category}",
                    "remote_url": e["remote_url"],
                })
            time.sleep(0.3)  # 轻节流
    return out


def fetch_bgm(token: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    seen: set[int] = set()
    for mood, query, mood_tags in BGM_QUERIES:
        for hit in _search(query, token, min_dur=BGM_MIN_DUR, max_dur=None, n=PER_QUERY):
            e = _entry_from_hit(hit)
            if not e or e["fs_id"] in seen:
                continue
            seen.add(e["fs_id"])
            out.append({
                "id": f"fsbgm-{e['fs_id']}",
                "title": e["title"],
                "mood_tags": list(dict.fromkeys([mood, *mood_tags])),
                "style": mood,
                "bpm": None,
                "duration_sec": e["duration_sec"],
                "license": "CC0",
                "note": f"Freesound CC0 · {mood}",
                "remote_url": e["remote_url"],
            })
        time.sleep(0.3)
    return out


def main() -> int:
    token = _token()
    if not token:
        print(
            "❌ 没有 Freesound token（设 FREESOUND_TOKEN；受控维护可提供 "
            "ADMIN_SERVICE_TOKEN）",
            file=sys.stderr,
        )
        return 1
    root = Path(__file__).resolve().parents[1]

    print("==> 抓 SFX(9 分类 CC0)…")
    sfx = fetch_sfx(token)
    sfx_path = root / "services/sfx_library_service/curated_catalog.json"
    existing_ver = 0
    if sfx_path.exists():
        with contextlib_suppress():
            existing_ver = int(json.loads(sfx_path.read_text()).get("version") or 0)
    sfx_doc = {
        "version": existing_ver + 1,
        "generated_at": "(stamp on commit)",
        "_source_notes": "Freesound CC0 preview-hq-mp3(公开 CDN 免 token 可下);见 scripts/fetch_freesound_seeds.py",
        "entries": sfx,
    }
    sfx_path.write_text(json.dumps(sfx_doc, ensure_ascii=False, indent=2))
    print(f"   ✓ SFX {len(sfx)} 条 → {sfx_path.name}(version {sfx_doc['version']})")

    print("==> 抓 BGM(8 情绪 CC0)…")
    bgm = fetch_bgm(token)
    bgm_path = root / "services/bgm_library_service/freesound_bgm_seeds.json"
    bgm_path.write_text(json.dumps({
        "_source_notes": "Freesound CC0 music loops;app 免 token 从 CDN 懒下载",
        "entries": bgm,
    }, ensure_ascii=False, indent=2))
    print(f"   ✓ BGM {len(bgm)} 条 → {bgm_path.name}")
    return 0


import contextlib


def contextlib_suppress():  # noqa: ANN201
    return contextlib.suppress(Exception)


if __name__ == "__main__":
    sys.exit(main())
