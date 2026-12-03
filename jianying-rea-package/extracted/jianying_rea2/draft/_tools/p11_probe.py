# -*- coding: utf-8 -*-
"""P11: 剩余探针 —— draft.extra / config / extra_info / 小文件 / 空草稿"""
import json, os, base64, binascii, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
RC = os.path.join(ROOT, ".recycle_bin")
L = []
def w(s=""): L.append(s)

d = json.load(open(os.path.join(SCR, "draft_info.json"), encoding="utf-8"))
for k in ("config", "extra_info", "mutable_config", "cover", "time_marks",
          "keyframes", "keyframe_graph_list", "relationships", "group_container",
          "retouch_cover", "static_cover_image_path", "free_render_index_mode_on",
          "render_index_track_mode_on", "last_modified_platform", "platform",
          "color_space", "version", "new_version", "source", "create_time", "update_time"):
    w("### draft_info.`%s`" % k)
    w("```json"); w(json.dumps(d.get(k), ensure_ascii=False, indent=1)[:3000]); w("```")
w()

w("# draft.extra 探针")
for nm, p in [("视频切片", os.path.join(RC, "视频切片", "draft.extra")),
              ("批量剪辑视频", os.path.join(ROOT, "批量剪辑视频", "draft.extra")),
              ("11月24日", os.path.join(ROOT, "11月24日", "draft.extra")),
              ("snaptest", os.path.join(ROOT, "snaptest", "draft.extra"))]:
    b = open(p, "rb").read()
    w("- `%s` size=%d" % (nm, len(b)))
    w("  - raw ascii: %r" % b[:80])
    try:
        dec = base64.b64decode(b + b"=" * (-len(b) % 4))
        w("  - base64 -> %d B, hex[:32]=%s" % (len(dec), binascii.hexlify(dec[:32]).decode()))
        w("  - base64 -> ascii: %r" % dec[:64])
    except Exception as ex:
        w("  - base64 失败: %s" % ex)
w()

w("# draft_settings 探针")
for nm, p in [("批量剪辑视频", os.path.join(ROOT, "批量剪辑视频", "draft_settings")),
              ("11月24日", os.path.join(ROOT, "11月24日", "draft_settings"))]:
    if os.path.exists(p):
        b = open(p, "rb").read()
        w("- `%s` size=%d raw=%r" % (nm, len(b), b[:120]))
w()

w("# 11月24日（空草稿）文件族")
p = os.path.join(ROOT, "11月24日")
for f in sorted(os.listdir(p)):
    fp = os.path.join(p, f)
    if os.path.isfile(fp):
        b = open(fp, "rb").read(200)
        w("- `%s` %d B head=%r" % (f, os.path.getsize(fp), b[:40]))
w()

w("# template-2.tmp 与 draft_content.json 关系")
for nm in ("11月24日", "批量剪辑视频", "snaptest"):
    a = os.path.join(ROOT, nm, "template-2.tmp"); b = os.path.join(ROOT, nm, "draft_content.json")
    if os.path.exists(a) and os.path.exists(b):
        ba, bb = open(a, "rb").read(), open(b, "rb").read()
        w("- `%s`: template-2.tmp=%d B, draft_content.json=%d B, 逐字节相同=%s" % (
            nm, len(ba), len(bb), ba == bb))
w()

w("# .backup 目录族（snaptest）时间线级备份周期")
bp = os.path.join(ROOT, "snaptest", ".backup")
for f in sorted(os.listdir(bp)):
    fp = os.path.join(bp, f)
    if os.path.isfile(fp):
        w("- `%s` %d B" % (f, os.path.getsize(fp)))
w()

w("# 11月23日 空/小草的 draft_virtual_store.json")
for nm in ("11月23日", "11月24日", "2.陪玩乱玩梗直接飞升"):
    p = os.path.join(RC, nm, "draft_virtual_store.json")
    if not os.path.exists(p):
        p = os.path.join(ROOT, nm, "draft_virtual_store.json")
    if os.path.exists(p):
        w("- `%s`:" % nm)
        w("```json"); w(open(p, encoding="utf-8").read()); w("```")
w()

w("# 11月24日 key_value.json")
w("```json")
w(open(os.path.join(ROOT, "11月24日", "key_value.json"), encoding="utf-8").read()[:2500])
w("```")
w()
w("# 11月24日 attachment_editing.json 关键差异（与 snaptest 比较）")
a = json.load(open(os.path.join(ROOT, "11月24日", "attachment_editing.json"), encoding="utf-8"))
b = json.load(open(os.path.join(ROOT, "snaptest", "Timelines", "B4903C74-0070-49C2-B360-AD8CD52B165E",
                                "attachment_editing.json"), encoding="utf-8"))
ka, kb = a["editing_draft"], b["editing_draft"]
w("- 键集合相同: %s ; 仅 11月24日 有: %s ; 仅 snaptest 有: %s" % (
    set(ka) == set(kb), sorted(set(ka) - set(kb)), sorted(set(kb) - set(ka))))
w("- 非默认值字段（11月24日）: %s" % {k: v for k, v in ka.items()
    if v not in (False, 0, "", [], None, {}) and not isinstance(v, dict)})
w("- 非默认值字段（snaptest）: %s" % {k: v for k, v in kb.items()
    if v not in (False, 0, "", [], None, {}) and not isinstance(v, dict)})

open(os.path.join(OUT, "11_probe.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))