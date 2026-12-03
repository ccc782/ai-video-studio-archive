"""Vendored copy of Evil0ctal/Douyin_TikTok_Download_API crawlers.

Source: https://github.com/Evil0ctal/Douyin_TikTok_Download_API
License: Apache-2.0 (see individual file headers)

The upstream code uses absolute imports like ``from crawlers.douyin.web...``.
We alias ourselves as the top-level ``crawlers`` module so those imports
resolve without patching each file.

Downloaded cookies must be injected at runtime via the bridge in
``services.video_ingest_service.evil0ctal_bridge`` (TokenManager default
Cookie in config.yaml is a stale sample and cannot be used as-is).
"""

from __future__ import annotations

import sys as _sys

_sys.modules.setdefault("crawlers", _sys.modules[__name__])
