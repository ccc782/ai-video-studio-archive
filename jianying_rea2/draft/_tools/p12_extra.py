# -*- coding: utf-8 -*-
"""P12: draft.extra 帧结构 / sub_draft_config / draft_settings / draft_meta_info"""
import json, os, base64, binascii, struct

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
RC = os.path.join(ROOT, ".recycle_bin")
L = []
def w(s=""): L.append(s)

w("# draft.extra 帧结构解析尝试")
for nm, p in [("视频切片", os.path.join(RC, "视频切片", "draft.extra")),
              ("批量剪辑视频", os.path.join(ROOT, "批量剪辑视频", "draft.extra"))]:
    b = open(p, "rb").read()
    w("## %s (%d B)" % (nm, len(b)))
    w("- head hex: %s" % binascii.hexlify(b[:24]).decode())
    # 尝试: u8 tag + u32 LE len 的 TLV 序列
    off = 0; steps = []
    while off + 5 <= len(b) and len(steps) < 6:
        tag = b[off]; ln = struct.unpack("<I", b[off+1:off+5])[0]
        steps.append((off, hex(tag), ln))
        if ln > len(b) - off - 5 or ln > 64:
            steps[-1] = (off, hex(tag), ln, "len 越界/过大，停止")
            break
        off += 5 + ln
    w("- TLV(u8 tag + u32le len) 解析: %s -> 停于 offset %d" % (steps, off))
    # 头 21 字节后 base64?
    for hdr in (16, 17, 20, 21, 22):
        body = b[hdr:-4]
        try:
            if len(body) % 4 == 0:
                dec = base64.b64decode(body, validate=True)
                w("- hdr=%d, 去掉末 4B 后 %d 字符 base64 成功 -> %d B, 前 8B=%s" % (
                    hdr, len(body), len(dec), binascii.hexlify(dec[:8]).decode()))
        except Exception:
            pass
    w("- 末 8 字节 hex: %s" % binascii.hexlify(b[-8:]).decode())
    w()

w("# sub_draft_config.json（子草稿注册表）")
for sid in ("697D288B-203F-4cef-8E40-F7742141E221", "D15F83FA-D315-4d91-9DFE-9B3DF757A6B9"):
    p = os.path.join(RC, "视频切片", "subdraft", sid, "sub_draft_config.json")
    w("## %s" % sid)
    w("```json"); w(open(p, encoding="utf-8").read()); w("```")
w()

w("# draft_settings（INI 明文，草稿生命周期计数）")
for nm in ("11月24日", "批量剪辑视频", "snaptest"):
    p = os.path.join(ROOT, nm, "draft_settings")
    if os.path.exists(p):
        w("## %s" % nm)
        w("```ini"); w(open(p, encoding="utf-8", errors="replace").read()); w("```")
w()

w("# draft_meta_info.json（明文，草稿列表元信息）")
for nm in ("11月24日",):
    p = os.path.join(ROOT, nm, "draft_meta_info.json")
    w("```json"); w(open(p, encoding="utf-8").read()); w("```")
w()

w("# 视频切片 subdraft draft_content 的关键差异（是否有 draft_type / 内嵌 drafts 表）")
for sid in ("697D288B-203F-4cef-8E40-F7742141E221", "D15F83FA-D315-4d91-9DFE-9B3DF757A6B9"):
    p = os.path.join(SCR, "subdraft", sid, "draft_content.json")
    d = json.load(open(p, encoding="utf-8"))
    w("## %s (%d B)" % (sid, os.path.getsize(p)))
    w("- top keys=%d: %s" % (len(d), ", ".join(d.keys())))
    w("- duration=%s fps=%s canvas=%s draft_type=%s id=%s" % (
        d.get("duration"), d.get("fps"), d.get("canvas_config"), d.get("draft_type"), d.get("id")))
    w("- materials.drafts: %s" % json.dumps(d["materials"].get("drafts"), ensure_ascii=False)[:600])
    w("- tracks=%d, 类型=%s" % (len(d["tracks"]), [t.get("type") for t in d["tracks"]]))
    w("- version=%s new_version=%s" % (d.get("version"), d.get("new_version")))
    w()

open(os.path.join(OUT, "12_extra.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))