"""即梦 (Jimeng / Volcengine visual) image generation service."""

from __future__ import annotations

import hashlib
import hmac as hmac_module
import json
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests


class JimengImageGenService:
    """Calls Volcengine visual API (即梦) to generate images from text prompts."""

    _HOST = "visual.volcengineapi.com"
    _REGION = "cn-north-1"
    _SERVICE = "cv"
    _VERSION = "2022-08-31"
    _ACTION = "CVProcess"

    def __init__(self, access_key: str, secret_key: str) -> None:
        self._ak = access_key
        self._sk = secret_key

    # ------------------------------------------------------------------ #
    # Public interface                                                      #
    # ------------------------------------------------------------------ #

    def text_to_image(
        self,
        *,
        prompt: str,
        width: int = 512,
        height: int = 512,
        req_key: str = "high_aes_general_v20_L",
        model: str = "",
        reference_image_urls: list[str] | None = None,
        save_dir: Path | None = None,   # unused — this service returns a URL, not a local file
        filename_stem: str = "",         # unused
    ) -> str:
        """Generate an image. Returns a URL or data URI string."""
        body: dict[str, Any] = {
            "req_key": req_key,
            "prompt": prompt,
            "width": width,
            "height": height,
            "use_sr": False,
            "return_url": True,
            "logo_info": {"add_logo": False},
        }
        resp = self._signed_post(body)
        data: dict[str, Any] = resp.get("data") or {}
        urls: list[str] = data.get("image_urls") or []
        if urls:
            return urls[0]
        b64_list: list[str] = data.get("binary_data_base64") or []
        if b64_list:
            return f"data:image/jpeg;base64,{b64_list[0]}"
        raise RuntimeError(f"即梦 API returned no image: {resp}")

    # ------------------------------------------------------------------ #
    # Volcengine HMAC-SHA256 signing (compatible with AWS Sig V4 style)    #
    # ------------------------------------------------------------------ #

    def _signed_post(self, body: dict[str, Any]) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        date_stamp = now.strftime("%Y%m%d")
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")

        params = {"Action": self._ACTION, "Version": self._VERSION}
        canonical_qs = urllib.parse.urlencode(sorted(params.items()))

        payload_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")
        payload_hash = hashlib.sha256(payload_bytes).hexdigest()

        signed_headers = "content-type;host;x-content-sha256;x-date"
        canonical_headers = (
            f"content-type:application/json\n"
            f"host:{self._HOST}\n"
            f"x-content-sha256:{payload_hash}\n"
            f"x-date:{amz_date}\n"
        )
        canonical_request = "\n".join([
            "POST", "/", canonical_qs,
            canonical_headers, signed_headers, payload_hash,
        ])

        credential_scope = f"{date_stamp}/{self._REGION}/{self._SERVICE}/request"
        string_to_sign = "\n".join([
            "HMAC-SHA256", amz_date, credential_scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ])

        signing_key = self._get_signing_key(date_stamp)
        signature = hmac_module.new(
            signing_key, string_to_sign.encode("utf-8"), hashlib.sha256
        ).hexdigest()

        auth = (
            f"HMAC-SHA256 Credential={self._ak}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, Signature={signature}"
        )
        headers = {
            "Content-Type": "application/json",
            "Host": self._HOST,
            "X-Content-Sha256": payload_hash,
            "X-Date": amz_date,
            "Authorization": auth,
        }
        url = f"https://{self._HOST}/?{canonical_qs}"
        r = requests.post(url, headers=headers, data=payload_bytes, timeout=60)
        r.raise_for_status()
        result: dict[str, Any] = r.json()
        if result.get("code") != 10000:
            raise RuntimeError(
                f"即梦 API error: {result.get('message')} (code={result.get('code')})"
            )
        return result

    def _get_signing_key(self, date_stamp: str) -> bytes:
        def _h(key: bytes, msg: str) -> bytes:
            return hmac_module.new(key, msg.encode("utf-8"), hashlib.sha256).digest()

        k = _h(self._sk.encode("utf-8"), date_stamp)
        k = _h(k, self._REGION)
        k = _h(k, self._SERVICE)
        return _h(k, "request")
