#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""枚举 draft_patch.operations[] 每个 op 允许的字段与类型"""
import json, os, subprocess, tempfile, sys

CLI = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
WORK = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(WORK, "enum-ops.json")

OPS = ["add_track", "remove_track", "update_track", "add_clip", "remove_clip", "update_clip",
       "move_clip", "trim_clip", "split_clip", "add_effect", "remove_effect", "update_effect",
       "add_transition", "remove_transition", "update_transition", "set_timeline_property"]

FIELDS = ["type", "trackId", "clipId", "materialId", "sourceTrackId", "targetTrackId", "effectId",
          "transitionId", "property", "text", "resourceUri", "startUs", "durationUs", "inUs",
          "outUs", "index", "trackIndex", "enabled", "value", "params", "properties", "metadata"]

PROBES = [("null", None), ("str", "S"), ("int", 1), ("negint", -1), ("bool", True), ("obj", {}), ("arr", [])]


def call(payload, timeout=30):
    fd, path = tempfile.mkstemp(suffix=".json", dir=WORK)
    os.close(fd)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    env = os.environ.copy()
    env["JIANYING_AGENT_RUNTIME_TOKEN"] = "probe-token"
    try:
        p = subprocess.run([CLI, "draft", "validate-patch", "--input", path], capture_output=True,
                           encoding="utf-8", errors="replace", timeout=timeout, env=env)
        out = p.stdout
    except subprocess.TimeoutExpired:
        out = ""
    os.unlink(path)
    try:
        return json.loads(out)
    except Exception:
        return {"raw": out}


def patch(ops):
    return {"type": "draft_patch", "schemaVersion": 1, "baseRevision": 0,
            "targetProjectId": "p1", "runId": "local-run", "operations": ops}


def main():
    result = {}
    for op in OPS:
        per = {}
        for f in FIELDS:
            row = {}
            for tag, val in PROBES:
                r = call(patch([{"op": op, f: val}]))
                row[tag] = {"ok": r.get("ok"), "code": r.get("code"), "msg": r.get("message")}
            per[f] = row
            # 精简：只保留有信息量的
            msgs = {v["msg"] for v in row.values()}
            verdict = "?"
            if all(v["ok"] for v in row.values()):
                verdict = "ALLOWED(any type / 未校验)"
            for v in row.values():
                m = v["msg"] or ""
                if "is not allowed" in m:
                    verdict = "DENIED"
                    break
                if "must be a string" in m:
                    verdict = "STRING"
                elif "must be a non-negative integer" in m:
                    verdict = "NON-NEG-INT"
                elif "must be a boolean" in m:
                    verdict = "BOOL"
                elif "must be an object" in m:
                    verdict = "OBJECT"
                elif "must not be null" in m:
                    verdict = "NOT-NULL(unknown type)"
                elif "must be an array" in m:
                    verdict = "ARRAY"
            per[f] = {"verdict": verdict, "probes": row}
        result[op] = per
        print("=== %s ===" % op)
        for f, v in per.items():
            if v["verdict"] != "DENIED":
                print("   %-16s %s" % (f, v["verdict"]))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    print("saved " + OUT)


if __name__ == "__main__":
    main()