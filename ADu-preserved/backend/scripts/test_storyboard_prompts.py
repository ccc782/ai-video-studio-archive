"""离线打样脚本 — 同一 ShotCard 用 3 种 prompt 风格喂 gpt-image-2,生成对比图。

设计意图:
  短剧助手要做"先 image-2 出故事板 → 再 seedance 2.0 出视频"的两段式生成。
  image-2 prompt 风格直接决定故事板质量,需要先离线对比挑出最稳的一种,再
  集成到 popcut handler 的 video_gen 链路里。

3 种 prompt 风格 (基于业界常见模式 + 已知 image-2 行为特征):

  A) cinematic — 纯影视语言描述,无标签,完整句子。模拟摄影师拍摄说明,
     强调景别/光线/镜头/情绪。适合复杂叙事场景。

  B) screenplay — 剧本格式 "SCENE / SHOT / EXT or INT / TIME OF DAY",
     模仿 Hollywood storyboard 标注。结构强,人物动作清晰。

  C) tag — 类 SD/Midjourney 关键词流,逗号分隔。每个 tag 是独立视觉元素。
     适合风格化 / 海报感场景。

跑法:
    cd backend
    export CHATGPT_PROXY_BASE_URL=https://codex.adudir.com/api/v1
    export CHATGPT_PROXY_API_KEY=...          # 找 michael 拿
    uv run python scripts/test_storyboard_prompts.py

输出到 backend/outputs/storyboard_test/<style>_<shot_id>.png 各 3 张。
人工对比挑最稳的风格,然后用 STRATEGY_<X> 标记 winner,接入 popcut handler。
"""
from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from pathlib import Path


# ── 测试用 ShotCard fixture (代表短剧助手典型分镜) ──────────────────────

@dataclass
class TestShot:
    """精简版 ShotCard — 只保留 image prompt 用得到的字段。"""
    id: str
    description: str          # 画面描述 (镜头主要内容)
    shot_type: str            # wide / medium / close / extreme_close 等
    camera_movement: str      # static / pan / dolly / handheld
    lighting: str             # 光线说明
    location: str             # 场景
    time_of_day: str          # day / night / dusk / dawn
    characters: str           # 人物 (谁,几人,关系)
    mood: str                 # 情绪基调
    visual_style: str         # 整片美学 (锁风格用)


SAMPLE_SHOTS: list[TestShot] = [
    TestShot(
        id="shot_corn_farewell",
        description="一个十几岁少年站在玉米地里,回头望向远处的父亲,眼里含着泪。背景是清晨薄雾的山脉",
        shot_type="medium_wide",
        camera_movement="slow dolly back",
        lighting="清晨柔和侧光,薄雾散射",
        location="山区玉米地小径",
        time_of_day="dawn",
        characters="少年(主角,初中生年纪,蓝色书包),远处父亲背影",
        mood="不舍 / 离别 / 充满希望",
        visual_style="2010 年代纪实电影感,胶片质感,冷色调暖光对比,自然光",
    ),
    TestShot(
        id="shot_room_confront",
        description="两个人在昏暗的房间里对峙,女主面无表情地看着男主,男主握紧拳头。中景过肩",
        shot_type="medium_close",
        camera_movement="handheld 微抖",
        lighting="单一窗户进光,大量阴影",
        location="老旧公寓客厅",
        time_of_day="dusk",
        characters="女主(30岁,职业装),男主(35岁,衬衣袖卷起)",
        mood="压抑 / 紧张 / 一触即发",
        visual_style="韩剧悬疑片质感,低饱和,绿青色调,大景深",
    ),
]


# ── 3 种 prompt 风格 ─────────────────────────────────────────────────

def prompt_style_A_cinematic(shot: TestShot) -> str:
    """A) 纯影视描述 — 完整句子,无 tag,模拟摄影师 brief。"""
    return (
        f"A {shot.shot_type.replace('_', ' ')} cinematic shot from a short drama. "
        f"Location: {shot.location}. Time of day: {shot.time_of_day}. "
        f"Subjects: {shot.characters}. "
        f"Action: {shot.description}. "
        f"Lighting: {shot.lighting}. "
        f"Camera: {shot.camera_movement}. "
        f"Emotional tone: {shot.mood}. "
        f"Overall visual style: {shot.visual_style}. "
        f"Photo-realistic, color-graded as a single film frame, no text or watermarks."
    )


def prompt_style_B_screenplay(shot: TestShot) -> str:
    """B) 剧本格式 — Hollywood storyboard 标注头 + 分行说明。"""
    int_ext = "EXT." if "outdoor" in shot.location.lower() or "山" in shot.location or "玉米" in shot.location else "INT."
    return (
        f"STORYBOARD FRAME — {int_ext} {shot.location.upper()} — {shot.time_of_day.upper()}\n\n"
        f"SHOT: {shot.shot_type.replace('_', ' ').upper()}\n"
        f"CAMERA: {shot.camera_movement}\n"
        f"LIGHTING: {shot.lighting}\n\n"
        f"SUBJECTS: {shot.characters}\n\n"
        f"ACTION:\n{shot.description}\n\n"
        f"TONE: {shot.mood}\n\n"
        f"STYLE REFERENCE: {shot.visual_style}\n\n"
        f"Render as a single cinematic still frame. Photo-realistic. "
        f"No text overlays, no subtitle, no watermark, no UI elements."
    )


def prompt_style_C_tag(shot: TestShot) -> str:
    """C) 标签流 — Midjourney/SD 风格,逗号分隔关键词。"""
    tags = [
        shot.shot_type.replace('_', ' '),
        "cinematic still",
        shot.location,
        shot.time_of_day,
        shot.characters,
        shot.description,
        f"camera: {shot.camera_movement}",
        f"lighting: {shot.lighting}",
        f"mood: {shot.mood}",
        shot.visual_style,
        "photorealistic",
        "film grain",
        "color graded",
        "no text",
        "no watermark",
        "16:9 aspect",
    ]
    return ", ".join(t.strip() for t in tags if t.strip())


STRATEGIES = {
    "A_cinematic": prompt_style_A_cinematic,
    "B_screenplay": prompt_style_B_screenplay,
    "C_tag": prompt_style_C_tag,
}


# ── 主流程 ────────────────────────────────────────────────────────────

def main() -> int:
    base_url = os.environ.get("CHATGPT_PROXY_BASE_URL", "")
    api_key = os.environ.get("CHATGPT_PROXY_API_KEY", "")
    if not base_url or not api_key:
        print("❌ 缺少环境变量 CHATGPT_PROXY_BASE_URL / CHATGPT_PROXY_API_KEY", file=sys.stderr)
        print("   export CHATGPT_PROXY_BASE_URL=https://codex.adudir.com/api/v1", file=sys.stderr)
        print("   export CHATGPT_PROXY_API_KEY=<找 michael 拿>", file=sys.stderr)
        return 1

    # 延后 import 避免 ChatGPTImageGenService 构造时依赖完整 app handler
    from services.image_gen_service.chatgpt_image_gen_service import (
        ChatGPTImageGenService,
    )

    svc = ChatGPTImageGenService(base_url=lambda: base_url, api_key=lambda: api_key)
    # 2026-05-26: 用户授权直接跑,输出到桌面方便对比
    out_root = Path.home() / "Desktop" / "storyboard_test"
    out_root.mkdir(parents=True, exist_ok=True)

    # 把 3 种 prompt 文本也落盘,方便对照查问题
    (out_root / "_prompts.md").write_text(
        _render_prompts_md(SAMPLE_SHOTS), encoding="utf-8",
    )
    print(f"→ prompts 已写入 {out_root / '_prompts.md'}")

    total = len(SAMPLE_SHOTS) * len(STRATEGIES)
    print(f"\n=== 开始生成 — {len(SAMPLE_SHOTS)} 个 shot × {len(STRATEGIES)} 种风格 = {total} 张图 ===\n")
    print("⚠️  每张 image-2 调用 ~ 0.5-1 RMB, 跑完总花费 ~ {:.1f}-{:.1f} RMB".format(total * 0.5, total * 1.0))

    failures = 0
    for shot in SAMPLE_SHOTS:
        for style_name, builder in STRATEGIES.items():
            prompt = builder(shot)
            stem = f"{style_name}__{shot.id}"
            print(f"\n→ {stem} (prompt {len(prompt)} chars)")
            try:
                file_uri = svc.text_to_image(
                    prompt=prompt,
                    # 竖屏 9:16 接近短剧常用比例 (gpt-image-2 自动 snap 到 1024x1536)
                    width=1024, height=1536,
                    save_dir=out_root,
                    filename_stem=stem,
                )
                print(f"  ✅ {file_uri}")
            except Exception as exc:
                failures += 1
                print(f"  ❌ {type(exc).__name__}: {exc}")

    print(f"\n=== 完成 — {total - failures} 张成功, {failures} 张失败 ===")
    print(f"   输出目录: {out_root}")
    print(f"   人工对比挑出最稳的一种风格,把对应 STRATEGY 标记 winner")
    print(f"   然后接入 backend/handlers/popcut_handler.py 的 video_gen 前置链路")
    return 0 if failures == 0 else 1


def _render_prompts_md(shots: list[TestShot]) -> str:
    lines = ["# Storyboard prompt 对比 — 3 种风格", ""]
    for shot in shots:
        lines.append(f"## {shot.id}")
        lines.append("")
        lines.append(f"- **描述**: {shot.description}")
        lines.append(f"- **景别 / 镜头**: {shot.shot_type} / {shot.camera_movement}")
        lines.append(f"- **场景**: {shot.location}, {shot.time_of_day}")
        lines.append(f"- **人物**: {shot.characters}")
        lines.append(f"- **情绪 / 风格**: {shot.mood} / {shot.visual_style}")
        lines.append("")
        for style_name, builder in STRATEGIES.items():
            lines.append(f"### {style_name}")
            lines.append("```")
            lines.append(builder(shot))
            lines.append("```")
            lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    sys.exit(main())
