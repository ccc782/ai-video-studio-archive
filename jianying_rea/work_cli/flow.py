#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""最小 patch 全链路：plan-patch -> validate-patch -> apply-patch -> 复核"""
import json, os, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lyra import lyra

WORK = os.path.dirname(os.path.abspath(__file__))
CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
SHIM = os.path.join(WORK, "host-lyra.cmd")
PROJ = "cli_probe_a"
REF = "local://cli_probe_a"
TEXT_SEG = "B4638F99-3F2B-40C5-A09C-420B225B901D"

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def agent(cmd, payload, extra=None, env=None, timeout=120):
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
        p = subprocess.run(argv, capture_output=True, encoding="utf-8", errors="replace", timeout=timeout, env=e)
        out, err, rc = p.stdout.strip(), p.stderr.strip(), p.returncode
    except subprocess.TimeoutExpired:
        out, err, rc = "", "TIMEOUT", -999
    os.unlink(path)
    return out, err, rc


def show(tag, t):
    out, err, rc = t
    print("\n### " + tag + "  (rc=%d)" % rc)
    print(out)
    if err:
        print("STDERR: " + err)
    return out


def find_text(scope="full"):
    out, err, rc = lyra(["draft", "extract", "--ref", REF, "--scope", scope], quiet=True)
    try:
        arr = json.loads(json.loads(out)["result"]["json_result"])
    except Exception:
        return None, out
    for n in arr:
        if n.get("type") == "text" or n.get("attributes", {}).get("meta_type") == "text":
            return n, out
    return None, out


print("=== P0 基线：定位文本片段 ===")
node, raw = find_text()
print(json.dumps(node, ensure_ascii=False, indent=1) if node else "(未找到 text 节点) raw=" + raw[:400])

print("\n=== P1 plan-patch（子系统桩）===")
plan_in = {"baseRevision": 0, "targetProjectId": PROJ, "runId": "local-run",
           "lyraDraftRef": REF,
           "operations": [{"op": "update_clip", "clipId": TEXT_SEG, "text": "补丁后XYZ"}],
           "lyraCommands": [{"subcommand": "edit",
                             "args": ["--update", "text=1;content=补丁后XYZ", "--target", "seg_id=" + TEXT_SEG]}]}
plan_out = show("plan-patch", agent("plan-patch", plan_in, extra=["--project-id", PROJ]))
artifact = json.loads(plan_out)["result"]
open(os.path.join(WORK, "artifact-plan-output.json"), "w", encoding="utf-8").write(
    json.dumps(artifact, ensure_ascii=False, indent=1))
print("-> plan-patch 输出的 lyraCommands = " + json.dumps(artifact["lyraCommands"], ensure_ascii=False))

print("\n=== P2 validate-patch（对 plan 输出）===")
show("validate(plan)", agent("validate-patch", artifact, extra=["--project-id", PROJ]))

print("\n=== P3 手工装配可执行 artifact（把 lyraCommands 改成真实文本改写）===")
real = dict(artifact)
real["lyraCommands"] = [{"subcommand": "edit",
                         "args": ["--update", "text=1;content=补丁后XYZ", "--target", "seg_id=" + TEXT_SEG]}]
open(os.path.join(WORK, "artifact-real.json"), "w", encoding="utf-8").write(
    json.dumps(real, ensure_ascii=False, indent=1))
show("validate(real)", agent("validate-patch", real, extra=["--project-id", PROJ]))

print("\n=== P4 apply-patch ===")
env = {"JY_AGENT_ALLOW_APPLY_PATCH": "1", "JIANYING_AGENT_LYRA_CLI": SHIM}
show("apply", agent("apply-patch", real, extra=["--project-id", PROJ], env=env))

print("\n=== P5 复核：重新 extract ===")
node2, raw2 = find_text()
print(json.dumps(node2, ensure_ascii=False, indent=1) if node2 else "(未找到) " + raw2[:400])
open(os.path.join(WORK, "query-content-after-apply.json"), "w", encoding="utf-8").write(raw2)

print("\n=== P6 幂等/重复应用同一 patch ===")
show("apply again", agent("apply-patch", real, extra=["--project-id", PROJ], env=env))

print("\n=== P7 空操作 patch（lyraCommands 为空）===")
empty = dict(real)
empty["lyraCommands"] = []
show("apply empty cmds", agent("apply-patch", empty, extra=["--project-id", PROJ], env=env))