#!/usr/bin/env python3
"""剪映素材批量下载器（走官方 lyra material download 接口）

用法：
  python mat_download.py --ids-file ids.txt --type effect --out-dir D:\\materials
  python mat_download.py --ids 7663713231067745598,7702818720111955262 --type effect --out-dir D:\\materials
  python mat_download.py --ids-file ids.txt --type auto --out-dir D:\\materials   # 先用 query 探类型

行为：
  · 顺序执行，每条之间有间隔（默认 2.5 秒），不开并发
  · 目标目录已存在该 resource_id 的直接跳过（断点续传）
  · 每条结果写进 <out-dir>\\_download_log.jsonl
  · 失败只记录不中断，最后打印汇总

说明：
  这是官方 CLI 的正常用法（一条一个资源）。批量只是把重复操作脚本化，
  不做并发轰炸、不做限流绕过、不碰签名。
"""
import argparse
import json
import os
import subprocess
import sys
import time

DEFAULT_SHIM = r"C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd"
TYPES = ("music", "sticker", "effect", "transition", "text_template", "sound", "photo", "video", "template", "filter")


def run(shim, args, timeout=180):
    try:
        r = subprocess.run([shim] + args, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=timeout)
        return r.stdout or ""
    except subprocess.TimeoutExpired:
        return '{"err_code":-9,"err_msg":"timeout"}'
    except Exception as e:
        return json.dumps({"err_code": -1, "err_msg": str(e)})


def parse(out):
    """取最后一行 JSON"""
    for line in reversed((out or "").strip().splitlines()):
        line = line.strip()
        if line.startswith("{"):
            try:
                return json.loads(line)
            except Exception:
                continue
    return {"err_code": -1, "err_msg": "no-json", "raw": (out or "")[:200]}


def query_type(shim, rid):
    j = parse(run(shim, ["material", "query", "--resource-id", rid]))
    items = (j.get("result") or {}).get("items") or []
    if items:
        return items[0].get("effect_type")
    return None


def already(out_dir, rid):
    p = os.path.join(out_dir, rid)
    return os.path.isdir(p) and any(os.scandir(p))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids-file")
    ap.add_argument("--ids")
    ap.add_argument("--type", default="effect",
                    help="素材类型；auto = 先 query 探类型")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--shim", default=DEFAULT_SHIM)
    ap.add_argument("--delay", type=float, default=2.5, help="每条之间间隔秒数")
    ap.add_argument("--limit", type=int, default=0, help="只处理前 N 条（0=全部）")
    args = ap.parse_args()

    ids = []
    if args.ids_file:
        with open(args.ids_file, encoding="utf-8") as f:
            ids += [x.strip() for x in f if x.strip()]
    if args.ids:
        ids += [x.strip() for x in args.ids.split(",") if x.strip()]
    if not ids:
        ap.error("需要 --ids-file 或 --ids")
    if args.limit:
        ids = ids[: args.limit]

    os.makedirs(args.out_dir, exist_ok=True)
    log_path = os.path.join(args.out_dir, "_download_log.jsonl")
    ok = skip = fail = 0
    t0 = time.time()

    for i, rid in enumerate(ids, 1):
        if already(args.out_dir, rid):
            skip += 1
            print(f"[{i}/{len(ids)}] {rid} 已存在，跳过")
            continue

        typ = args.type
        if typ == "auto":
            t = query_type(args.shim, rid)
            typ = t if isinstance(t, str) and t in TYPES else "effect"
            time.sleep(args.delay * 0.5)

        out = run(args.shim, ["material", "download", "--type", typ,
                              "--resource-id", rid, "--resource-dir", args.out_dir])
        j = parse(out)
        rec = {"resource_id": rid, "type": typ, "ts": time.strftime("%Y-%m-%d %H:%M:%S"),
               "err_code": j.get("err_code"), "err_msg": (j.get("err_msg") or "")[:120],
               "result": j.get("result")}
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")

        if j.get("err_code") == 0:
            ok += 1
            print(f"[{i}/{len(ids)}] {rid} OK ({typ})")
        else:
            fail += 1
            print(f"[{i}/{len(ids)}] {rid} FAIL {j.get('err_code')} {(j.get('err_msg') or '')[:60]}")

        if i < len(ids):
            time.sleep(args.delay)

    print(f"\n完成：成功 {ok} / 跳过 {skip} / 失败 {fail} / 共 {len(ids)}，"
          f"耗时 {time.time()-t0:.0f}s")
    print(f"日志：{log_path}")


if __name__ == "__main__":
    main()