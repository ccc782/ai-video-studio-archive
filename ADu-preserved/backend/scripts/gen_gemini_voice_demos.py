"""Generate bundled 试听 demos for the **Gemini** dubbing voices.

火山音色用 gen_dubbing_voice_demos.py（走火山 V3）。Gemini 音色（Kore/Orus…）官方
没有公开 demo，且合成需要**账号登录态**（relay 用账号 JWT），所以这里**驱动正在运行
的 app 后端**（它已登录）来合成：对每个 Gemini 音色打 ``/api/popcut/dubbing/voice-
preview`` 拿 wav → ffmpeg 转 mp3，落两份：

  • ``frontend/public/voices/{voiceName}.mp3``                  —— 打包进 app 的内置 demo
  • ``frontend/public/voices/_server/{voiceName}__{ver}.mp3``   —— 版本戳命名，给服务器
    托管用（上传到 DUB_VOICE_DEMO_BASE_URL 指向的目录，实现「不发版更新音色」）

并更新 ``frontend/public/voices/_demo_versions.json``（{voiceName: 版本戳}），后端
``_voice_demo_exists`` 用它做版本门禁。版本戳 = 当前 Gemini TTS 模型 id。

用法（app 正在运行、已登录时）：
    uv run backend/scripts/gen_gemini_voice_demos.py
    # 或显式指定：--server http://127.0.0.1:PORT --token <ADUDIR_AUTH_TOKEN>

Google 升级 Gemini 音色后：改 GEMINI_TTS_MODEL → 重跑本脚本 → 新内置 demo + 新版本
戳 + 新服务器文件，提交 + 发版（或只上传 _server/ 到服务器即可不发版更新）。
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from popcut.dubbing.voice_catalog import VOICE_CATALOG, demo_version  # noqa: E402

VOICES_DIR = Path(__file__).resolve().parents[2] / "frontend" / "public" / "voices"
# 服务器上传暂存（版本戳命名）。放仓库外/gitignore，**不能进 public/**（否则会被打进 app 包，
# 与内置 demo 重复）。上传到 adudir.com:/var/www/adudir-com/voice-demos/ 即生效。
SERVER_DIR = Path(__file__).resolve().parents[2] / ".voice-demos-server"
MANIFEST = VOICES_DIR / "_demo_versions.json"
SAMPLE_LANG = "ru"  # Gemini 路由要求 lang ∈ {ru,ko}；音色样本是哪国语言无所谓，只听音色


def _auto_detect() -> tuple[str, str]:
    """从正在运行的 adudir_server.py 进程拿端口 + ADUDIR_AUTH_TOKEN。"""
    pid = subprocess.run(
        ["pgrep", "-f", "adudir_server.py"], capture_output=True, text=True,
    ).stdout.strip().split("\n")[0]
    if not pid:
        sys.exit("找不到正在运行的 app 后端（adudir_server.py）。请先启动 app，或用 --server/--token。")
    env = subprocess.run(["ps", "eww", pid], capture_output=True, text=True).stdout
    tok = next((w.split("=", 1)[1] for w in env.split() if w.startswith("ADUDIR_AUTH_TOKEN=")), "")
    port = ""
    lsof = subprocess.run(
        ["lsof", "-nP", "-iTCP", "-sTCP:LISTEN", "-a", "-p", pid],
        capture_output=True, text=True,
    ).stdout
    for line in lsof.splitlines():
        m = re.search(r"127\.0\.0\.1:(\d+)", line)
        if m:
            port = m.group(1)
            break
    if not (tok and port):
        sys.exit("无法从运行中的后端自动取端口/令牌；请用 --server/--token 显式指定。")
    return f"http://127.0.0.1:{port}", tok


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="")
    ap.add_argument("--token", default="")
    args = ap.parse_args()
    server, token = (args.server, args.token) if (args.server and args.token) else _auto_detect()

    gemini = [v for v in VOICE_CATALOG if v.provider == "gemini"]
    ver_raw = demo_version("gemini")
    ver = re.sub(r"[^A-Za-z0-9]+", "-", ver_raw)[:40]
    SERVER_DIR.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, str] = {
        "_comment": "试听 demo 版本戳（合成它的 TTS 模型 id）。后端 _voice_demo_exists "
                    "用它判断内置 demo 是否过期。Gemini 升级模型→重跑 gen_gemini_voice_demos.py。",
    }

    ok = 0
    for v in gemini:
        vt = v.voice_type
        url = f"{server}/api/popcut/dubbing/voice-preview?voice_type={vt}&lang={SAMPLE_LANG}&token={token}"
        try:
            with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310
                wav = r.read()
        except Exception as exc:  # noqa: BLE001
            print(f"✗ {vt}: {exc}")
            continue
        if len(wav) < 2000:
            print(f"✗ {vt}: 返回过小（{len(wav)}B），可能未登录")
            continue
        tmp = Path(f"/tmp/gemdemo_{vt}.wav")
        tmp.write_bytes(wav)
        bundled = VOICES_DIR / f"{vt}.mp3"
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp),
             "-codec:a", "libmp3lame", "-q:a", "4", str(bundled)],
            check=True,
        )
        # 版本戳命名的副本，给服务器托管用
        (SERVER_DIR / f"{vt}__{ver}.mp3").write_bytes(bundled.read_bytes())
        manifest[vt] = ver_raw
        ok += 1
        print(f"✓ {vt}  ({bundled.stat().st_size // 1024}K)")

    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\n完成 {ok}/{len(gemini)}。版本戳={ver_raw}")
    print(f"内置 demo: {VOICES_DIR}/<voice>.mp3")
    print(f"服务器文件（上传到 DUB_VOICE_DEMO_BASE_URL 目录）: {SERVER_DIR}/<voice>__{ver}.mp3")


if __name__ == "__main__":
    main()
