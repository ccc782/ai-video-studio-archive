#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第三轮：apply-patch 全链路 + lyra-cli 真实调用形态捕获"""
import json, os, subprocess, tempfile, time

CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
LYRA = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\lyra-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))
FAKELOG = os.path.join(WORK, "fake-lyra.log")


def call(cmd, payload, extra=None, env=None, timeout=40):
    fd, path = tempfile.mkstemp(suffix=".json", dir=WORK)
    os.close(fd)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    e = os.environ.copy()
    e["JIANYING_AGENT_RUNTIME_TOKEN"] = "probe-token"
    if env:
        e.update(env)
    argv = [CLI, "draft", cmd, "--input", path] + (extra or [])
    t0 = time.time()
    try:
        p = subprocess.run(argv, capture_output=True, encoding="utf-8", errors="replace", timeout=timeout, env=e)
        out, err, rc = p.stdout.strip(), p.stderr.strip(), p.returncode
    except subprocess.TimeoutExpired as ex:
        out, err, rc = "", "TIMEOUT", -999
    os.unlink(path)
    return out, err, rc, round(time.time() - t0, 2)


def show(tag, r):
    out, err, rc, sec = r
    print("[%s] rc=%d %.2fs" % (tag, rc, sec))
    print("   " + (out or "(no stdout)"))
    if err:
        print("   ERR " + err)


def P(**kw):
    p = {"type": "draft_patch", "schemaVersion": 1, "baseRevision": 0,
         "targetProjectId": "p1", "runId": "local-run", "operations": []}
    p.update(kw)
    return p


CMD = [{"subcommand": "edit", "args": ["--params", "scope=summary"]}]
DREF = "local://custom_agent_test"

print("--- A1: 元数据不一致 targetProjectId vs --project-id")
show("mismatch proj", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                           extra=["--project-id", "OTHER"],
                           env={"JY_AGENT_ALLOW_APPLY_PATCH": "1"}))

print("\n--- A2: runId 不一致 (JY_AGENT_RUN_ID)")
show("mismatch run", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                          extra=["--project-id", "p1"],
                          env={"JY_AGENT_ALLOW_APPLY_PATCH": "1", "JY_AGENT_RUN_ID": "run-zzz"}))

print("\n--- A3: 假 lyra (cmd 脚本) 捕获真实 argv")
if os.path.exists(FAKELOG):
    os.unlink(FAKELOG)
show("fake cmd", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                      extra=["--project-id", "p1"],
                      env={"JY_AGENT_ALLOW_APPLY_PATCH": "1",
                           "JIANYING_AGENT_LYRA_CLI": os.path.join(WORK, "fake-lyra.cmd")}))
print("   fakelog: " + (open(FAKELOG, encoding="utf-8", errors="replace").read() if os.path.exists(FAKELOG) else "(none)"))

print("\n--- A4: 真 lyra-cli.exe (无宿主) 作为 lyra 运行时")
show("real lyra", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                       extra=["--project-id", "p1"],
                       env={"JY_AGENT_ALLOW_APPLY_PATCH": "1", "JIANYING_AGENT_LYRA_CLI": LYRA}))

print("\n--- A5: 真 lyra + REAL_LYRA_APPLY")
show("real+real", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                       extra=["--project-id", "p1"],
                       env={"JY_AGENT_ALLOW_APPLY_PATCH": "1", "JIANYING_AGENT_LYRA_CLI": LYRA,
                            "JY_AGENT_REAL_LYRA_APPLY": "1"}))

print("\n--- A6: REAL_LYRA_APPLY 但无 ALLOW（闸门先后）")
show("real only", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                       extra=["--project-id", "p1"],
                       env={"JIANYING_AGENT_LYRA_CLI": LYRA, "JY_AGENT_REAL_LYRA_APPLY": "1"}))

print("\n--- A7: --output 落盘")
op = os.path.join(WORK, "apply-out.json")
if os.path.exists(op):
    os.unlink(op)
show("output file", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                         extra=["--project-id", "p1", "--output", op],
                         env={"JY_AGENT_ALLOW_APPLY_PATCH": "1"}))
print("   file exists=%s content=%s" % (os.path.exists(op), open(op, encoding="utf-8").read() if os.path.exists(op) else ""))

print("\n--- A8: --output 目录不存在")
show("output bad dir", call("apply-patch", P(lyraDraftRef=DREF, lyraCommands=CMD),
                            extra=["--project-id", "p1", "--output", os.path.join(WORK, "nodir", "x.json")],
                            env={"JY_AGENT_ALLOW_APPLY_PATCH": "1"}))