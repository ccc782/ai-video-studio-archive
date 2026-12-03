"""V4 翻拍 PoC — Stage A 故事理解 + Stage B 叙事级分镜规划。

不动生产代码，独立验证 V4 思路是否成立。两次 Gemini 2.5 Pro 调用：
  1. Stage A：整段视频 → StoryUnderstanding JSON
     (logline / protagonists / supporting_cast / recurring_scenes /
      oneshot_scenes / narrative_beats / inferred_script_md)
  2. Stage B：StoryUnderstanding + 整段视频 → ShotPlan JSON
     (按叙事节拍而非物理 cut 切分镜，每镜直接产出可喂 Seedance 的 prompt)

跑法:
  GEMINI_API_KEY=sk-... uv run python -m scripts.v4_replication_poc \\
      --video /path/to/ref.mp4 \\
      --out /tmp/v4_poc_out

不需要登录后端，不动 popcut state，纯本地 IO。

验收指标参考 docs/V4_REPLICATION_REDESIGN.md § 4：
  • 主角识别准确（人工核对） ≥ 90%
  • 场景一致性识别（recurring 标对的） ≥ 80%
  • 角色去重 ≥ 90%
  • 单镜 prompt 字符数中位数 ≥ 200
  • 端到端耗时 ≤ 90s
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from google import genai
from google.genai import types


# ── Stage A：故事理解 ────────────────────────────────────────────────

_STAGE_A_PROMPT = """你是 AIGC 视频翻拍方案的故事理解专家。我会给你一段
完整的参考视频(短剧片段)。请通读整段后**整体提炼**，不要逐帧描述。
输出严格 JSON，不要 markdown 围栏，不要解释。

字段定义：

logline: 1 句话故事核心，包含主角身份 + 核心冲突。
  例: "落魄少爷被未婚妻退婚，被迫领悟人间冷暖"

genre: 风格类型，2-6 字。例: "古装权谋" / "都市悬疑" / "校园甜宠"

tone: 整片基调，1 句话，情绪 + 视觉两个维度。
  例: "压抑克制，低饱和，大量近景与剪影"

pacing: 必须三选一：fast / medium / slow。

visual_style: 镜头美学 1 句话。
  例: "手持镜头，大量过肩，低光暖调，浅景深"

protagonists: 主角数组（**最多 3 人**），按戏分排序。
  每项 { id, name, role, screen_time_pct, visual_anchor_ts,
         appearances, arc, prompt_seed }
  • id: 短小英文 ID 如 "p1" / "p2"，跨阶段引用
  • name: 中文简称（"少爷" / "未婚妻"），不要用视觉描述
  • role: "男主" / "女主" / "反派" 等
  • screen_time_pct: 戏分占比 0-100 整数
  • visual_anchor_ts: 该角色最清晰的露脸/可识别瞬间时间戳（秒，小数）
  • appearances: [[start_sec, end_sec], ...] 全片出现区间
  • arc: 1 句话角色弧线
  • prompt_seed: 30-80 字的"视觉描述提示词种子"——给后续生图 prompt 起跑

supporting_cast: 配角数组（**主角之外**的所有有戏份的人物），同 schema。
  路人 / 群演不放这里，只放有明确身份的配角。

recurring_scenes: **出现 2 次以上**的关键场景，需要保持视觉一致性。
  每项 { id, name, appearances, visual_anchor_ts, prompt_seed,
         lock_consistency: true }
  • lock_consistency 恒为 true（这是 recurring 场景的语义）

oneshot_scenes: **仅出现 1 次** 的过场场景。
  同 schema，lock_consistency 恒为 false。

key_props: 反复出现且与剧情相关的关键道具。同 protagonists schema 的
  简化版 { id, name, appearances, visual_anchor_ts, prompt_seed }。
  一闪而过的背景物件不放这里。

narrative_beats: 叙事节拍（不是分镜！）。把整片按戏剧结构切 3-7 段。
  每项 { beat_idx, time_range, intent, tension, dialogue_summary }
  • intent: 这段戏要传达的意图，1 句话
  • tension: 情绪强度 1-5
  • dialogue_summary: 这段戏的对白核心，1-2 句

inferred_script_md: 从画面 + 台词推断的完整剧本.md 字符串。
  按 "# 第一场 [场景名]\\n[动作描述]\\n[角色 A]: 台词\\n..." 的格式。
  这是后续 ShotPlan 拆分镜的剧本来源。**500-2000 字之间**。

**重要原则**：
  • 所有判断基于实际看到的画面 + 听到的对白
  • 不确定的字段宁可填空字符串 "" / 空数组 []，不要瞎编
  • protagonists.id / scene.id 跨阶段引用，必须唯一稳定
  • 同一人物在不同时段出现 = 同一 id，不要因为造型变化建多条
"""


_STAGE_A_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "logline":       {"type": "string"},
        "genre":         {"type": "string"},
        "tone":          {"type": "string"},
        "pacing":        {"type": "string"},
        "visual_style":  {"type": "string"},
        "protagonists": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "role":             {"type": "string"},
                    "screen_time_pct":  {"type": "integer"},
                    "visual_anchor_ts": {"type": "number"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "arc":         {"type": "string"},
                    "prompt_seed": {"type": "string"},
                },
                "required": ["id", "name", "role", "screen_time_pct", "appearances", "prompt_seed"],
            },
        },
        "supporting_cast": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "role":             {"type": "string"},
                    "screen_time_pct":  {"type": "integer"},
                    "visual_anchor_ts": {"type": "number"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "arc":         {"type": "string"},
                    "prompt_seed": {"type": "string"},
                },
                "required": ["id", "name", "appearances", "prompt_seed"],
            },
        },
        "recurring_scenes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":                 {"type": "string"},
                    "name":               {"type": "string"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "visual_anchor_ts":   {"type": "number"},
                    "prompt_seed":        {"type": "string"},
                    "lock_consistency":   {"type": "boolean"},
                },
                "required": ["id", "name", "appearances", "prompt_seed", "lock_consistency"],
            },
        },
        "oneshot_scenes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":                 {"type": "string"},
                    "name":               {"type": "string"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "visual_anchor_ts":   {"type": "number"},
                    "prompt_seed":        {"type": "string"},
                    "lock_consistency":   {"type": "boolean"},
                },
                "required": ["id", "name", "appearances", "prompt_seed", "lock_consistency"],
            },
        },
        "key_props": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "visual_anchor_ts": {"type": "number"},
                    "prompt_seed":      {"type": "string"},
                },
                "required": ["id", "name", "appearances", "prompt_seed"],
            },
        },
        "narrative_beats": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "beat_idx":          {"type": "integer"},
                    "time_range":        {"type": "array", "items": {"type": "number"}},
                    "intent":            {"type": "string"},
                    "tension":           {"type": "integer"},
                    "dialogue_summary":  {"type": "string"},
                },
                "required": ["beat_idx", "time_range", "intent", "tension"],
            },
        },
        "inferred_script_md": {"type": "string"},
    },
    "required": [
        "logline", "genre", "tone", "pacing", "visual_style",
        "protagonists", "supporting_cast",
        "recurring_scenes", "oneshot_scenes",
        "key_props", "narrative_beats", "inferred_script_md",
    ],
}


# ── Stage B：叙事级分镜规划 ───────────────────────────────────────────

_STAGE_B_PROMPT = """你是 AIGC 视频翻拍的分镜规划专家。

我已经做完了 Stage A 整体故事理解(我会把 StoryUnderstanding JSON 给你
作为参考)。现在请你结合 StoryUnderstanding + 完整参考视频，**按叙事
节拍**重新规划分镜——不要按物理 cut 数。每个 shot 是一个独立的可拍摄
单元，对应剧本里的一个具体动作 / 对白瞬间。

输出严格 JSON，不要 markdown 围栏。

字段：

shots: 分镜数组。
  每项 { shot_idx, time_range, beat_idx,
         character_ids, scene_id, prop_ids,
         shot_type, camera_movement, lighting,
         action, emotion, dialogue,
         prompt }

  • shot_idx: 从 1 起算
  • time_range: [start_sec, end_sec]，对应原视频中可切片的时段
  • beat_idx: 这镜属于 StoryUnderstanding.narrative_beats 哪一节拍
  • character_ids: 出现在这镜的人物 ID 数组，引用 Stage A 的 id 字段
    (空数组表示空镜 / 纯环境镜头)
  • scene_id: 这镜的场景 ID，引用 Stage A 的 recurring_scenes/oneshot_scenes
  • prop_ids: 出现的关键道具 ID 数组
  • shot_type: 景别，从 ["ECU","CU","MCU","MS","MLS","LS","ELS"] 中选
  • camera_movement: 运镜，从 ["fixed","pan","tilt","dolly_in","dolly_out",
    "tracking","handheld","crane","zoom_in","zoom_out","arc"] 中选
  • lighting: 1 句话光线描述
  • action: 1 句话主体动作，例 "缓缓抬头，目光从窗外移回桌上"
  • emotion: 1 句话主体情绪，例 "克制的怒意"
  • dialogue: 这镜的对白文本(逐字保留)，无对白填 ""
  • prompt: **300-600 字**的完整生图 / 视频生成 prompt。结构：
      [全局风格]：引用 StoryUnderstanding.tone + visual_style
      [场景]：引用 scene_id 的 prompt_seed
      [人物]：引用 character_ids 的 name + prompt_seed
      [动作 + 情绪]
      [镜头语言]：shot_type + camera_movement + lighting
      [关键道具]：如有
    必须直接可喂 Seedance 2.0 / 即梦 / Kling，不需要任何后处理。

**重要原则**：
  • 分镜数应该匹配剧情节拍数，通常 = beats × 2-4 倍。一段 60s 视频
    合理分镜数约 8-20 个。不要切过细(每秒一镜)也不要过粗(整段一镜)。
  • character_ids 必须用 Stage A 给的 id，不能新建。
    场景同理 — 如果 Stage A 没列就别引用。
  • prompt 必须包含**完整可用信息**，不依赖任何外部上下文。Seedance
    工程师拿到这一段 prompt 就能复刻这一镜。
  • time_range 之间允许有 gap(剧情不需要的过渡可以不拆)，但相邻
    shot 不能时间重叠。
"""


_STAGE_B_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "shots": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "shot_idx":         {"type": "integer"},
                    "time_range":       {"type": "array", "items": {"type": "number"}},
                    "beat_idx":         {"type": "integer"},
                    "character_ids":    {"type": "array", "items": {"type": "string"}},
                    "scene_id":         {"type": "string"},
                    "prop_ids":         {"type": "array", "items": {"type": "string"}},
                    "shot_type":        {"type": "string"},
                    "camera_movement":  {"type": "string"},
                    "lighting":         {"type": "string"},
                    "action":           {"type": "string"},
                    "emotion":          {"type": "string"},
                    "dialogue":         {"type": "string"},
                    "prompt":           {"type": "string"},
                },
                "required": [
                    "shot_idx", "time_range", "beat_idx",
                    "character_ids", "scene_id",
                    "shot_type", "camera_movement",
                    "action", "prompt",
                ],
            },
        },
    },
    "required": ["shots"],
}


# ── 主逻辑 ────────────────────────────────────────────────────────────


@dataclass
class StageResult:
    label: str
    elapsed_ms: int
    json_path: Path
    text_chars: int


def _call_gemini(
    client: genai.Client,
    *,
    model: str,
    system_prompt: str,
    schema: dict[str, Any],
    user_parts: list[Any],
    label: str,
) -> tuple[str, int]:
    config = types.GenerateContentConfig(
        system_instruction=system_prompt,
        response_mime_type="application/json",
        response_schema=schema,
    )
    start = time.perf_counter()
    resp: Any = client.models.generate_content(
        model=model,
        contents=user_parts,
        config=config,
    )
    elapsed_ms = int((time.perf_counter() - start) * 1000)
    reply = str(resp.text or "")
    print(f"[{label}] elapsed={elapsed_ms}ms reply_chars={len(reply)}")
    return reply, elapsed_ms


_INLINE_MAX_BYTES = 18 * 1024 * 1024
_UPLOAD_POLL_TIMEOUT = 180.0
_UPLOAD_POLL_INTERVAL = 2.0


def _upload_video_for_gemini(client: genai.Client, video_path: Path) -> Any:
    """Upload via File API for > 18MB videos, then poll until ACTIVE.

    Returns a file resource that can be passed directly to
    ``client.models.generate_content`` as a part. Mirrors the production
    pattern in ``services/script_reverse_service``."""
    print(f"[upload] starting File API upload for {video_path.name}")
    start = time.perf_counter()
    uploaded: Any = client.files.upload(
        file=str(video_path),
        config=types.UploadFileConfig(display_name=video_path.name),
    )
    print(f"[upload] uploaded in {time.perf_counter() - start:.1f}s, polling for ACTIVE...")

    name = str(uploaded.name)
    deadline = time.monotonic() + _UPLOAD_POLL_TIMEOUT
    while True:
        refreshed: Any = client.files.get(name=name)
        state = str(getattr(refreshed.state, "name", refreshed.state)).upper()
        if state == "ACTIVE":
            print(f"[upload] ACTIVE in {time.perf_counter() - start:.1f}s total")
            return refreshed
        if state == "FAILED":
            raise RuntimeError("Gemini File API processing FAILED — check video codec")
        if time.monotonic() > deadline:
            raise RuntimeError(f"Gemini File API processing timed out after {_UPLOAD_POLL_TIMEOUT}s")
        time.sleep(_UPLOAD_POLL_INTERVAL)


def run_poc(*, video_path: Path, out_dir: Path, model: str) -> None:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        sys.exit("ERROR: set GEMINI_API_KEY env var")
    if not video_path.is_file():
        sys.exit(f"ERROR: video not found: {video_path}")
    size_bytes = video_path.stat().st_size
    size_mb = size_bytes / 1024 / 1024

    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"[PoC] video={video_path.name} size={size_mb:.1f}MB model={model}")
    print(f"[PoC] out_dir={out_dir}")

    client = genai.Client(api_key=api_key)
    if size_bytes <= _INLINE_MAX_BYTES:
        print(f"[PoC] using inline blob path ({size_mb:.1f}MB ≤ 18MB)")
        video_part: Any = types.Part.from_bytes(
            data=video_path.read_bytes(), mime_type="video/mp4",
        )
    else:
        print(f"[PoC] using File API path ({size_mb:.1f}MB > 18MB)")
        video_part = _upload_video_for_gemini(client, video_path)

    # ── Stage A ──────────────────────────────────────────────────────
    print("\n=== Stage A：故事理解 ===")
    stage_a_text, stage_a_ms = _call_gemini(
        client,
        model=model,
        system_prompt=_STAGE_A_PROMPT,
        schema=_STAGE_A_SCHEMA,
        user_parts=["请通读以下参考视频并按 JSON schema 输出故事理解。", video_part],
        label="Stage A",
    )
    try:
        stage_a_json = json.loads(stage_a_text)
    except json.JSONDecodeError as exc:
        (out_dir / "stage_a_raw.txt").write_text(stage_a_text)
        sys.exit(f"Stage A JSON 解析失败 ({exc})，原始输出已写到 stage_a_raw.txt")

    stage_a_path = out_dir / "stage_a_story.json"
    stage_a_path.write_text(json.dumps(stage_a_json, ensure_ascii=False, indent=2))
    print(f"[PoC] Stage A 已落到 {stage_a_path}")

    # 摘要
    print("\n--- Stage A 摘要 ---")
    print(f"  logline:        {stage_a_json.get('logline', '')[:80]}")
    print(f"  genre:          {stage_a_json.get('genre', '')}")
    print(f"  pacing:         {stage_a_json.get('pacing', '')}")
    print(f"  protagonists:   {len(stage_a_json.get('protagonists', []))} 个")
    for p in stage_a_json.get('protagonists', [])[:5]:
        print(f"    - {p.get('id')} {p.get('name')} ({p.get('role')}, "
              f"screen_time={p.get('screen_time_pct')}%)")
    print(f"  supporting:     {len(stage_a_json.get('supporting_cast', []))} 个")
    print(f"  recurring_scn:  {len(stage_a_json.get('recurring_scenes', []))} 个")
    for s in stage_a_json.get('recurring_scenes', [])[:5]:
        print(f"    - {s.get('id')} {s.get('name')} "
              f"(出现 {len(s.get('appearances', []))} 次)")
    print(f"  oneshot_scn:    {len(stage_a_json.get('oneshot_scenes', []))} 个")
    print(f"  key_props:      {len(stage_a_json.get('key_props', []))} 个")
    print(f"  beats:          {len(stage_a_json.get('narrative_beats', []))} 节拍")
    script_len = len(stage_a_json.get('inferred_script_md', ''))
    print(f"  inferred_script_md: {script_len} 字")

    # ── Stage B ──────────────────────────────────────────────────────
    print("\n=== Stage B：叙事级分镜规划 ===")
    stage_b_text, stage_b_ms = _call_gemini(
        client,
        model=model,
        system_prompt=_STAGE_B_PROMPT,
        schema=_STAGE_B_SCHEMA,
        user_parts=[
            "以下是 Stage A 故事理解 JSON：",
            json.dumps(stage_a_json, ensure_ascii=False),
            "请基于上面这个理解 + 下面这段参考视频，输出分镜规划 JSON。",
            video_part,
        ],
        label="Stage B",
    )
    try:
        stage_b_json = json.loads(stage_b_text)
    except json.JSONDecodeError as exc:
        (out_dir / "stage_b_raw.txt").write_text(stage_b_text)
        sys.exit(f"Stage B JSON 解析失败 ({exc})，原始输出已写到 stage_b_raw.txt")

    stage_b_path = out_dir / "stage_b_shots.json"
    stage_b_path.write_text(json.dumps(stage_b_json, ensure_ascii=False, indent=2))
    print(f"[PoC] Stage B 已落到 {stage_b_path}")

    shots = stage_b_json.get("shots", [])
    print("\n--- Stage B 摘要 ---")
    print(f"  分镜数:        {len(shots)}")
    if shots:
        prompts = [len(s.get('prompt', '')) for s in shots]
        prompts_sorted = sorted(prompts)
        median_prompt = prompts_sorted[len(prompts_sorted) // 2]
        print(f"  prompt 字数:   min={min(prompts)} median={median_prompt} max={max(prompts)}")
        # 角色覆盖
        used_char_ids = {cid for s in shots for cid in s.get('character_ids', [])}
        stage_a_char_ids = {p.get('id') for p in stage_a_json.get('protagonists', [])} | \
                           {p.get('id') for p in stage_a_json.get('supporting_cast', [])}
        unmatched = used_char_ids - stage_a_char_ids
        if unmatched:
            print(f"  ⚠ 引用了 Stage A 未定义的角色 ID: {unmatched}")
        else:
            print(f"  ✓ 所有 character_ids 都在 Stage A 范围内")
        # 场景覆盖
        used_scene_ids = {s.get('scene_id') for s in shots if s.get('scene_id')}
        stage_a_scene_ids = {s.get('id') for s in stage_a_json.get('recurring_scenes', [])} | \
                            {s.get('id') for s in stage_a_json.get('oneshot_scenes', [])}
        unmatched_scn = used_scene_ids - stage_a_scene_ids
        if unmatched_scn:
            print(f"  ⚠ 引用了 Stage A 未定义的场景 ID: {unmatched_scn}")
        else:
            print(f"  ✓ 所有 scene_id 都在 Stage A 范围内")

    # ── 最终总结 ──────────────────────────────────────────────────────
    total_ms = stage_a_ms + stage_b_ms
    print("\n=== 总结 ===")
    print(f"  Stage A:     {stage_a_ms}ms")
    print(f"  Stage B:     {stage_b_ms}ms")
    print(f"  端到端总耗时: {total_ms}ms ({total_ms / 1000:.1f}s)")
    print(f"  目标:        ≤ 90000ms (docs/V4_REPLICATION_REDESIGN.md § 4)")
    print(f"  {'✓ 达标' if total_ms <= 90000 else '⚠ 超过目标'}")

    print(f"\n人工核对：")
    print(f"  1. 打开 {stage_a_path}，对比视频，看主角识别 / 场景一致性 / 角色去重")
    print(f"  2. 打开 {stage_b_path}，看每个 shot.prompt 是否信息密度足够、是否可直接喂 Seedance")
    print(f"  3. 验收指标参考 docs/V4_REPLICATION_REDESIGN.md § 4 的 6 项")


def main() -> None:
    ap = argparse.ArgumentParser(description="V4 翻拍 PoC")
    ap.add_argument("--video", required=True, type=Path, help="参考视频 mp4 路径，≤ 18MB")
    ap.add_argument("--out", required=True, type=Path, help="输出目录")
    ap.add_argument("--model", default="gemini-2.5-pro", help="Gemini 模型 ID")
    args = ap.parse_args()
    run_poc(video_path=args.video, out_dir=args.out, model=args.model)


if __name__ == "__main__":
    main()
