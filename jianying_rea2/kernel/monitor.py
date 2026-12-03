#!/usr/bin/env python3
"""剪映运行时实时抓取器

监控四类事实并写入 JSONL：
  1. 窗口：类名 + 标题（界面切换即换类名，能看出你进了哪个页面）
  2. 进程：JianyingPro 各实例的 pid/工作集/线程/模块数 + 新出现的辅助进程
  3. 文件：User Data 下新修改的文件（草稿/缓存/配置/技能/素材）
  4. 网络：本地监听端口与远程连接数变化

用法：
  python monitor.py [--seconds 1800] [--interval 1.5] [--out monitor.jsonl]
"""
import argparse
import ctypes
import ctypes.wintypes as wt
import json
import os
import subprocess
import time

USER_DATA = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data"
SKIP_DIRS = {"Cache\\effect", "Cache\\CEF", "CEF", "Cache\\DynamicDownloader"}
SKIP_EXT = {".log", ".tmp"}

u32 = ctypes.windll.user32


def enum_windows():
    """返回剪映相关窗口 (pid, class, title)"""
    out = []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def cb(hwnd, lp):
        if not u32.IsWindowVisible(hwnd):
            return True
        buf = ctypes.create_unicode_buffer(300)
        u32.GetWindowTextW(hwnd, buf, 300)
        cls = ctypes.create_unicode_buffer(300)
        u32.GetClassNameW(hwnd, cls, 300)
        pid = wt.DWORD()
        u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        t = buf.value or ''
        c = cls.value or ''
        if '剪映' in t or 'QMLTYPE' in c or 'Jianying' in t:
            out.append({"pid": pid.value, "class": c, "title": t})
        return True

    u32.EnumWindows(cb, None)
    return out


def procs():
    """剪映进程快照"""
    out = []
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-Command",
             "Get-Process JianyingPro,JianyingProTray,vebun,lyra-cli,canvas-draft,VEFileVerify -ErrorAction SilentlyContinue | "
             "ForEach-Object { \"$($_.Id)|$($_.ProcessName)|$([int]($_.WorkingSet64/1MB))|$($_.Threads.Count)|$($_.Modules.Count)\" }"],
            capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=20)
        for line in (r.stdout or '').splitlines():
            p = line.strip().split('|')
            if len(p) >= 5 and p[0].isdigit():
                out.append({"pid": int(p[0]), "name": p[1], "ws_mb": int(p[2]),
                            "threads": int(p[3]), "modules": int(p[4])})
    except Exception:
        pass
    return out


def scan_files(since):
    """最近修改的文件（跳过重目录）"""
    found = []
    now = time.time()
    for dp, dn, fn in os.walk(USER_DATA):
        rel = os.path.relpath(dp, USER_DATA)
        if any(rel.startswith(s) for s in SKIP_DIRS):
            dn[:] = []
            continue
        for f in fn:
            if os.path.splitext(f)[1].lower() in SKIP_EXT:
                continue
            p = os.path.join(dp, f)
            try:
                st = os.stat(p)
            except Exception:
                continue
            if st.st_mtime > since and (now - st.st_mtime) < 600:
                found.append({"path": os.path.relpath(p, USER_DATA),
                              "kb": round(st.st_size / 1024, 1),
                              "mtime": time.strftime('%H:%M:%S', time.localtime(st.st_mtime))})
    found.sort(key=lambda x: x["mtime"], reverse=True)
    return found[:60]


def ports():
    """本地监听 + 连接数"""
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-Command",
                            "Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | "
                            "Where-Object { $_.OwningProcess -in (Get-Process JianyingPro).Id } | "
                            "ForEach-Object { $_.LocalPort }"],
                           capture_output=True, text=True, timeout=15)
        return sorted({int(x) for x in (r.stdout or '').split() if x.strip().isdigit()})
    except Exception:
        return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seconds", type=int, default=1800)
    ap.add_argument("--interval", type=float, default=1.5)
    ap.add_argument("--out", default=r"C:\AI Video Studio工程参考\jianying_rea2\monitor.jsonl")
    a = ap.parse_args()

    out = a.out
    start = time.time()
    since = start - 5
    prev_win = None
    prev_mods = {}
    n = 0
    with open(out, 'a', encoding='utf-8') as fh:
        while time.time() - start < a.seconds:
            loop_start = time.time()
            rec = {"t": time.strftime('%H:%M:%S'), "elapsed": round(loop_start - start, 1)}

            w = enum_windows()
            rec["windows"] = w
            sig = [(x["class"], x["title"]) for x in w]
            if sig != prev_win:
                rec["window_changed"] = True
                prev_win = sig

            ps = procs()
            rec["procs"] = ps
            # 新进程 / 模块数变化
            for p in ps:
                key = (p["name"], p["pid"])
                if key not in prev_mods:
                    rec.setdefault("new_proc", []).append(f'{p["name"]}#{p["pid"]}')
                elif prev_mods[key] != p["modules"]:
                    rec.setdefault("mod_delta", []).append(f'{p["name"]}#{p["pid"]}:{prev_mods[key]}->{p["modules"]}')
                prev_mods[key] = p["modules"]

            files = scan_files(since)
            if files:
                rec["files"] = files
                since = loop_start

            if n % 10 == 0:
                rec["ports"] = ports()

            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
            fh.flush()
            n += 1

            sleep = a.interval - (time.time() - loop_start)
            if sleep > 0:
                time.sleep(sleep)

    print(f"监控结束：{n} 条记录 -> {out}")


if __name__ == '__main__':
    main()