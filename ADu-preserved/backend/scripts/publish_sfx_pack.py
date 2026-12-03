"""把「全部音效」下载包发布到 Cloudflare R2，并把公开下载地址写回随安装包的 packs.json。

默认只校验（不上传）；加 --execute 才上传。只发布音效数据，不改服务器、不推 Git。
以 SHA256 命名、已存在则不覆盖（不可变对象）；上传后经公开地址 HEAD 核对大小。

凭据只从环境变量读取（不要写进仓库）：
  R2_ACCOUNT_ID  R2_ACCESS_KEY_ID  R2_SECRET_ACCESS_KEY  R2_BUCKET
公开地址：--public-base（R2 自定义域名，如 https://assets.example.com/sfx/v1/；国内访问不要用 r2.dev）

用法：
  python scripts/publish_sfx_pack.py --pack <sfx-full-*.zip> --manifest ../resources/sfx-library/packs.json \\
      --public-base https://<域名>/sfx/v1/ [--key-prefix sfx/v1/] [--execute]
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import hmac
import http.client
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

_EMPTY_SHA = hashlib.sha256(b"").hexdigest()


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _sign(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _signed_headers(method: str, host: str, path: str, payload_sha: str, access: str, secret: str) -> dict[str, str]:
    """AWS SigV4（R2：region=auto, service=s3）。只签 host / x-amz-content-sha256 / x-amz-date。"""
    now = dt.datetime.now(dt.UTC)
    amz_date, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    canonical = "\n".join([method, path, "", f"host:{host}\nx-amz-content-sha256:{payload_sha}\nx-amz-date:{amz_date}\n",
                           "host;x-amz-content-sha256;x-amz-date", payload_sha])
    scope = f"{day}/auto/s3/aws4_request"
    to_sign = "\n".join(["AWS4-HMAC-SHA256", amz_date, scope, hashlib.sha256(canonical.encode()).hexdigest()])
    k = _sign(_sign(_sign(_sign(("AWS4" + secret).encode(), day), "auto"), "s3"), "aws4_request")
    signature = hmac.new(k, to_sign.encode(), hashlib.sha256).hexdigest()
    return {
        "x-amz-date": amz_date, "x-amz-content-sha256": payload_sha,
        "Authorization": f"AWS4-HMAC-SHA256 Credential={access}/{scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature={signature}",
    }


def _r2_request(method: str, key: str, *, body: Path | None, payload_sha: str, content_type: str = "application/zip") -> tuple[int, dict[str, str]]:
    account, access = os.environ["R2_ACCOUNT_ID"], os.environ["R2_ACCESS_KEY_ID"]
    secret, bucket = os.environ["R2_SECRET_ACCESS_KEY"], os.environ["R2_BUCKET"]
    host = f"{account}.r2.cloudflarestorage.com"
    path = "/" + "/".join(urllib.parse.quote(part, safe="-_.~") for part in [bucket, *key.split("/")])
    headers = _signed_headers(method, host, path, payload_sha, access, secret)
    conn = http.client.HTTPSConnection(host, timeout=600)
    try:
        if body is None:
            conn.request(method, path, headers=headers)
        else:
            headers.update({"Content-Length": str(body.stat().st_size), "Content-Type": content_type,
                            "Cache-Control": "public, max-age=31536000, immutable"})
            with body.open("rb") as f:
                conn.request(method, path, body=f, headers=headers)
        resp = conn.getresponse()
        resp.read()
        return resp.status, {k.lower(): v for k, v in resp.getheaders()}
    finally:
        conn.close()


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pack", type=Path, required=True)
    ap.add_argument("--manifest", type=Path, required=True)
    ap.add_argument("--public-base", required=True)
    ap.add_argument("--key-prefix", default="sfx/v1/")
    ap.add_argument("--execute", action="store_true")
    a = ap.parse_args(argv)
    if not a.public_base.startswith("https://") or not a.public_base.endswith("/"):
        raise SystemExit("--public-base 必须是 https:// 开头、/ 结尾")
    manifest = json.loads(a.manifest.read_text(encoding="utf-8"))
    spec = manifest["packs"]["full"]
    digest = _sha256(a.pack)
    if a.pack.name != f"sfx-full-{digest}.zip" or digest != spec["sha256"] or a.pack.stat().st_size != spec["bytes"]:
        raise SystemExit("下载包与 packs.json 不一致（文件名/SHA256/大小），请先重跑 sfx_split_packs.py")
    key = a.key_prefix + a.pack.name
    url = a.public_base + a.pack.name
    print(json.dumps({"verified": True, "key": key, "url": url, "bytes": spec["bytes"], "execute": a.execute}, ensure_ascii=False))
    if not a.execute:
        return 0
    missing = [k for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET") if not os.environ.get(k)]
    if missing:
        raise SystemExit(f"缺少环境变量: {', '.join(missing)}")
    status, _ = _r2_request("HEAD", key, body=None, payload_sha=_EMPTY_SHA)
    if status == 200:
        print("R2 已有同名对象（内容寻址，不覆盖）")
    elif status == 404:
        status, _ = _r2_request("PUT", key, body=a.pack, payload_sha=digest)
        if status != 200:
            raise SystemExit(f"上传失败 HTTP {status}")
        print("已上传", key)
    else:
        raise SystemExit(f"查询 R2 对象失败 HTTP {status}")
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "ADuDir/1.0 (sfx publish)"})
    with urllib.request.urlopen(req, timeout=60) as resp:  # noqa: S310 — 固定 https 公开地址
        length = int(resp.headers.get("Content-Length") or -1)
    if length != spec["bytes"]:
        raise SystemExit(f"公开地址大小不符：{length} != {spec['bytes']}")
    spec["url"] = url
    a.manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print("公开地址核对通过，已写回", a.manifest)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
