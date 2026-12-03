#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第五轮：apply-patch 多命令的顺序/原子性/失败语义"""
import json, os, subprocess, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))
SHIM = os.path.join(WORK, "host-lyra.cmd")
REF = "local://cli_probe_a"
SID = "B4638F99-3F2B-40C5-A09C-420B225B901D"
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def apply(cmds, tag, extra=None, env=None):
    art = {"type": "draft_patch", "schemaVersion": 1, "baseRevision": 0,
           "targetProjectId": "cli_probe_a", "runId": "local-run",
           "lyraDraftRef": REF, "lyraCommands": cmds, "operations": []}
    fd, p = tempfile.mkstemp(suffix=".json", dir=WORK)
    os.close(fd)
    open(p, "w", encoding="utf-8").write(json.dumps(art, ensure_ascii=False))
    e = os.environ.copy()
    e["JIANYING_AGENT_RUNTIME_TOKEN"] = "probe-token"
    e["JY_AGENT_ALLOW_APPLY_PATCH"] = "1"
    e["JIANYING_AGENT_LYRA_CLI"] = SHIM
    if env:
        e.update(env)
    p2 = subprocess.run([CLI, "draft", "apply-patch", "--input", p, "--project-id", "cli_probe_a"],
                        capture_output=True, encoding="utf-8", errors="replace", timeout=120, env=e)
    os.unlink(p)
    print("\n### " + tag + "  rc=%d" % p2.returncode)
    out = p2.stdout.strip()
    print(out)
    try:
        r = json.loads(out)["result"]
        print("-> 实际执行的子命令数 = %d, applied=%s" % (len(r.get("commands", [])), r.get("applied")))
        for c in r.get("commands", []):
            print("   - %s exit=%s" % (" ".join(c["arguments"]), c["exitCode"]))
    except Exception:
        pass


GOOD = ["--update", "text=1;content=第二次ABC", "--target", "seg_id=" + SID]
BAD = ["--update", "text=1;content=坏命令", "--target", "seg_id=NOT-A-REAL-ID"]

apply([{"subcommand": "edit", "args": BAD}, {"subcommand": "edit", "args": GOOD}], "A 第一条失败、第二条正常")
apply([{"subcommand": "edit", "args": GOOD}, {"subcommand": "edit", "args": GOOD}], "B 两条都正常")
apply([{"subcommand": "extract", "args": ["--params", "scope=summary"]}], "C extract（只读）")
apply([{"subcommand": "edit", "args": ["--no-such-flag", "x"]}], "D 非法 flag")
apply([{"subcommand": "edit", "args": GOOD}], "E 单条正常（复核最终文案）")

# 复核
from lyra import lyra
out, err, rc = lyra(["draft", "extract", "--ref", REF, "--scope", "full"], quiet=True)
arr = json.loads(json.loads(out)["result"]["json_result"])
for n in arr:
    if n.get("type") == "text":
        print("\n最终文本 content = " + n["attributes"]["content"])