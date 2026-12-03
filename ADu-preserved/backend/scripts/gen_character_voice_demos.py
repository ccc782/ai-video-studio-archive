"""Build the short-drama character voice library: ~90 real distinct Volcengine
大模型 voices covering every age / gender / identity bucket.

Single source of truth: ``CATALOG`` below. Running this script:
  1. synthesizes a demo MP3 for every catalog voice that doesn't already have
     one in ``frontend/public/voices/{slug}.mp3`` (CDN-downloaded ones are
     kept as-is; only missing ones are generated via the same Volcengine
     engine used at runtime → truthful previews + Seedance voice references),
  2. writes ``frontend/lib/voice-presets-data.json`` — the preset list the
     character voice picker imports — containing every catalog voice that has
     a demo on disk (so failures / un-provisioned voices are auto-excluded).

NON-DESTRUCTIVE: never deletes existing demos.

Usage:
    export VOLCENGINE_TTS_API_KEY=...           # 语音技术 (NOT 方舟/Ark) key
    uv run backend/scripts/gen_character_voice_demos.py
    # legacy console: export VOLCENGINE_TTS_APP_ID=... VOLCENGINE_TTS_ACCESS_TOKEN=...

Only 1.0-family voices (mars / moon / wvae / emo_v2) are listed — they work on
the V3 ``seed-tts-1.0`` resource. 2.0 (uranus/jupiter) voices are intentionally
excluded so the same speaker_id also works in the 口播 V1 synth path.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import sys
import time
import uuid
from pathlib import Path

try:
    import requests
except ImportError:
    print("请先安装 requests: pip install requests")
    raise

logging.basicConfig(level=logging.INFO, format="%(message)s")
_logger = logging.getLogger("char-voice-demos")

_ENDPOINT = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"
_RESOURCE_ID = "seed-tts-1.0"
_AUDIO_FORMAT = "mp3"
_SAMPLE_RATE = 24_000
_TIMEOUT = (15, 90)
_MAX_RETRIES = 3
_SUCCESS_CODE = 20_000_000

VOICES_DIR = Path(__file__).resolve().parents[2] / "frontend" / "public" / "voices"
DATA_TS = Path(__file__).resolve().parents[2] / "frontend" / "lib" / "voice-presets-data.json"

# Sample line by age bucket — short, emotive enough to judge timbre + a clean
# Seedance reference.
_TEXT = {
    "child": "妈妈你看，今天天空好蓝呀，我们快出去玩吧！",
    "youth": "无论前路有多难，我都会陪在你身边，绝不放弃。",
    "adult": "无论前路有多难，我都会陪在你身边，绝不放弃。",
    "elder": "孩子啊，人这一辈子，平平安安比什么都强。",
}
_AGE_CN = {"child": "童声", "youth": "少年/青年", "adult": "成年", "elder": "老年"}

# (slug, voice_type, gender, age, [tags])  —— slug 与 frontend/public/voices/{slug}.mp3 一致
CATALOG: list[tuple[str, str, str, str, list[str]]] = [
    # ══ 童声 ══════════════════════════════════════════════════════════════
    ("v2_naiqimengwa",      "zh_male_naiqimengwa_mars_bigtts",      "male",   "child", ["萌娃", "天真"]),
    ("v2_tiancaitongsheng", "zh_male_tiancaitongsheng_mars_bigtts", "male",   "child", ["机灵", "聪慧"]),
    ("v2_xionger",          "zh_male_xionger_mars_bigtts",          "male",   "child", ["卡通", "憨厚"]),
    ("v2_lanxiaoyang",      "zh_male_lanxiaoyang_mars_bigtts",      "male",   "child", ["懒萌", "动漫"]),
    ("v2_dongmanhaimian",   "zh_male_dongmanhaimian_mars_bigtts",   "male",   "child", ["动漫", "亮嗓"]),
    ("v2_yingtaowanzi",     "zh_female_yingtaowanzi_mars_bigtts",   "female", "child", ["俏皮", "可爱"]),
    ("v2_shaoergushi",      "zh_female_shaoergushi_mars_bigtts",    "female", "child", ["温软", "故事"]),
    ("v2_peiqi",            "zh_female_peiqi_mars_bigtts",          "female", "child", ["卡通", "搞怪"]),
    # ══ 少年 / 青年 · 男 ═══════════════════════════════════════════════════
    ("v2_shaonianzixin",    "zh_male_shaonianzixin_moon_bigtts",    "male",   "youth", ["少年", "清朗"]),
    ("v2_linjiananhai",     "zh_male_linjiananhai_moon_bigtts",     "male",   "youth", ["邻家", "亲切"]),
    ("v2_yangguangqingnian", "zh_male_yangguangqingnian_moon_bigtts", "male", "youth", ["阳光", "开朗"]),
    ("v2_fanjuanqingnian",  "zh_male_fanjuanqingnian_mars_bigtts",  "male",   "youth", ["佛系", "随性"]),
    ("v2_qingshuangnanda",  "zh_male_qingshuangnanda_mars_bigtts",  "male",   "youth", ["校园", "清爽"]),
    ("v2_livelybro",        "zh_male_livelybro_mars_bigtts",        "male",   "youth", ["开朗", "弟弟"]),
    ("v2_xudong",           "zh_male_xudong_conversation_wvae_bigtts", "male", "youth", ["快乐", "活泼"]),
    ("v2_ruyaqingnian",     "zh_male_ruyaqingnian_mars_bigtts",     "male",   "youth", ["书生", "儒雅"]),
    ("v2_qingyiyuxuan",     "zh_male_qingyiyuxuan_mars_bigtts",     "male",   "youth", ["阳光", "清逸"]),
    ("v2_yourougongzi",     "zh_male_yourougongzi_emo_v2_mars_bigtts", "male", "youth", ["公子", "优柔"]),
    ("v2_zhoujielun",       "zh_male_zhoujielun_emo_v2_mars_bigtts", "male",  "youth", ["台湾腔", "潮"]),
    # ══ 少年 / 青年 · 女 ═══════════════════════════════════════════════════
    ("v2_linjianvhai",      "zh_female_linjianvhai_moon_bigtts",    "female", "youth", ["邻家", "温柔"]),
    ("v2_tianmeixiaoyuan",  "zh_female_tianmeixiaoyuan_moon_bigtts", "female", "youth", ["甜美", "少女"]),
    ("v2_kailangjiejie",    "zh_female_kailangjiejie_moon_bigtts",  "female", "youth", ["开朗", "姐姐"]),
    ("v2_sajiaoxuemei",     "zh_female_yuanqinvyou_moon_bigtts",    "female", "youth", ["撒娇", "学妹"]),
    ("v2_tianmeitaozi",     "zh_female_tianmeitaozi_mars_bigtts",   "female", "youth", ["甜美", "软萌"]),
    ("v2_qingxinnvsheng",   "zh_female_qingxinnvsheng_mars_bigtts", "female", "youth", ["清新", "文艺"]),
    ("v2_qiaopinvsheng",    "zh_female_qiaopinvsheng_mars_bigtts",  "female", "youth", ["俏皮", "灵动"]),
    ("v2_mengyatou",        "zh_female_mengyatou_mars_bigtts",      "female", "youth", ["萌", "丫头"]),
    ("v2_maomao",           "zh_female_maomao_conversation_wvae_bigtts", "female", "youth", ["文静", "温婉"]),
    ("v2_tianmeiyueyue",    "zh_female_tianmeiyueyue_moon_bigtts",  "female", "youth", ["甜美", "悦耳"]),
    ("v2_qingchezizi",      "zh_female_qingchezizi_moon_bigtts",    "female", "youth", ["清澈", "纯净"]),
    ("v2_gufengshaoyu",     "zh_female_gufengshaoyu_mars_bigtts",   "female", "youth", ["古风", "温婉"]),
    ("v2_jitangmeimei",     "zh_female_jitangmeimei_mars_bigtts",   "female", "youth", ["鸡汤", "治愈"]),
    ("v2_tianxinxiaomei",   "zh_female_tianxinxiaomei_emo_v2_mars_bigtts", "female", "youth", ["甜心", "娇俏"]),
    # ══ 成年 · 男 ═════════════════════════════════════════════════════════
    ("v2_wennuanahu",       "zh_male_wennuanahu_moon_bigtts",       "male",   "adult", ["暖男", "亲切"]),
    ("v2_wenrouxiaoge",     "zh_male_wenrouxiaoge_mars_bigtts",     "male",   "adult", ["温柔", "体贴"]),
    ("v2_yuanboxiaoshu",    "zh_male_yuanboxiaoshu_moon_bigtts",    "male",   "adult", ["沉稳", "渊博"]),
    ("v2_youyoujunzi",      "zh_male_M100_conversation_wvae_bigtts", "male",  "adult", ["温润", "君子"]),
    ("v2_aojiaobazong",     "zh_male_aojiaobazong_moon_bigtts",     "male",   "adult", ["霸总", "傲娇"]),
    ("v2_junlangnanyou",    "zh_male_junlangnanyou_emo_v2_mars_bigtts", "male", "adult", ["男友", "俊朗"]),
    ("v2_lengkugege",       "zh_male_lengkugege_emo_v2_mars_bigtts", "male",  "adult", ["冷酷", "反派"]),
    ("v2_shenyeboke",       "zh_male_shenyeboke_moon_bigtts",       "male",   "adult", ["磁性", "低沉"]),
    ("v2_jieshuonansheng",  "zh_male_jieshuonansheng_mars_bigtts",  "male",   "adult", ["解说", "磁性"]),
    ("v2_jieshuoxiaoming",  "zh_male_jieshuoxiaoming_moon_bigtts",  "male",   "adult", ["解说", "清晰"]),
    ("v2_chunhui",          "zh_male_chunhui_mars_bigtts",          "male",   "adult", ["广告", "解说"]),
    ("v2_changtianyi",      "zh_male_changtianyi_mars_bigtts",      "male",   "adult", ["悬疑", "反派"]),
    ("v2_gaolengchenwen",   "zh_male_bv139_audiobook_ummv3_bigtts", "male",   "adult", ["沉稳", "有声书"]),
    ("v2_beijingxiaoye",    "zh_male_beijingxiaoye_moon_bigtts",    "male",   "adult", ["京腔", "爽利"]),
    ("v2_jingqiangkanye",   "zh_male_jingqiangkanye_moon_bigtts",   "male",   "adult", ["京腔", "诙谐"]),
    ("v2_qingcang",         "zh_male_qingcang_mars_bigtts",         "male",   "adult", ["古风", "苍劲"]),
    ("v2_silang",           "zh_male_silang_mars_bigtts",           "male",   "adult", ["古装", "贵气"]),
    ("v2_sunwukong",        "zh_male_sunwukong_mars_bigtts",        "male",   "adult", ["角色", "机灵"]),
    ("v2_zhubajie",         "zh_male_zhubajie_mars_bigtts",         "male",   "adult", ["角色", "憨厚"]),
    ("v2_tangseng",         "zh_male_tangseng_mars_bigtts",         "male",   "adult", ["角色", "絮叨"]),
    ("v2_zhuangzhou",       "zh_male_zhuangzhou_mars_bigtts",       "male",   "adult", ["角色", "洒脱"]),
    ("v2_lubanqihao",       "zh_male_lubanqihao_mars_bigtts",       "male",   "adult", ["游戏", "机械"]),
    ("v2_hupunan",          "zh_male_hupunan_mars_bigtts",          "male",   "adult", ["沪语", "方言"]),
    # ══ 成年 · 女 ═════════════════════════════════════════════════════════
    ("v2_shuangkuaisisi",   "zh_female_shuangkuaisisi_moon_bigtts", "female", "adult", ["爽朗", "干练"]),
    ("v2_wenroushunv",      "zh_female_wenroushunv_mars_bigtts",    "female", "adult", ["温柔", "淑女"]),
    ("v2_zhixingnvsheng",   "zh_female_zhixingnvsheng_mars_bigtts", "female", "adult", ["知性", "成熟"]),
    ("v2_gaolengyujie",     "zh_female_gaolengyujie_moon_bigtts",   "female", "adult", ["御姐", "高冷"]),
    ("v2_gujie",            "zh_female_gujie_mars_bigtts",          "female", "adult", ["御姐", "气场"]),
    ("v2_meilinvyou",       "zh_female_meilinvyou_moon_bigtts",     "female", "adult", ["女友", "魅力"]),
    ("v2_roumeinvyou",      "zh_female_sajiaonvyou_moon_bigtts",    "female", "adult", ["女友", "柔美"]),
    ("v2_cancan",           "zh_female_cancan_mars_bigtts",         "female", "adult", ["知性", "通用"]),
    ("v2_vv",               "zh_female_vv_mars_bigtts",             "female", "adult", ["通用", "自然"]),
    ("v2_sophie",           "zh_female_sophie_conversation_wvae_bigtts", "female", "adult", ["魅力", "优雅"]),
    ("v2_qinqienvsheng",    "zh_female_qinqienvsheng_moon_bigtts",  "female", "adult", ["亲切", "温和"]),
    ("v2_xinlingjitang",    "zh_female_xinlingjitang_moon_bigtts",  "female", "adult", ["治愈", "鸡汤"]),
    ("v2_tiexinnvsheng",    "zh_female_tiexinnvsheng_mars_bigtts",  "female", "adult", ["贴心", "温暖"]),
    ("v2_wenrouxiaoya",     "zh_female_wenrouxiaoya_moon_bigtts",   "female", "adult", ["温柔", "婉约"]),
    ("v2_linzhiling",       "zh_female_linzhiling_mars_bigtts",     "female", "adult", ["温柔", "甜糯"]),
    ("v2_yangmi",           "zh_female_yangmi_mars_bigtts",         "female", "adult", ["角色", "灵动"]),
    ("v2_wuzetian",         "zh_female_wuzetian_mars_bigtts",       "female", "adult", ["威严", "女帝"]),
    ("v2_leidian",          "zh_female_leidian_mars_bigtts",        "female", "adult", ["英气", "飒"]),
    ("v2_naying",           "zh_female_naying_mars_bigtts",         "female", "adult", ["直率", "沙哑"]),
    ("v2_jiyejizi",         "zh_female_jiyejizi2_mars_bigtts",      "female", "adult", ["角色", "元气"]),
    ("v2_ganmaodianyin",    "zh_female_ganmaodianyin_mars_bigtts",  "female", "adult", ["电音", "搞怪"]),
    ("v2_yingyujiaoyu",     "zh_female_yingyujiaoyu_mars_bigtts",   "female", "adult", ["教育", "标准"]),
    ("v2_kefunvsheng",      "zh_female_kefunvsheng_mars_bigtts",    "female", "adult", ["客服", "暖阳"]),
    ("v2_linjuayi",         "zh_female_linjuayi_emo_v2_mars_bigtts", "female", "adult", ["阿姨", "市井"]),
    # ══ 老年 / 老成 ═══════════════════════════════════════════════════════
    ("v2_popo",             "zh_female_popo_mars_bigtts",           "female", "elder", ["老年", "慈祥"]),
    ("v2_dongfanghaoran",   "zh_male_dongfanghaoran_moon_bigtts",   "male",   "elder", ["沉稳", "老成"]),
    ("v2_baqiqingshu",      "zh_male_baqiqingshu_mars_bigtts",      "male",   "elder", ["霸气", "成熟"]),
    # ══ 方言 ══════════════════════════════════════════════════════════════
    ("v2_daimengchuanmei",  "zh_female_daimengchuanmei_moon_bigtts", "female", "adult", ["四川话", "呆萌"]),
    ("v2_guangzhoudege",    "zh_male_guozhoudege_moon_bigtts",      "male",   "adult", ["粤语", "大哥"]),
    ("v2_haoyuxiaoge",      "zh_male_haoyuxiaoge_moon_bigtts",      "male",   "adult", ["青岛话", "实在"]),
    ("v2_guangxiyuanzhou",  "zh_male_guangxiyuanzhou_moon_bigtts",  "male",   "adult", ["广西话", "质朴"]),
    ("v2_meituojieer",      "zh_female_meituojieer_moon_bigtts",    "female", "adult", ["长沙话", "鲜活"]),
    ("v2_yuzhouzixuan",     "zh_male_yuzhouzixuan_moon_bigtts",     "male",   "adult", ["河南话", "诙谐"]),
    ("v2_wanwanxiaohe",     "zh_female_wanwanxiaohe_moon_bigtts",   "female", "adult", ["台湾腔", "温柔"]),
    ("v2_wanqudashu",       "zh_female_wanqudashu_moon_bigtts",     "female", "adult", ["广东腔", "市井"]),
    ("v2_yueyunv",          "zh_female_yueyunv_mars_bigtts",        "female", "adult", ["粤语", "温婉"]),
]


def generate_one(slug: str, speaker: str, text: str, creds: dict[str, str]) -> bool:
    out_path = VOICES_DIR / f"{slug}.mp3"
    headers: dict[str, str] = {
        "Content-Type": "application/json",
        "X-Api-Resource-Id": _RESOURCE_ID,
        "X-Api-Request-Id": uuid.uuid4().hex,
    }
    if creds.get("api_key"):
        headers["X-Api-Key"] = creds["api_key"]
    else:
        headers["X-Api-App-Id"] = creds["app_id"]
        headers["X-Api-Access-Key"] = creds["access_token"]
    body = {
        "user": {"uid": "adudir_char_voice_demos"},
        "namespace": "BidirectionalTTS",
        "req_params": {
            "text": text, "speaker": speaker,
            "audio_params": {"format": _AUDIO_FORMAT, "sample_rate": _SAMPLE_RATE},
        },
    }
    for attempt in range(1, _MAX_RETRIES + 1):
        try:
            resp = requests.post(_ENDPOINT, headers=headers, json=body, timeout=_TIMEOUT, stream=True)
            if not resp.ok:
                _logger.warning("    HTTP %s (%d/%d): %s", resp.status_code, attempt, _MAX_RETRIES, resp.text[:200])
                time.sleep(1.2 * attempt)
                continue
            parts: list[bytes] = []
            err = None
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
                if code not in (0, None, _SUCCESS_CODE):
                    err = f"{code}:{chunk.get('message', '')}"
                data = chunk.get("data")
                if isinstance(data, str) and data:
                    try:
                        parts.append(base64.b64decode(data))
                    except (ValueError, TypeError):
                        continue
            audio = b"".join(parts)
            if not audio:
                _logger.warning("    空响应 (%d/%d) %s", attempt, _MAX_RETRIES, err or "")
                time.sleep(1.2 * attempt)
                continue
            out_path.write_bytes(audio)
            time.sleep(0.6)
            return True
        except Exception as exc:  # noqa: BLE001
            _logger.warning("    异常 (%d/%d): %s", attempt, _MAX_RETRIES, exc)
            time.sleep(1.2 * attempt)
    return False


def main() -> int:
    api_key = os.environ.get("VOLCENGINE_TTS_API_KEY", "").strip()
    app_id = os.environ.get("VOLCENGINE_TTS_APP_ID", "").strip()
    token = os.environ.get("VOLCENGINE_TTS_ACCESS_TOKEN", "").strip()
    if not api_key and not (app_id and token):
        _logger.error("缺少语音技术凭据：export VOLCENGINE_TTS_API_KEY=... （或 APP_ID + ACCESS_TOKEN）")
        return 1
    creds: dict[str, str] = {"api_key": api_key} if api_key else {"app_id": app_id, "access_token": token}
    VOICES_DIR.mkdir(parents=True, exist_ok=True)

    gen = skip = fail = 0
    failed: list[str] = []
    for slug, vt, _g, age, _tags in CATALOG:
        path = VOICES_DIR / f"{slug}.mp3"
        if path.is_file() and path.stat().st_size > 4000:
            skip += 1
            continue
        _logger.info("  生成: %-22s [%s]", f"{slug}.mp3", vt)
        if generate_one(slug, vt, _TEXT.get(age, _TEXT["adult"]), creds):
            gen += 1
        else:
            fail += 1
            failed.append(f"{slug}({vt})")
    _logger.info("\n生成 %d · 已存在跳过 %d · 失败 %d", gen, skip, fail)
    if failed:
        _logger.info("失败(多半账号未开通该 voice_type)：%s", ", ".join(failed))

    # Emit preset data for every catalog voice that has a demo on disk.
    presets: list[dict[str, object]] = []
    for slug, vt, g, age, tags in CATALOG:
        p = VOICES_DIR / f"{slug}.mp3"
        if not (p.is_file() and p.stat().st_size > 4000):
            continue
        presets.append({
            "id": slug,
            "name": _voice_name(slug),
            "gender": g,
            "tags": tags,
            "description": "·".join(tags) + f"（{_AGE_CN[age]}）",
            "volcengineSpeaker": vt,
        })
    DATA_TS.write_text(json.dumps(presets, ensure_ascii=False, indent=2), encoding="utf-8")
    _logger.info("写入 %d 条 preset → %s", len(presets), DATA_TS)
    return 0


# Display names keyed by slug (kept here so the data file is fully generated).
_NAMES: dict[str, str] = {
    "v2_naiqimengwa": "奶气萌娃", "v2_tiancaitongsheng": "天才童声", "v2_xionger": "熊二",
    "v2_lanxiaoyang": "懒音绵宝", "v2_dongmanhaimian": "亮嗓萌仔", "v2_yingtaowanzi": "樱桃丸子",
    "v2_shaoergushi": "少儿故事", "v2_peiqi": "佩奇猪",
    "v2_shaonianzixin": "少年梓辛", "v2_linjiananhai": "邻家男孩", "v2_yangguangqingnian": "阳光青年",
    "v2_fanjuanqingnian": "反卷青年", "v2_qingshuangnanda": "清爽男大", "v2_livelybro": "开朗弟弟",
    "v2_xudong": "快乐小东", "v2_ruyaqingnian": "儒雅书生", "v2_qingyiyuxuan": "阳光阿辰",
    "v2_yourougongzi": "优柔公子", "v2_zhoujielun": "潮流小哥",
    "v2_linjianvhai": "邻家女孩", "v2_tianmeixiaoyuan": "甜美小源", "v2_kailangjiejie": "开朗姐姐",
    "v2_sajiaoxuemei": "撒娇学妹", "v2_tianmeitaozi": "甜美桃子", "v2_qingxinnvsheng": "清新女声",
    "v2_qiaopinvsheng": "俏皮女声", "v2_mengyatou": "萌丫头", "v2_maomao": "文静毛毛",
    "v2_tianmeiyueyue": "甜美悦悦", "v2_qingchezizi": "清澈梓梓", "v2_gufengshaoyu": "古风少御",
    "v2_jitangmeimei": "鸡汤妹妹", "v2_tianxinxiaomei": "甜心小美",
    "v2_wennuanahu": "温暖阿虎", "v2_wenrouxiaoge": "温柔小哥", "v2_yuanboxiaoshu": "渊博小叔",
    "v2_youyoujunzi": "悠悠君子", "v2_aojiaobazong": "傲娇霸总", "v2_junlangnanyou": "俊朗男友",
    "v2_lengkugege": "冷酷哥哥", "v2_shenyeboke": "深夜播客", "v2_jieshuonansheng": "磁性解说",
    "v2_jieshuoxiaoming": "解说小明", "v2_chunhui": "广告解说", "v2_changtianyi": "悬疑解说",
    "v2_gaolengchenwen": "高冷沉稳", "v2_beijingxiaoye": "北京小爷", "v2_jingqiangkanye": "京腔侃爷",
    "v2_qingcang": "擎苍", "v2_silang": "四郎", "v2_sunwukong": "猴哥", "v2_zhubajie": "猪八戒",
    "v2_tangseng": "唐僧", "v2_zhuangzhou": "庄周", "v2_lubanqihao": "鲁班七号", "v2_hupunan": "沪普男",
    "v2_shuangkuaisisi": "爽快思思", "v2_wenroushunv": "温柔淑女", "v2_zhixingnvsheng": "知性女声",
    "v2_gaolengyujie": "高冷御姐", "v2_gujie": "顾姐", "v2_meilinvyou": "魅力女友",
    "v2_roumeinvyou": "柔美女友", "v2_cancan": "灿灿", "v2_vv": "Vivi", "v2_sophie": "魅力苏菲",
    "v2_qinqienvsheng": "亲切女声", "v2_xinlingjitang": "心灵鸡汤", "v2_tiexinnvsheng": "贴心女声",
    "v2_wenrouxiaoya": "温柔小雅", "v2_linzhiling": "玲玲姐姐", "v2_yangmi": "林潇",
    "v2_wuzetian": "武则天", "v2_leidian": "女雷神", "v2_naying": "直率英子", "v2_jiyejizi": "春日部姐姐",
    "v2_ganmaodianyin": "感冒电音", "v2_yingyujiaoyu": "Tina老师", "v2_kefunvsheng": "暖阳女声",
    "v2_linjuayi": "邻居阿姨",
    "v2_popo": "婆婆", "v2_dongfanghaoran": "东方浩然", "v2_baqiqingshu": "霸气青叔",
    "v2_daimengchuanmei": "呆萌川妹", "v2_guangzhoudege": "广州德哥", "v2_haoyuxiaoge": "浩宇小哥",
    "v2_guangxiyuanzhou": "广西远舟", "v2_meituojieer": "妹坨洁儿", "v2_yuzhouzixuan": "豫州子轩",
    "v2_wanwanxiaohe": "湾湾小何", "v2_wanqudashu": "湾区大叔", "v2_yueyunv": "粤语小溏",
}


def _voice_name(slug: str) -> str:
    return _NAMES.get(slug, slug)


if __name__ == "__main__":
    sys.exit(main())
