#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""经 JianyingPro.exe(改名宿主) 调起 lyra-cli；输出强制 UTF-8 + 落盘"""
import json, os, subprocess, sys, tempfile

HOST = r"C:\AI Video Studio工程参考\jianying_rea\work_cli\hosttest\JianyingPro.exe"
LYRA = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\lyra-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(WORK, "lyra-calls.jsonl")

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def q(s):
    return '"' + s.replace('"', '\\"') + '"'


def lyra(args, timeout=180, extra_env=None, quiet=False):
    line = q(LYRA) + " " + " ".join(q(a) for a in args)
    fd, bat = tempfile.mkstemp(suffix=".bat", dir=WORK)
    os.close(fd)
    # bat 以 UTF-8 无 BOM 写入，配合 chcp 65001 才能正确传出中文参数
    with open(bat, "w", encoding="utf-8", newline="") as f:
        f.write("@echo off\r\nchcp 65001 >nul\r\n" + line + "\r\n")
    env = os.environ.copy()
    if extra_env:
        env.update(extra_env)
    try:
        p = subprocess.run([HOST, "/c", bat], capture_output=True, encoding="utf-8",
                           errors="replace", timeout=timeout, env=env)
        out, err, rc = p.stdout.strip(), p.stderr.strip(), p.returncode
    except subprocess.TimeoutExpired:
        out, err, rc = "", "TIMEOUT", -999
    finally:
        os.unlink(bat)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps({"args": args, "rc": rc, "stdout": out[:20000], "stderr": err[:2000]}, ensure_ascii=False) + "\n")
    if not quiet:
        print("$ lyra-cli " + " ".join(args))
        print("  rc=%d" % rc)
        print("  " + (out or "(no stdout)"))
        if err:
            print("  ERR " + err)
    return out, err, rc


if __name__ == "__main__":
    lyra(sys.argv[1:])