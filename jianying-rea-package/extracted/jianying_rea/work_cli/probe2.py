#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第二轮：字段名白名单 / value 类型 / lyraCommands flag 白名单 / 元数据一致性 / apply 闸门顺序"""
import json, os, subprocess, tempfile

CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))


def call(cmd, payload, extra=None, env=None):
    fd, path = tempfile.mkstemp(suffix=".json", dir=WORK)
    os.close(fd)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    e = os.environ.copy()
    e["JIANYING_AGENT_RUNTIME_TOKEN"] = "probe-token"
    if env:
        e.update(env)
    argv = [CLI, "draft", cmd, "--input", path] + (extra or [])
    try:
        p = subprocess.run(argv, capture_output=True, encoding="utf-8", errors="replace", timeout=30, env=e)
        out, err, rc = p.stdout, p.stderr, p.returncode
    except subprocess.TimeoutExpired:
        out, err, rc = "", "TIMEOUT", -999
    os.unlink(path)
    return out.strip(), err.strip(), rc


def P(ops):
    return {"type": "draft_patch", "schemaVersion": 1, "baseRevision": 0,
            "targetProjectId": "p1", "runId": "local-run", "operations": ops}


print("### 1. 任意字段名是否被拒 (validate-patch)")
for f in ["zzz", "opx", "", "op "] :
    o, e, r = call("validate-patch", P([{"op": "update_clip", f: 1}]))
    print("  field=%-6r rc=%d %s" % (f, r, o))

print("\n### 2. value 允许的类型")
for tag, v in [("str", "S"), ("int", 1), ("negint", -1), ("float", 1.5), ("bool", True),
               ("obj", {"a": 1}), ("arr", [1, 2]), ("null", None)]:
    o, e, r = call("validate-patch", P([{"op": "set_timeline_property", "property": "x", "value": v}]))
    print("  value=%-6s rc=%d %s" % (tag, r, o))

print("\n### 3. enabled 允许值")
for tag, v in [("true", True), ("false", False), ("int1", 1), ("str", "true"), ("null", None)]:
    o, e, r = call("validate-patch", P([{"op": "update_clip", "clipId": "c", "enabled": v}]))
    print("  enabled=%-5s rc=%d %s" % (tag, r, o))

print("\n### 4. lyraCommands flag 白名单枚举 (validate-patch)")
FLAGS = ["--add", "--move", "--update", "--remove", "--query", "--target", "--params", "--tool",
         "--format", "--ref", "--minidraft", "--evil", "-x", "notaflag", "--project-id",
         "--api-version", "--doc", "--scope", "--max-depth"]
for sub in ["edit", "extract"]:
    for fl in FLAGS:
        o, e, r = call("validate-patch", P([{"op": "update_clip"}]) | {"lyraCommands": [{"subcommand": sub, "args": [fl, "v"]}]})
        ok = '"ok":true' in o
        print("  sub=%-7s flag=%-13s rc=%d %s" % (sub, fl, r, "ALLOWED" if ok else o[:150]))

print("\n### 5. lyraCommands args 以 flag 结尾(缺值)")
for fl in ["--add", "--params", "--query"]:
    o, e, r = call("validate-patch", P([]) | {"lyraCommands": [{"subcommand": "edit", "args": [fl]}]})
    print("  trailing %-9s rc=%d %s" % (fl, r, o))

print("\n### 6. args 中值为另一个 flag")
o, e, r = call("validate-patch", P([]) | {"lyraCommands": [{"subcommand": "edit", "args": ["--add", "--move"]}]})
print("  rc=%d %s" % (r, o))
o, e, r = call("validate-patch", P([]) | {"lyraCommands": [{"subcommand": "edit", "args": ["--add", 1]}]})
print("  int value rc=%d %s" % (r, o))

print("\n### 7. 顶层字段：多余键 / type / schemaVersion")
for k in ["zzz", "type", "schemaVersion", "summary", "inputKeys"]:
    o, e, r = call("validate-patch", P([]) | {k: "x"})
    print("  top=%-13s rc=%d %s" % (k, r, o))

print("\n### 8. targetProjectId / runId 一致性")
o, e, r = call("validate-patch", P([]), extra=["--project-id", "OTHER"])
print("  proj mismatch rc=%d %s" % (r, o))
o, e, r = call("validate-patch", P([]), env={"JY_AGENT_RUN_ID": "run-777"})
print("  runId mismatch rc=%d %s" % (r, o))
o, e, r = call("validate-patch", P([]) | {"runId": "run-777"}, env={"JY_AGENT_RUN_ID": "run-777"})
print("  runId match    rc=%d %s" % (r, o))

print("\n### 9. apply-patch 闸门顺序")
AP = P([]) | {"lyraDraftRef": "local://x", "lyraCommands": [{"subcommand": "edit", "args": ["--params", "scope=summary"]}]}
o, e, r = call("apply-patch", AP, extra=["--project-id", "p1"])
print("  no confirm      rc=%d %s" % (r, o))
o, e, r = call("apply-patch", AP, extra=["--project-id", "p1"], env={"JY_AGENT_ALLOW_APPLY_PATCH": "1"})
print("  confirm=1       rc=%d %s" % (r, o))
o, e, r = call("apply-patch", AP, extra=["--project-id", "p1"], env={"JY_AGENT_ALLOW_APPLY_PATCH": "true"})
print("  confirm=true    rc=%d %s" % (r, o))
o, e, r = call("apply-patch", AP, extra=["--project-id", "p1"], env={"JY_AGENT_ALLOW_APPLY_PATCH": "yes"})
print("  confirm=yes     rc=%d %s" % (r, o))
o, e, r = call("apply-patch", AP, extra=["--project-id", "p1"],
               env={"JY_AGENT_ALLOW_APPLY_PATCH": "1", "JY_AGENT_REAL_LYRA_APPLY": "1"})
print("  +real lyra      rc=%d %s" % (r, o))
o, e, r = call("apply-patch", P([]) | {"lyraCommands": [{"subcommand": "edit", "args": ["--params", "scope=summary"]}]},
               extra=["--project-id", "p1"], env={"JY_AGENT_ALLOW_APPLY_PATCH": "1"})
print("  no draftRef     rc=%d %s" % (r, o))
o, e, r = call("apply-patch", P([]) | {"lyraDraftRef": "local://x", "lyraCommands": []},
               extra=["--project-id", "p1"], env={"JY_AGENT_ALLOW_APPLY_PATCH": "1"})
print("  empty commands  rc=%d %s" % (r, o))
o, e, r = call("apply-patch", P([]) | {"lyraDraftRef": "local://x", "lyraCommands": [{"subcommand": "edit", "args": ["--params", "scope=summary"]}]},
               extra=["--project-id", "p1"],
               env={"JY_AGENT_ALLOW_APPLY_PATCH": "1", "JIANYING_AGENT_LYRA_CLI": "C:\\Windows\\System32\\cmd.exe"})
print("  lyra=cmd.exe    rc=%d %s" % (r, o))