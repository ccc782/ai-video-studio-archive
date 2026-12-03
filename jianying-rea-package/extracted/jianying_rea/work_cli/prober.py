#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""jianying-agent-cli draft 子命令契约探测器"""
import json, os, subprocess, sys, tempfile, time

CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(WORK, "probe.log")

def run(cmd, payload, extra=None, env_extra=None, timeout=60):
    """payload: dict/list/str; 写临时 json 文件后用 --input 传入"""
    fd, path = tempfile.mkstemp(suffix=".json", dir=WORK)
    os.close(fd)
    with open(path, "w", encoding="utf-8") as f:
        if isinstance(payload, str):
            f.write(payload)
        else:
            json.dump(payload, f, ensure_ascii=False)
    argv = [CLI, "draft", cmd, "--input", path]
    if extra:
        argv += extra
    env = os.environ.copy()
    env["JIANYING_AGENT_RUNTIME_TOKEN"] = "probe-token"
    if env_extra:
        env.update(env_extra)
    t0 = time.time()
    try:
        p = subprocess.run(argv, capture_output=True, encoding="utf-8", errors="replace", timeout=timeout, env=env)
        out, err, rc = p.stdout, p.stderr, p.returncode
    except subprocess.TimeoutExpired as e:
        out, err, rc = (e.stdout or ""), (e.stderr or "") + " TIMEOUT", -999
    dt = round(time.time() - t0, 2)
    rec = {"cmd": cmd, "argv": argv, "payload": payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False),
           "rc": rc, "stdout": out, "stderr": err, "sec": dt}
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return rec

def show(tag, rec):
    print("=" * 70)
    print("[" + tag + "] " + " ".join(rec["argv"][1:]))
    print("  IN : " + rec["payload"])
    print("  RC : %d  (%.2fs)" % (rec["rc"], rec["sec"]))
    print("  OUT: " + (rec["stdout"] or "").strip())
    if rec["stderr"].strip():
        print("  ERR: " + rec["stderr"].strip())
    return rec

if __name__ == "__main__":
    cases = json.load(open(os.path.join(WORK, "cases.json"), encoding="utf-8"))
    for c in cases:
        r = run(c["cmd"], c["payload"], c.get("extra"), c.get("env"))
        show(c["tag"], r)