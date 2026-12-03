# -*- coding: utf-8 -*-
"""配音：调 Windows 自带 SAPI 合成 wav，零依赖、不联网。

走 System.Speech，所以不需要装任何 TTS 包；中文音色取决于系统装了哪些。
"""
import os, shutil, subprocess, wave, tempfile, re

PS_TMPL = r"""$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$txt = [IO.File]::ReadAllText('__TEXT__', [Text.Encoding]::UTF8)
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
__VOICE__
$s.Rate = __RATE__
$s.Volume = __VOL__
$s.SetOutputToWaveFile('__OUT__')
$s.Speak($txt)
$s.Dispose()
"""


def shell():
    for exe in ("powershell", "pwsh", "powershell.exe"):
        p = shutil.which(exe)
        if p:
            return p
    return None


def _q(p):
    return str(p).replace("'", "''")


def list_voices():
    sh = shell()
    if not sh:
        return []
    ps = ("Add-Type -AssemblyName System.Speech\n"
          "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer\n"
          "$s.GetInstalledVoices() | ForEach-Object { "
          "$_.VoiceInfo.Name + '|' + $_.VoiceInfo.Culture.Name + '|' + $_.VoiceInfo.Gender }\n")
    fd, path = tempfile.mkstemp(suffix=".ps1")
    os.close(fd)
    try:
        with open(path, "w", encoding="utf-8-sig") as f:
            f.write(ps)
        r = subprocess.run([sh, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path],
                           capture_output=True, text=True, timeout=60,
                           encoding="utf-8", errors="replace")
        out = []
        for line in (r.stdout or "").splitlines():
            parts = line.strip().split("|")
            if len(parts) == 3:
                out.append({"name": parts[0], "culture": parts[1], "gender": parts[2],
                            "zh": parts[1].lower().startswith("zh")})
        out.sort(key=lambda x: (not x["zh"], x["name"]))
        return out
    finally:
        try:
            os.remove(path)
        except OSError:
            pass


def synth(text, out_wav, voice="", rate=0, volume=100):
    """合成一句到 wav，返回秒数。"""
    sh = shell()
    if not sh:
        raise RuntimeError("找不到 PowerShell，无法调用系统语音")
    os.makedirs(os.path.dirname(out_wav) or ".", exist_ok=True)

    fd, txt = tempfile.mkstemp(suffix=".txt")
    os.close(fd)
    with open(txt, "w", encoding="utf-8") as f:
        f.write(text)

    ps = (PS_TMPL
          .replace("__TEXT__", _q(txt))
          .replace("__OUT__", _q(out_wav))
          .replace("__RATE__", str(int(rate)))
          .replace("__VOL__", str(int(volume)))
          .replace("__VOICE__", f"$s.SelectVoice('{_q(voice)}')" if voice else ""))

    fd2, ps1 = tempfile.mkstemp(suffix=".ps1")
    os.close(fd2)
    try:
        with open(ps1, "w", encoding="utf-8-sig") as f:
            f.write(ps)
        r = subprocess.run([sh, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1],
                           capture_output=True, text=True, timeout=180,
                           encoding="utf-8", errors="replace")
        if r.returncode != 0 or not os.path.isfile(out_wav):
            raise RuntimeError((r.stderr or r.stdout or "SAPI 合成失败").strip()[:400])
    finally:
        for p in (txt, ps1):
            try:
                os.remove(p)
            except OSError:
                pass
    return wave_duration(out_wav)


def wave_duration(path):
    try:
        with wave.open(path, "rb") as w:
            return w.getnframes() / float(w.getframerate() or 1)
    except Exception:
        return 0.0


NARRATION_MARKS = ("旁白", "画外音", "VO", "独白")


def pick_voice(cfg=None, prefer=None):
    """挑一个中文音色。"""
    if prefer:
        return prefer
    if cfg and cfg.get("tts", {}).get("voice"):
        return cfg["tts"]["voice"]
    vs = list_voices()
    for v in vs:
        if v["zh"]:
            return v["name"]
    return vs[0]["name"] if vs else ""


def vo_text(shot):
    """该镜要念什么。台词优先，动作镜不念。"""
    d = (shot.get("dialogue") or "").strip()
    if d:
        return d
    return ""


def synth_shots(shots, outdir, voice=None, rate=None, volume=None, cfg=None,
                fit_duration=True, on_log=None):
    """给每个有台词的镜头配音，写回 audio_path，按需拉伸镜头时长。"""
    cfg = cfg or {}
    voice = pick_voice(cfg, voice)
    rate = cfg.get("tts", {}).get("rate", 0) if rate is None else rate
    volume = cfg.get("tts", {}).get("volume", 100) if volume is None else volume
    os.makedirs(outdir, exist_ok=True)
    done, total = 0, 0
    for i, s in enumerate(shots):
        text = vo_text(s)
        if not text:
            continue
        total += 1
        out = os.path.join(outdir, f"vo_{s.get('idx', i+1):03d}.wav")
        try:
            dur = synth(text, out, voice, rate, volume)
        except Exception as e:
            if on_log:
                on_log(f"[配音失败] 镜{s.get('idx')}: {e}")
            continue
        if dur <= 0.05:
            continue
        s["audio_path"] = out
        if fit_duration:
            s["duration"] = round(max(1.0, min(20.0, dur + 0.35)) * 2) / 2
        done += 1
        if on_log:
            on_log(f"[配音] 镜{s.get('idx')} {dur:.2f}s  {text[:24]}")
    if on_log:
        on_log(f"[配音] 完成 {done}/{total}")
    return shots