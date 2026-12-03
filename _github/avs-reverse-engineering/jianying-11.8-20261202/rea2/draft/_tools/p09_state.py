# -*- coding: utf-8 -*-
"""P09: 状态机相关辅助文件全量 dump"""
import json, os, binascii

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
L = []
def w(s=""): L.append(s)

ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
RC = os.path.join(ROOT, ".recycle_bin")

targets = [
    ("snaptest/key_value.json", os.path.join(ROOT, "snaptest", "key_value.json")),
    ("snaptest/timeline_layout.json", os.path.join(ROOT, "snaptest", "timeline_layout.json")),
    ("snaptest/Timelines/project.json", os.path.join(ROOT, "snaptest", "Timelines", "project.json")),
    ("snaptest/.backup/timeline_backup_manifest.json",
     os.path.join(ROOT, "snaptest", ".backup", "timeline_backup_manifest.json")),
    ("snaptest/.backup/projectBackUp/load.bak",
     os.path.join(ROOT, "snaptest", ".backup", "projectBackUp", "20261123230346_4e4f2f7040161ecf8ce2b6207206d97b.load.bak")),
    ("snaptest/.backup/projectBackUp/close.bak",
     os.path.join(ROOT, "snaptest", ".backup", "projectBackUp", "20261123232343_4e4f2f7040161ecf8ce2b6207206d97b.close.bak")),
    ("snaptest/attachment_editing.json",
     os.path.join(ROOT, "snaptest", "Timelines", "B4903C74-0070-49C2-B360-AD8CD52B165E", "attachment_editing.json")),
    ("snaptest/attachment_pc_common.json",
     os.path.join(ROOT, "snaptest", "attachment_pc_common.json")),
    ("snaptest/attachment_id_mapping.json",
     os.path.join(ROOT, "snaptest", "common_attachment", "attachment_id_mapping.json")),
    ("snaptest/attachment_ai_create.json",
     os.path.join(ROOT, "snaptest", "common_attachment", "attachment_ai_create.json")),
    ("snaptest/attachment_script_video.json",
     os.path.join(ROOT, "snaptest", "common_attachment", "attachment_script_video.json")),
    ("snaptest/attachment_pc_timeline.json",
     os.path.join(ROOT, "snaptest", "common_attachment", "attachment_pc_timeline.json")),
    ("snaptest/attachment_plugin_draft.json",
     os.path.join(ROOT, "snaptest", "common_attachment", "attachment_plugin_draft.json")),
    ("snaptest/attachment_action_scene.json",
     os.path.join(ROOT, "snaptest", "Timelines", "B4903C74-0070-49C2-B360-AD8CD52B165E",
                  "common_attachment", "attachment_action_scene.json")),
    ("snaptest/coperate_create.json", os.path.join(ROOT, "snaptest", "common_attachment", "coperate_create.json")),
    ("snaptest/draft_biz_config.json", os.path.join(ROOT, "snaptest", "draft_biz_config.json")),
    ("snaptest/draft_agency_config.json", os.path.join(ROOT, "snaptest", "draft_agency_config.json")),
    ("snaptest/performance_opt_info.json", os.path.join(ROOT, "snaptest", "performance_opt_info.json")),
    ("snaptest/draft_settings", os.path.join(ROOT, "snaptest", "draft_settings")),
    ("视频切片/key_value.json", os.path.join(RC, "视频切片", "key_value.json")),
    ("视频切片/timeline_layout.json", os.path.join(RC, "视频切片", "timeline_layout.json")),
    ("视频切片/attachment_editing.json", os.path.join(RC, "视频切片", "attachment_editing.json")),
    ("视频切片/attachment_ai_create.json",
     os.path.join(RC, "视频切片", "common_attachment", "attachment_ai_create.json")),
    ("视频切片/attachment_gen_ai_info.json",
     os.path.join(RC, "视频切片", "common_attachment", "attachment_gen_ai_info.json")),
    ("视频切片/common_attachment/attachment_id_mapping.json(head)",
     os.path.join(RC, "视频切片", "common_attachment", "attachment_id_mapping.json")),
    ("11月24日/draft_virtual_store.json",
     os.path.join(ROOT, "11月24日", "draft_virtual_store.json")),
    ("视频切片/subdraft/697D.../sub_draft_config.json",
     os.path.join(RC, "视频切片", "subdraft", "697D288B-203F-4cef-8E40-F7742141E221", "sub_draft_config.json")),
    ("视频切片/subdraft/D15F.../sub_draft_config.json",
     os.path.join(RC, "视频切片", "subdraft", "D15F83FA-D315-4d91-9DFE-9B3DF757A6B9", "sub_draft_config.json")),
    ("11月24日/draft_meta_info.json", os.path.join(ROOT, "11月24日", "draft_meta_info.json")),
    ("批量剪辑视频/draft_meta_info.json(ENC head)",
     os.path.join(ROOT, "批量剪辑视频", "draft_meta_info.json")),
]
for name, p in targets:
    w("="*90); w("## %s" % name); w("="*90)
    if not os.path.exists(p):
        w("(不存在)"); w(); continue
    b = open(p, "rb").read()
    w("- size=%d bytes" % len(b))
    if b[:1] == b"{":
        try:
            d = json.loads(b.decode("utf-8"))
            s = json.dumps(d, ensure_ascii=False, indent=1)
            w("- 明文 JSON, 顶层键=%s" % (list(d.keys()) if isinstance(d, dict) else "list[%d]" % len(d)))
            w("```json")
            w(s[:6000] + ("\n… (truncated, total %d chars)" % len(s) if len(s) > 6000 else ""))
            w("```")
        except Exception as ex:
            w("- JSON 解析失败: %s" % ex)
            w("```"); w(b.decode("utf-8", "replace")[:1500]); w("```")
    else:
        w("- 非明文（首字节 0x%02x）" % b[0])
        w("- 前 96 字节 hex: %s" % binascii.hexlify(b[:96]).decode())
        w("- 前 96 字节 as-text: %s" % b[:96].decode("ascii", "replace"))
    w()

open(os.path.join(OUT, "09_state.txt"), "w", encoding="utf-8").write("\n".join(L))
print("written, %d lines" % len(L))
print("\n".join(L)[:200])