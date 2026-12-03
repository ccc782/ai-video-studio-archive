# -*- coding: utf-8 -*-
"""第二轮自测：配置读写、上传、一键全流程、静态资源。"""
import json, os, sys, time, uuid, urllib.request, urllib.error

BASE = "http://127.0.0.1:8771"


def call(path, data=None, method="GET"):
    body = None
    headers = {"User-Agent": "e2e2"}
    if data is not None:
        body = json.dumps(data, ensure_ascii=False).encode()
        headers["Content-Type"] = "application/json"
        method = "POST"
    req = urllib.request.Request(BASE + path, data=body, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode())


def raw(path):
    req = urllib.request.Request(BASE + path)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.headers.get("Content-Type"), r.read()


def wait(jid, timeout=900):
    t0 = time.time()
    last = 0
    while time.time() - t0 < timeout:
        j = call("/api/job/" + jid)
        if len(j["log"]) > last:
            for l in j["log"][last:].splitlines():
                if l.strip():
                    print("   ", l[:140])
            last = len(j["log"])
        if j["status"] != "running":
            return j
        time.sleep(1)
    raise SystemExit("timeout")


print("== 静态资源 ==")
for p in ("/", "/web/app.js", "/web/style.css"):
    st, ct, b = raw(p)
    print(f"  {p:16s} {st} {ct} {len(b)}B")

print("== 配置读写 ==")
cfg = call("/api/config")["config"]
print("  当前 provider:", cfg["provider"])
r = call("/api/config", {"provider": "ark", "keys": {"ark": "sk-test-1234567890abcdef"},
                         "models": {"ark": "doubao-seedance-1-0-pro-250528"},
                         "tts": {"rate": 1}})
print("  保存后 provider:", r["config"]["provider"], "key 打码:", r["config"]["keys"]["ark"])
# 打码值不该覆盖真 key
r = call("/api/config", {"keys": {"ark": "••••••••cdef"}})
print("  打码回写后仍保留:", r["config"]["keys"]["ark"])
t = call("/api/config/test", {"provider": "ark"})
print("  通道检测:", t)
call("/api/config", {"provider": "mock", "keys": {"ark": ""}})

print("== 上传素材 ==")
pid = call("/api/projects", {"name": "上传测试", "style": "电影感写实", "aspect": "16:9", "fps": 24})["id"]
png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
bnd = uuid.uuid4().hex
body = (f"--{bnd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"t.png\"\r\n"
        f"Content-Type: image/png\r\n\r\n").encode() + png + f"\r\n--{bnd}--\r\n".encode()
req = urllib.request.Request(BASE + f"/api/projects/{pid}/assets", data=body, method="POST",
                             headers={"Content-Type": f"multipart/form-data; boundary={bnd}"})
with urllib.request.urlopen(req, timeout=60) as r:
    up = json.loads(r.read().decode())
print("  上传结果:", up["assets"][0]["kind"], up["assets"][0]["name"])
print("  素材列表:", len(call(f"/api/projects/{pid}/assets")["assets"]), "个")

print("== 一键全流程（mock）==")
SCRIPT = """【内景 出租车 夜】
雨点砸在车窗上。
司机：去哪儿？
苏晴：随便开。
苏晴把头靠在玻璃上，霓虹在脸上流过。"""
j = call(f"/api/projects/{pid}/pipeline", {
    "script": SCRIPT, "profile": "广告快剪", "model": "seedance",
    "steps": ["breakdown", "compile", "tts", "generate", "render"],
    "provider": "mock", "height": 720, "fps": 24, "crf": 22,
    "burn_subtitles": True, "font": "Microsoft YaHei", "aspect": "16:9"})
res = wait(j["job_id"])
print("  状态:", res["status"])
out = (res.get("result") or {}).get("out")
print("  成片:", out)
print("  存在:", os.path.exists(out) if out else False,
      os.path.getsize(out) if out and os.path.exists(out) else "")

print("== 取消 / 错误路径 ==")
try:
    call(f"/api/projects/{pid}/generate", {"provider": "dashscope"})
    print("  预期应报错但没报")
except urllib.error.HTTPError as e:
    print("  无 Key 时返回:", e.code)

print("\nROUND2 OK")