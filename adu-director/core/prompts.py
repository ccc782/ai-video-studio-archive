# -*- coding: utf-8 -*-
"""提示词编译器：分镜字段 → 各家视频/图像模型的成片级 prompt。

一条 prompt 拆成五个可独立调试的槽位：
  subject  主体与动作
  camera   景别 / 机位 / 运镜 / 镜头
  light    光位与影调
  style    质感与调色
  tech     画幅、帧率、质量词
这样换模型只改 tech，换风格只改 style，主体不变。
"""

NEG_ZH = ("变形, 多余手指, 六指, 五官扭曲, 面部崩坏, 肢体重复, 融合, 模糊, 低清晰度, "
          "低质量, 噪点, 文字, 字幕, 水印, logo, 版权标识, 边框, "
          "卡通感, 塑料皮肤, 过度磨皮, 畸变透视, 画面撕裂")
NEG_EN = ("deformed, extra fingers, malformed hands, distorted face, bad anatomy, "
          "duplicate limbs, fused bodies, blurry, low resolution, jpeg artifacts, "
          "text, subtitles, watermark, logo, border, cartoon, plastic skin, "
          "over-smoothed, perspective distortion, frame tearing")

LIGHT = {
    "电影感写实": "柔和侧逆光，浅景深，真实皮肤质感，自然光比 1:4",
    "广告硬光": "硬质主光，高反差，边缘轮廓光，干净背景",
    "赛博夜色": "霓虹冷暖对撞，品红与青色边缘光，湿润反光地面",
    "日系清透": "高调顺光，低反差，空气感雾霭，通透高光",
    "胶片复古": "暖调钨丝光，明显颗粒，轻微漏光，褪色暗部",
    "暗黑悬疑": "低调底光，大面积阴影，冷青色调，高对比",
    "国风写意": "柔散光，绢本质感，留白构图，墨色渐层",
}

STYLE = {
    "电影感写实": "35mm 电影镜头质感，柯达 2383 调色，细腻颗粒，真实物理光照",
    "广告硬光": "商业广告级，8K 锐利，商业调色，高光绸缎质感",
    "赛博夜色": "赛博朋克，霓虹溢色，湿镜面反射，体积光尘埃",
    "日系清透": "日系写真，低饱和高亮度，通透空气感，柔焦边缘",
    "胶片复古": "16mm 胶片，明显颗粒，轻微光晕，复古褪色",
    "暗黑悬疑": "冷峻影调，青黑压暗，硬阴影，克制冷光",
    "国风写意": "东方美学，工笔与写意结合，宣纸纹理，淡墨远景",
}

ASPECT = {"16:9": "16:9 横屏", "9:16": "9:16 竖屏", "1:1": "1:1 方形",
          "4:5": "4:5 竖版", "21:9": "21:9 宽银幕", "4:3": "4:3"}

MOVE_EN = {"固定": "static camera", "推镜": "slow dolly in", "拉镜": "slow dolly out",
           "摇镜": "pan", "移镜": "tracking shot", "跟拍": "follow shot",
           "升降": "crane up", "环绕": "orbit around subject", "手持": "handheld"}
SIZE_EN = {"大远景": "extreme wide shot", "远景": "wide shot", "全景": "full shot",
           "中景": "medium shot", "中近景": "medium close-up", "近景": "close-up",
           "特写": "extreme close-up", "大特写": "macro detail shot"}

MODEL_HINTS = {
    "seedance": {"lang": "zh", "tail": "，镜头运动平稳，主体运动自然，无跳帧", "ar": "16:9"},
    "kling": {"lang": "en", "tail": ", smooth camera motion, natural motion, stable", "ar": "16:9"},
    "jimeng": {"lang": "zh", "tail": "，运镜流畅，画面稳定", "ar": "16:9"},
    "wan": {"lang": "zh", "tail": "，电影级运动，无闪烁", "ar": "16:9"},
    "image": {"lang": "zh", "tail": "，单帧静帧，高细节", "ar": "16:9"},
}


def _cap(s):
    s = (s or "").strip()
    return s[:1].upper() + s[1:] if s else s


def _subject(shot, cast=None):
    """主体槽：台词镜转成表演描述，动作镜保留动作。"""
    who = shot.get("speaker") or ""
    if shot.get("dialogue"):
        line = shot["dialogue"]
        beat = line[:30]
        if who and who not in ("旁白", ""):
            return f"{who}开口说话，表情与台词情绪一致（台词：{beat}）"
        return f"人物开口，情绪贴合台词（台词：{beat}）"
    act = shot.get("action") or ""
    if who and who not in ("旁白", ""):
        return f"{who}，{act}" if not act.startswith(who) else act
    return act or "主体站在画面中，情绪克制"


def _cast_line(shot, cast):
    """角色一致性：把项目里登记的角色外形注入。"""
    if not cast:
        return ""
    who = shot.get("speaker") or ""
    if who in cast:
        return f"（角色设定：{who} = {cast[who]}）"
    return ""


def compile_prompt(shot, project=None, model="seedance", cast=None, english=False):
    project = project or {}
    style_name = project.get("style") or "电影感写实"
    aspect = project.get("aspect") or "16:9"
    hint = MODEL_HINTS.get(model, MODEL_HINTS["seedance"])

    subject = _subject(shot, cast).rstrip("。，、；;,.！! ")
    camera = (f"{shot.get('size','中景')}，{shot.get('camera','平视')}机位，"
              f"{shot.get('move','固定')}，{shot.get('lens','35mm')}")
    light = LIGHT.get(style_name, LIGHT["电影感写实"])
    style = STYLE.get(style_name, STYLE["电影感写实"])
    ar = ASPECT.get(aspect, aspect)

    env = shot.get("scene") or ""
    env_slot = f"环境：{env}。" if env else ""
    sfx = f"，音效提示：{shot.get('sfx')}" if shot.get("sfx") and model != "image" else ""

    if english or hint["lang"] == "en":
        pos = (f"{SIZE_EN.get(shot.get('size','中景'),'medium shot')}, "
               f"{shot.get('camera','平视')} angle, {MOVE_EN.get(shot.get('move','固定'),'static camera')}, "
               f"{shot.get('lens','35mm')} lens. Subject: {subject}. "
               f"Setting: {env}. Lighting: cinematic soft key, shallow depth of field. "
               f"Look: 35mm film texture, fine grain, filmic color grade. "
               f"{ar}{hint['tail']}").replace("，", ", ")
        neg = NEG_EN
    else:
        pos = (f"{env_slot}{camera}。画面主体：{subject}。"
               f"光线：{light}。质感：{style}。{ar}{hint['tail']}{sfx}")
        neg = NEG_ZH

    return {
        "prompt": pos,
        "negative": neg,
        "aspect": aspect,
        "model": model,
        "slots": {"subject": subject, "camera": camera, "light": light, "style": style, "tech": f"{ar}"},
    }


def compile_image_prompt(shot, project=None, cast=None, use_first_frame=True):
    """首帧图 prompt：给图生视频打底，强调构图与人物姿态。"""
    d = compile_prompt(shot, project, model="image", cast=cast)
    base = d["prompt"].replace("，单帧静帧，高细节", "")
    extra = "，构图留出主体活动空间，人物姿态清晰可辨"
    if use_first_frame:
        extra += "，单帧关键帧，无运动模糊"
    d["prompt"] = base + extra
    return d


def compile_all(shots, project=None, model="seedance", cast=None):
    out = []
    for s in shots:
        d = compile_prompt(s, project, model, cast)
        s = dict(s)
        s["prompt"] = d["prompt"]
        s["negative"] = d["negative"]
        out.append(s)
    return out


def parse_cast(raw):
    """角色设定文本 → dict。支持 `名字: 外形描述` 每行一条。"""
    cast = {}
    for line in (raw or "").splitlines():
        line = line.strip()
        if not line:
            continue
        for sep in (":", "：", "=", "＝"):
            if sep in line:
                k, v = line.split(sep, 1)
                if k.strip():
                    cast[k.strip()] = v.strip()
                break
    return cast


def shot_diff_hint(prev_shot, shot):
    """相邻镜连续性提示：避免跳轴、避免主体突变。"""
    hints = []
    if prev_shot:
        if prev_shot.get("camera") == shot.get("camera") == "过肩":
            hints.append("注意正反打不要跳轴，保持同一 180° 轴线")
        if prev_shot.get("size") == shot.get("size") == "特写":
            hints.append("连续两个特写，插入中景可缓解视觉疲劳")
    return "；".join(hints)