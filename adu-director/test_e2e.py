# -*- coding: utf-8 -*-
"""端到端自测：起服务 → 建项目 → 拆镜 → 编译 → 配音 → mock出片 → 合成。"""
import json, os, sys, time, urllib.request, urllib.error

BASE = "http://127.0.0.1:8771"
SCRIPT = """【内景 老式茶馆 清晨】
木门被推开，风把门帘掀起一角。
林晚走进来，风衣下摆还带着外面的雨气。
林晚：你还是来了。
陈默没有回答，只是把一只粗陶茶杯推到她面前。
陈默：茶凉了。
【外景 老巷 日】
两人一前一后走出茶馆，巷子里积着雨水。
林晚：那年你也是这样，一句话不说就走。"""


def call(path, data=None, method="GET", raw=None):
    url = BASE + path
    body = None
    headers = {"User-Agent": "e2e"}
    if data is not None:
        body = json.dumps(data, ensure_ascii=False).encode()
        headers["Content-Type"] = "application/json"
        method = method if method != "GET" else "POST"
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, e.read().decode()[:500])
        raise


def wait(jid, label, timeout=600):
    t0 = time.time()
    last = 0
    while time.time() - t0 < timeout:
        j = call("/api/job/" + jid)
        if len(j["log"]) > last:
            for line in j["log"][last:].splitlines():
                if line.strip():
                    print("   ", line[:150])
            last = len(j["log"])
        if j["status"] != "running":
            print(f"  [{label}] {j['status']} in {time.time()-t0:.1f}s")
            return j
        time.sleep(1)
    raise SystemExit(f"{label} 超时")


def main():
    print("== 环境 ==")
    print("  ffmpeg:", call("/api/ffmpeg").get("version", "")[:60])
    v = call("/api/voices")
    zh = [x for x in v["voices"] if x["zh"]]
    print(f"  语音: {len(v['voices'])} 个, 中文 {len(zh)} 个 ->", (zh[0]["name"] if zh else "无"))

    print("== 建项目 ==")
    pid = call("/api/projects", {"name": "端到端测试", "style": "胶片复古", "aspect": "16:9", "fps": 24})["id"]
    print("  pid =", pid)

    print("== 拆镜 ==")
    d = call(f"/api/projects/{pid}/breakdown",
             {"script": SCRIPT, "profile": "叙事标准", "model": "seedance",
              "cast": "林晚：25岁女性，齐肩短发，米色风衣\n陈默：30岁男性，黑框眼镜，深灰毛衣"})
    shots = d["shots"]
    print(f"  {len(shots)} 镜")
    for s in shots:
        kind = "台词" if s["dialogue"] else "动作"
        print(f"   {s['idx']:02d} {s['size']:4s} {s['camera']:3s} {s['move']:4s} {s['duration']}s {kind}  "
              f"{(s['dialogue'] or s['action'])[:26]}")
    print("  样例prompt:", shots[0]["prompt"][:130])

    print("== 配音 ==")
    j = call(f"/api/projects/{pid}/tts", {"fit_duration": True})
    wait(j["job_id"], "tts")

    print("== 出片(mock) ==")
    j = call(f"/api/projects/{pid}/generate", {"provider": "mock", "height": 720, "fps": 24})
    wait(j["job_id"], "generate")

    print("== 合成 ==")
    j = call(f"/api/projects/{pid}/render",
             {"height": 720, "fps": 24, "crf": 20, "burn_subtitles": True,
              "font": "Microsoft YaHei", "aspect": "16:9"})
    res = wait(j["job_id"], "render")
    out = (res.get("result") or {}).get("out")
    print("  成片:", out, os.path.getsize(out) if out and os.path.exists(out) else "MISSING")

    print("== 导出 ==")
    for ext in ("srt", "ass", "txt", "md"):
        t = call(f"/api/projects/{pid}/{ext}")["text"]
        print(f"  {ext}: {len(t)} 字符")

    print("== 分镜最终状态 ==")
    final = call(f"/api/projects/{pid}")["shots"]
    for s in final:
        print(f"   {s['idx']:02d} dur={s['duration']:<5} vo={'✓' if s['audio_path'] else '·'} "
              f"vid={'✓' if s['video_path'] else '·'}")
    print("\nALL OK")


if __name__ == "__main__":
    main()