#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""对 cli_probe_a 全方位提取，落盘 query-content-*.json"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lyra import lyra

WORK = os.path.dirname(os.path.abspath(__file__))
REF = "local://cli_probe_a"

for scope in ["summary", "timeline", "layout", "identify", "attribute", "full"]:
    out, err, rc = lyra(["draft", "extract", "--ref", REF, "--scope", scope], quiet=True)
    dst = os.path.join(WORK, "query-content-%s.json" % scope)
    try:
        env = json.loads(out)
        inner = env.get("result", {}).get("json_result")
        pretty = json.dumps(json.loads(inner), ensure_ascii=False, indent=1) if inner else out
    except Exception:
        pretty = out
    open(dst, "w", encoding="utf-8").write(pretty)
    print("== scope=%s rc=%d bytes=%d -> %s" % (scope, rc, len(pretty), os.path.basename(dst)))

# 子命令形式
out, err, rc = lyra(["draft", "extract", "summary", "--ref", REF], quiet=True)
open(os.path.join(WORK, "query-content-subcmd-summary.json"), "w", encoding="utf-8").write(out)
print("== extract summary subcmd rc=%d" % rc)

# --seg-id 过滤
out, err, rc = lyra(["draft", "extract", "--ref", REF, "--scope", "attribute", "--seg-id", "DF096F4A-3F25-4fab-9180-ECCBE88CEE13"], quiet=True)
print("== seg-id filter rc=%d %s" % (rc, out[:600]))
open(os.path.join(WORK, "query-content-segid-filter.json"), "w", encoding="utf-8").write(out)