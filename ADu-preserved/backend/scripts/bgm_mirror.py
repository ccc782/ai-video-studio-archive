"""The music library's mirror on Cloudflare R2 (总负责 11-14: archive.org is slow or blocked in China; the songs live
beside the sound-effect pack, at media.openaicut.com).

    stage    every song of the catalog put in one folder by its SHA-256 (<sha>.<ext>): taken from a library that has
             already downloaded it (--cache, read only), else fetched from its own address; the mirror manifest
             (services/bgm_library_service/mirror.json, shipped with the app) written: original address → key, sha, size
    publish  each staged song put on R2 under --key-prefix (content-addressed: one already there is never overwritten),
             then checked at its public address. Without --execute it only checks the stage against the manifest.

Credentials only from the environment (never in the repository): R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY
R2_BUCKET. Publishing changes nothing on any server but R2, and nothing in Git.

    python scripts/bgm_mirror.py stage --catalog services/bgm_library_service/curated_catalog.json \\
        --cache "<app data>/bgm-library" --out <stage dir> --public-base https://media.openaicut.com/bgm/v1/
    python scripts/bgm_mirror.py publish --stage <stage dir> [--execute]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANIFEST = HERE.parent / "services" / "bgm_library_service" / "mirror.json"
SCHEMA = "adudir.bgm-mirror/1"
EXTS = (".mp3", ".ogg", ".m4a", ".wav", ".flac")
TYPES = {".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".flac": "audio/flac"}


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _ext(url: str) -> str:
    tail = url.split("?")[0].lower()
    return next((e for e in EXTS if tail.endswith(e)), ".mp3")


def looks_like_audio(head: bytes) -> bool:
    """An mp3 (ID3 or a frame's sync), Ogg, MP4/M4A, WAV or FLAC — not an error page."""
    return (head[:3] == b"ID3" or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0) or head[:4] in (b"OggS", b"RIFF", b"fLaC")
            or head[4:8] == b"ftyp")


def stage(catalog: Path, cache: Path | None, out: Path, public_base: str, manifest: Path = MANIFEST) -> dict:
    if not public_base.startswith("https://") or not public_base.endswith("/"):
        raise SystemExit("--public-base: https://…/ (ending in /)")
    entries = json.loads(catalog.read_text(encoding="utf-8"))["entries"]
    out.mkdir(parents=True, exist_ok=True)
    files: dict[str, dict] = {}
    fetched = reused = failed = 0
    for e in entries:
        url = str(e.get("remote_url") or "")
        if not url.startswith("https://") or url in files:
            continue
        ext = _ext(url)
        have = next((p for p in ((cache / f"{e['id']}{x}") for x in EXTS) if cache and p.is_file()), None) if cache else None
        tmp = out / f".{e['id']}{ext}.part"
        try:
            if have is not None and have.stat().st_size > 10_000 and looks_like_audio(have.read_bytes()[:12]):
                digest = _sha256(have)
                if (out / f"{digest}{ext}").is_file():   # staged before: not copied again
                    files[url] = {"key": f"{digest}{ext}", "sha256": digest, "bytes": (out / f"{digest}{ext}").stat().st_size}
                    reused += 1
                    continue
                shutil.copyfile(have, tmp)
                reused += 1
            else:
                req = urllib.request.Request(url, headers={"User-Agent": "ADuDir/1.0 (BGM mirror)"})
                with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as f:  # noqa: S310 — the catalog's https address
                    shutil.copyfileobj(resp, f)
                fetched += 1
            if tmp.stat().st_size <= 10_000 or not looks_like_audio(tmp.read_bytes()[:12]):
                raise ValueError("not audio")
        except Exception as exc:  # noqa: BLE001 — said, and the song keeps its own address
            failed += 1
            print(f"skip {e['id']}: {type(exc).__name__}: {exc}", file=sys.stderr)
            tmp.unlink(missing_ok=True)
            continue
        digest = _sha256(tmp)
        key = f"{digest}{ext}"
        tmp.replace(out / key)
        files[url] = {"key": key, "sha256": digest, "bytes": (out / key).stat().st_size}
    doc = {"schema": SCHEMA, "base": public_base, "files": dict(sorted(files.items()))}
    manifest.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return {"staged": len(files), "reused": reused, "fetched": fetched, "failed": failed, "bytes": sum(f["bytes"] for f in files.values()),
            "manifest": str(manifest)}


def publish(stage_dir: Path, key_prefix: str, execute: bool, manifest: Path = MANIFEST) -> dict:
    sys.path.insert(0, str(HERE))
    import publish_sfx_pack as r2  # SigV4 and the R2 request, shared with the sound-effect pack
    doc = json.loads(manifest.read_text(encoding="utf-8"))
    bad = [f["key"] for f in doc["files"].values() if not (stage_dir / f["key"]).is_file() or (stage_dir / f["key"]).stat().st_size != f["bytes"]]
    if bad:
        raise SystemExit(f"{len(bad)} staged songs do not match the manifest (first: {bad[0]}): stage again")
    if not execute:
        return {"verified": len(doc["files"]), "execute": False}
    missing = [k for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET") if not os.environ.get(k)]
    if missing:
        raise SystemExit(f"missing environment: {', '.join(missing)}")
    put = kept = 0
    for f in doc["files"].values():
        key, path = key_prefix + f["key"], stage_dir / f["key"]
        status, _ = r2._r2_request("HEAD", key, body=None, payload_sha=r2._EMPTY_SHA)
        if status == 200:
            kept += 1
        elif status == 404:
            status, _ = r2._r2_request("PUT", key, body=path, payload_sha=f["sha256"], content_type=TYPES.get(path.suffix, "application/octet-stream"))
            if status != 200:
                raise SystemExit(f"upload failed HTTP {status}: {key}")
            put += 1
        else:
            raise SystemExit(f"R2 HEAD failed HTTP {status}: {key}")
        req = urllib.request.Request(doc["base"] + f["key"], method="HEAD", headers={"User-Agent": "ADuDir/1.0 (BGM mirror)"})
        with urllib.request.urlopen(req, timeout=60) as resp:  # noqa: S310 — the mirror's own https address
            if int(resp.headers.get("Content-Length") or -1) != f["bytes"]:
                raise SystemExit(f"public size differs: {f['key']}")
    return {"uploaded": put, "already_there": kept, "checked": len(doc["files"])}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("stage")
    s.add_argument("--catalog", type=Path, required=True)
    s.add_argument("--cache", type=Path, default=None)
    s.add_argument("--out", type=Path, required=True)
    s.add_argument("--public-base", required=True)
    p = sub.add_parser("publish")
    p.add_argument("--stage", type=Path, required=True)
    p.add_argument("--key-prefix", default="bgm/v1/")
    p.add_argument("--execute", action="store_true")
    a = ap.parse_args(argv)
    got = stage(a.catalog, a.cache, a.out, a.public_base) if a.cmd == "stage" else publish(a.stage, a.key_prefix, a.execute)
    print(json.dumps(got, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
