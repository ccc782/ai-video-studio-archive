#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第四轮：收尾边界（参数、退出码、审计日志、schemaVersion、--query 语义）"""
import json, os, subprocess, tempfile
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lyra import lyra

CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def raw(argv, env=None, timeout=60):
    e = os.environ.copy()
    e["JIANYING_AGENT_RUNTIME_TOKEN"] = "probe-token"
    if env:
        e.update(env)
    p = subprocess.run(argv, capture_output=True, encoding="utf-8", errors="replace", timeout=timeout, env=e)
    return p.stdout.strip(), p.stderr.strip(), p.returncode


def with_input(cmd, payload, extra=None, env=None):
    fd, path = tempfile.mkstemp(suffix=".json", dir=WORK)
    os.close(fd)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    out, err, rc = raw([CLI, "draft", cmd, "--input", path] + (extra or []), env=env)
    os.unlink(path)
    return out, err, rc


def show(tag, t):
    out, err, rc = t
    print("[%s] rc=%d %s" % (tag, rc, out if out else "(no stdout)"))
    if err:
        print("    STDERR: " + err)


print("### 1 未知子命令 / 未知顶层命令")
show("unknown sub", raw([CLI, "draft", "nope", "--input", "x.json"]))
show("no domain", raw([CLI, "nope"]))
show("draft only", raw([CLI, "draft"]))

print("\n### 2 --input 指向不存在的文件 / 相对路径 / 非法 JSON")
show("missing file", raw([CLI, "draft", "query-content", "--input", os.path.join(WORK, "no_such.json")]))
fd, p = tempfile.mkstemp(suffix=".json", dir=WORK)
os.close(fd)
open(p, "w", encoding="utf-8").write("{not json")
show("bad json", raw([CLI, "draft", "query-content", "--input", p]))
os.unlink(p)

print("\n### 3 schemaVersion / type 变体")
base = {"type": "draft_patch", "schemaVersion": 1, "baseRevision": 0,
        "targetProjectId": "p", "runId": "local-run", "operations": []}
for tag, mut in [("schemaVersion=2", {"schemaVersion": 2}), ("schemaVersion='1'", {"schemaVersion": "1"}),
                 ("无 schemaVersion", {"schemaVersion": None}), ("type=draftpatch", {"type": "draftpatch"}),
                 ("无 type", {"type": None}), ("baseRevision=1.5", {"baseRevision": 1.5}),
                 ("baseRevision=1000000", {"baseRevision": 1000000})]:
    pl = dict(base)
    for k, v in mut.items():
        if v is None:
            pl.pop(k, None)
        else:
            pl[k] = v
    show(tag, with_input("validate-patch", pl))

print("\n### 4 审计日志 JIANYING_AGENT_AUDIT_LOG")
alog = os.path.join(WORK, "audit-test.log")
if os.path.exists(alog):
    os.unlink(alog)
show("audit", with_input("query-content", {}, env={"JIANYING_AGENT_AUDIT_LOG": alog}))
print("    audit file exists=%s" % os.path.exists(alog))
if os.path.exists(alog):
    print("    " + open(alog, encoding="utf-8", errors="replace").read()[:400])

print("\n### 5 --output 落盘（成功路径）")
op = os.path.join(WORK, "out-ok.json")
if os.path.exists(op):
    os.unlink(op)
show("output ok", with_input("plan-patch", {"baseRevision": 2}, extra=["--output", op]))
print("    exists=%s bytes=%d" % (os.path.exists(op), os.path.getsize(op) if os.path.exists(op) else -1))

print("\n### 6 legacy --query 语义（真 lyra，edit 子命令）")
sid = "B4638F99-3F2B-40C5-A09C-420B225B901D"
for args in (["draft", "edit", "--ref", "local://cli_probe_a", "--query"],
             ["draft", "edit", "--ref", "local://cli_probe_a", "--query", "seg_id=" + sid]):
    o, e, r = lyra(args, quiet=True)
    print("  %s -> rc=%d %s" % (" ".join(args[3:]), r, o[:220]))