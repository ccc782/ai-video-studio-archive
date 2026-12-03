"""组装内置音效库：测量结果 + 语义标注 + 许可元数据 → resources/sfx-library/。

输入来自 sfx_measure.py（可测量字段）与标注文件（语义字段，规范见
`/Volumes/2T 02/sfx-sources/_build/ANNOTATION_SPEC.md`，副本在 docs/SFX_BUNDLED_LIBRARY.md）。
只做本地文件处理：wav/aif 无损转 FLAC，ogg/flac 原样拷贝；不改动音频内容，
响度统一靠 `norm_gain_db` 在播放/混音时施加。

用法：
  python scripts/sfx_build_bundle.py --config sources.json --out ../resources/sfx-library
sources.json 是来源数组，每项：
  {"source": "kenney", "root": "<解压根>", "measures": "<m_*.jsonl>",
   "annotations": "<标注 JSON>", "mode": "family" | "sfxkit",
   "sfxkit_json": "<sfx-kit sounds.json，仅 mode=sfxkit>",
   "license": "CC0-1.0", "author": "Kenney", "source_url": "https://…"}
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

COARSE = ("impact", "whoosh", "ui", "foley", "ambient_short", "vocal", "tech", "magic", "transition")
# 统一响度：按强度把最响 150 ms 拉到目标值（与 sfx-kit 口径一致：中等≈−20.5 LUFS）
_TARGET_LUFS = {"soft": -25.0, "medium": -20.5, "hard": -17.0}
_SPEECH_PREFIX = "压在人声上"
CATALOG_VERSION = 2
_USED_IDS: set[str] = set()


def _slug(s: str) -> str:
    return re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()


def _family_key(stem: str, *, loose: bool = False) -> str:
    """去掉末尾变体编号。loose 额外去掉 ' (3)'、' 03' 这类带空格/括号的编号（新来源用）。"""
    pattern = r"([ _-]*\(?\d+\)?)$" if loose else r"([_-]?\d+)$"
    return re.sub(pattern, "", stem) or stem


def _family_of(rel: str, mode: str) -> str:
    """mode=pack：包名/组名（Kenney，保持已发布 id 稳定）；mode=dir：完整目录/组名（嵌套多包来源）。"""
    parts = rel.split("/")
    stem = Path(rel).stem
    if mode == "dir":
        return "/".join(parts[:-1] + [_family_key(stem, loose=True)])
    return f"{parts[0]}/{_family_key(stem)}"


_MAX_DURATION_SEC = 45.0     # 更长的录音不进内置库（环境长录音另作素材）
# 无损上限（秒）：来源可用 cfg["lossless_max_sec"] 覆盖；默认 0 = 全部 Opus 160k 控制安装包体积，
# 精选库（sfx-kit）配置成全无损。
_LOSSLESS_MAX_SEC = 0.0


def _norm_gain(lufs: float, intensity: str) -> float:
    g = _TARGET_LUFS.get(intensity, -20.5) - lufs
    return round(max(-12.0, min(12.0, g)), 1)


def _ok_under_speech(avoid_for: list[str], under_db: float | None) -> bool:
    """avoid_for 里出现「压在人声上：…」（含「改用更轻的」）都说明这一条本身不宜压人声。"""
    if under_db is None:
        return False
    return not any(a.startswith(_SPEECH_PREFIX) for a in avoid_for)


def _encode(src: Path, dst_dir: Path, entry_id: str, duration: float = 0.0, lossless_max_sec: float = _LOSSLESS_MAX_SEC) -> str:
    dst_dir.mkdir(parents=True, exist_ok=True)
    ext = src.suffix.lower()
    if ext in (".wav", ".aif", ".aiff", ".flac") and duration > lossless_max_sec:
        dst = dst_dir / f"{entry_id}.ogg"
        if not dst.exists():
            # Ogg Opus 160 kbps：Chromium/ffmpeg 原生支持，.ogg 扩展名让各处 mimetypes 识别为音频
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-c:a", "libopus", "-b:a", "160k", str(dst)], check=True)
    elif ext in (".wav", ".aif", ".aiff"):
        dst = dst_dir / f"{entry_id}.flac"
        if not dst.exists():
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-c:a", "flac", "-compression_level", "8", str(dst)], check=True)
    elif ext == ".opus":
        dst = dst_dir / f"{entry_id}.ogg"  # 只换容器扩展名，不重编码
        if not dst.exists():
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-c:a", "copy", str(dst)], check=True)
    else:
        dst = dst_dir / f"{entry_id}{ext}"
        if not dst.exists():
            shutil.copyfile(src, dst)
    return dst.name


def _common(m: dict[str, Any], src_cfg: dict[str, Any]) -> dict[str, Any]:
    return {
        "source": src_cfg["source"],
        "author": src_cfg.get("author", ""),
        # 逐条许可（如 Wikimedia：CC0 与公共领域混合）优先于来源默认值
        "license": (src_cfg.get("license_by_file") or {}).get(Path(m["file"]).name, src_cfg.get("license", "CC0-1.0")),
        "source_url": src_cfg.get("source_url", ""),
        "sha256": m["sha256"],
        "duration_sec": m["duration"],
        "channels": m["channels"],
        "timing": m["timing"],
        "level": {"lufs": m["lufs_max150"], "true_peak_dbtp": m["true_peak_dbtp"]},
        "brightness": m["brightness"],
        "tonal": m["tonal"],
    }


def build_family_source(cfg: dict[str, Any], out: Path) -> list[dict[str, Any]]:
    root = Path(cfg["root"])
    measures = [json.loads(line) for line in Path(cfg["measures"]).read_text(encoding="utf-8").splitlines() if line.strip()]
    if isinstance(cfg.get("license_by_file"), str):
        cfg = {**cfg, "license_by_file": json.loads(Path(cfg["license_by_file"]).read_text(encoding="utf-8"))}
    annots = {a["family"]: a for a in json.loads(Path(cfg["annotations"]).read_text(encoding="utf-8"))
              if not a.get("source") or a.get("source") == cfg.get("annotation_source", a.get("source"))}
    entries: list[dict[str, Any]] = []
    missing: set[str] = set()
    mode = cfg.get("family_mode", "pack")
    for m in measures:
        pack = m["file"].split("/")[0]
        stem = Path(m["file"]).stem
        fam = _family_of(m["file"], mode)
        if m["duration"] > _MAX_DURATION_SEC:
            continue
        a = annots.get(fam)
        if a is None:
            missing.add(fam)
            continue
        if a.get("exclude"):
            continue
        rel_noext = str(Path(m["file"]).with_suffix(""))
        entry_id = (f"{cfg['source']}-{_slug(rel_noext)}" if mode == "dir" else f"{cfg['source']}-{_slug(pack)}-{_slug(stem)}")[:150]
        if entry_id in _USED_IDS:  # 同名不同扩展名（x.mp3 / x.oga）：转码前就区分，避免共用输出文件
            entry_id = f"{entry_id}-{Path(m['file']).suffix.lstrip('.').lower() or 'x'}"
        _USED_IDS.add(entry_id)
        rule = (a.get("sync") or {}).get("at", "peak")
        sync_at = m["timing"].get(rule, m["timing"]["peak"])
        if rule == "audible_start":
            sync_at = m["timing"]["audible_start"]
        intensity = a.get("intensity", "medium")
        avoid = list(a.get("avoid_for", []))
        under = a.get("under_voiceover_db")
        e = {
            "id": entry_id,
            "file": f"audio/{cfg['source']}/" + _encode(root / m["file"], out / "audio" / cfg["source"], entry_id, m["duration"], float(cfg.get("lossless_max_sec", _LOSSLESS_MAX_SEC))),
            "title": a.get("name_zh", stem),
            "title_en": a.get("name_en", stem),
            "family": fam,
            "category": a["category"] if a.get("category") in COARSE else "foley",
            "subcategory": a.get("subcategory", ""),
            "description": a.get("description_zh", ""),
            "use_for": a.get("use_for", []),
            "avoid_for": avoid,
            "tags": a.get("tags", []),
            "style": a.get("style", ""),
            "mood": a.get("mood", []),
            "intensity": intensity,
            "sync": {"meets": (a.get("sync") or {}).get("meets", "instant"), "at": round(float(sync_at), 3)},
            "fits_seconds": a.get("fits_seconds"),
            "under_voiceover_db": under,
            "ok_under_speech": _ok_under_speech(avoid, under),
            "loopable": bool(a.get("loopable", False)),
            "pairs_with": a.get("pairs_with", []),
            "quality": a.get("quality", 3),
            "variant_note": (a.get("variant_notes") or {}).get(stem, ""),
            "norm_gain_db": _norm_gain(m["lufs_max150"], intensity),
            **_common(m, cfg),
        }
        entries.append(e)
    if missing:
        print(f"[{cfg['source']}] 缺标注的组 {len(missing)}: {sorted(missing)[:8]}…", file=sys.stderr)
    return entries


def build_sfxkit_source(cfg: dict[str, Any], out: Path) -> list[dict[str, Any]]:
    root = Path(cfg["root"])
    kit = {s["file"]: s for s in json.loads(Path(cfg["sfxkit_json"]).read_text(encoding="utf-8"))["sounds"]}
    zh = {z["id"]: z for z in json.loads(Path(cfg["annotations"]).read_text(encoding="utf-8"))}
    measures = {json.loads(line)["file"]: json.loads(line) for line in Path(cfg["measures"]).read_text(encoding="utf-8").splitlines() if line.strip()}
    entries: list[dict[str, Any]] = []
    for rel, s in kit.items():
        m = measures.get(rel)
        z = zh.get(s["id"])
        if m is None or z is None:
            print(f"[sfx-kit] 缺测量或中文标注: {s['id']}", file=sys.stderr)
            continue
        entry_id = f"sk-{s['id']}"
        avoid = z.get("avoid_for", [])
        under = s.get("under_voiceover_db")
        tier = (s.get("level") or {}).get("tier", "medium")
        intensity = "soft" if tier in ("soft", "subtle", "light") else "hard" if tier in ("hard", "strong", "big", "massive", "firm", "heavy") else "medium"
        e = {
            "id": entry_id,
            "file": f"audio/{cfg['source']}/" + _encode(root / rel, out / "audio" / cfg["source"], entry_id, m["duration"], float(cfg.get("lossless_max_sec", _LOSSLESS_MAX_SEC))),
            "title": z.get("name_zh", s["name"]),
            "title_en": s["name"],
            "family": f"sfx-kit/{s['category']}",
            "category": z["category"] if z.get("category") in COARSE else "foley",
            "subcategory": s["category"],
            "description": z.get("description_zh", ""),
            "use_for": z.get("use_for", []),
            "avoid_for": avoid,
            "tags": z.get("tags", s.get("tags", [])),
            "style": z.get("style", ""),
            "mood": z.get("mood", []),
            "intensity": intensity,
            "sync": {"meets": s["sync"]["meets"], "at": s["sync"]["at"], "how_en": s["sync"].get("how", "")},
            "fits_seconds": s.get("fits_seconds"),
            "under_voiceover_db": under,
            "ok_under_speech": _ok_under_speech(avoid, under),
            "loopable": False,
            "pairs_with": [p["category"] for p in s.get("pairs_with", [])],
            "pairs_how_en": {p["category"]: p["how"] for p in s.get("pairs_with", [])},
            "adapt_rate": (s.get("adapt") or {}).get("rate"),
            "quality": z.get("quality", 4),
            "variant_note": "",
            # sfx-kit 已在同一响度标尺上，强度差异是刻意的，不再归一
            "norm_gain_db": 0.0,
            **_common(m, cfg),
            "timing": s.get("timing", m["timing"]),
        }
        entries.append(e)
    return entries


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    cfgs = json.loads(a.config.read_text(encoding="utf-8"))
    a.out.mkdir(parents=True, exist_ok=True)
    entries: list[dict[str, Any]] = []
    for cfg in cfgs:
        built = build_sfxkit_source(cfg, a.out) if cfg.get("mode") == "sfxkit" else build_family_source(cfg, a.out)
        print(f"[{cfg['source']}] {len(built)} 条")
        entries += built
    # 内容去重：同一音频只留第一条
    seen: set[str] = set()
    uniq = []
    for e in entries:
        if e["sha256"] in seen:
            continue
        seen.add(e["sha256"])
        uniq.append(e)
    sources = sorted({(e["source"], e["license"], e["author"], e["source_url"]) for e in uniq})
    catalog = {
        "version": CATALOG_VERSION,
        "spec": "docs/SFX_BUNDLED_LIBRARY.md",
        "sources": [{"source": s, "license": lic, "author": au, "url": u} for s, lic, au, u in sources],
        "entries": uniq,
    }
    (a.out / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=1), encoding="utf-8")
    size = sum(p.stat().st_size for p in (a.out / "audio").rglob("*") if p.is_file())
    print(f"总计 {len(uniq)} 条（去重前 {len(entries)}），音频 {size / 1e6:.1f} MB -> {a.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
