"""GPT 图片生成 — 通过 ADuDir API 通路的 OpenAI 兼容接口。

上游提供 ``POST /api/v1/images/{generations,edits}`` 端点,调用形态与官方
OpenAI Images API 一致;默认模型为 ``gpt-image-2``。

完整的端点契约、配置 / 重试 / 错误码矩阵 / curl 速查见
``docs/CODEX_PROXY_IMAGE_GEN.md``。本文件只是实现细节。

Endpoints:
    POST {base_url}/images/generations  ← 纯文生图(无参考图)
    POST {base_url}/images/edits        ← 图生图(参考图 +/- mask)

Auth:
    Authorization: Bearer <api-key>     ← proxy 的 api-keys 列表里的一个

generations Body (JSON):
    {"model":"gpt-image-2","prompt":...,"size":"1024x1024"|...,"n":1,
     "response_format":"b64_json"}

edits Body (multipart/form-data):
    image[] = <file>               ← 1-N 张参考图，最多 16 张
    prompt  = <text>
    model   = gpt-image-2
    size    = 1024x1024 | 1024x1536 | 1536x1024
    n       = 1
    response_format = b64_json

Response (统一 OpenAI 形态):
    {"data": [{"b64_json": "..."}]}

ENV:
    CHATGPT_PROXY_BASE_URL  e.g. https://codex.adudir.com/api/v1
    CHATGPT_PROXY_API_KEY   e.g. adudir-prod-...
"""

from __future__ import annotations

from file_urls import local_path_from_file_url
import base64
import hashlib
import io
import logging
import re
import time
from pathlib import Path
from typing import Any, Callable, cast
from urllib.parse import urlparse

import requests

from services.chatgpt_proxy_url import normalize_chatgpt_proxy_base_url
from services._http_retry import request_with_retry
from services.home_http import home_http

logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gpt-image-2"
_TIMEOUT = (15, 180)
# Legacy callers retain their submission retry policy. Native production disables
# retries: a gateway error cannot establish whether generation already happened.
_MAX_RETRIES = 4
_RETRY_SLEEP = 2.0

# gpt-image-2 / gpt-image-1.5 接受的尺寸。任何其它请求会被映射到
# 最接近的方向 (横/竖/方)。1024 是最低档；不强求 2k 因为上游配额吃紧。
_ALLOWED_SIZES = ("1024x1024", "1024x1536", "1536x1024")
NATIVE_IMAGE_SIZES = {(1024, 1024), (1024, 1536), (1536, 1024),
                      (864, 1536), (1536, 864), (1152, 1536), (1536, 1152)}


class ChatGPTImageGenError(RuntimeError):
    """**终态**错误：auth (401/403) / 配额 (429) / 输入不合法 —
    立即向上抛，调用方需要用户介入（充值、改 prompt、重新登录）才能修复。
    重试这类错误无意义。"""

    def __init__(self, message: str, *, public_detail: str = ""):
        super().__init__(message)
        self.public_detail = public_detail



class ChatGPTImageGenUncertainError(RuntimeError):
    """Submission may have succeeded; reconcile before resubmitting or releasing a hold."""


class _RetryableUpstreamError(Exception):
    """**瞬时**错误：5xx HTTP / connection reset / read timeout / stream
    disconnected — 上游网络/网关抖动，本次失败但下次大概率成功。retry 循环
    通过 ``except Exception`` 分支接住，``ChatGPTImageGenError`` 不接。

    继承 ``Exception`` 而非 ``ChatGPTImageGenError`` 是关键 — 这样 retry
    循环里 ``except ChatGPTImageGenError: raise`` 不会误抓它（之前 502
    一次就放弃的 bug 根因）。"""


# HTTP 状态码分类。429（限流）虽然算 5xx 邻居，但立刻重试只会撞到同样的
# 限流，归到终态由调用方提示用户"配额耗尽"。408/425/5xx 都是上游瞬时问题。
def _is_retryable_status(status: int) -> bool:
    return status >= 500 or status in (408, 425)


class ChatGPTImageGenService:
    """ImageGenService 实现 — 走 ADuDir API 通路 → gpt-image-2."""

    def __init__(
        self,
        *,
        base_url: str | Callable[[], str],
        api_key: str | Callable[[], str],
        model: str = _DEFAULT_MODEL,
        post: Callable[..., requests.Response] | None = None,
    ) -> None:
        self._base_src: Callable[[], str] = (
            base_url if callable(base_url) else (lambda b=base_url: b)
        )
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._model = model
        # codex.adudir.com 先直连，连不上再走系统代理；别的地址照旧（services/home_http.py）
        self._post: Callable[..., requests.Response] = post or home_http().post

    def text_to_image(
        self,
        *,
        prompt: str,
        width: int = 1024,
        height: int = 1024,
        req_key: str = "",                # 兼容 Protocol，忽略
        model: str = "",
        reference_image_urls: list[str] | None = None,  # 有参考图时使用 edits
        save_dir: Path | None = None,
        filename_stem: str = "",
        strict_size: bool = False,
        retry_submission: bool = True,
        background: str | None = None,
    ) -> str:
        if not prompt.strip():
            raise ChatGPTImageGenError("cannot generate image from empty prompt")
        if background is not None and background not in ('opaque', 'transparent', 'auto'):
            raise ChatGPTImageGenError('图片背景模式无效；未提交生成。')
        if reference_image_urls is not None and len(reference_image_urls) > 16:
            raise ChatGPTImageGenError("GPT 图片服务最多接受 16 张参考图；请调整参考图后重新制作，未提交生成。")
        # Native production plans cannot silently inherit legacy size snapping.
        # Exact callers reject unsupported dimensions before keys or file IO.
        requested_size = f"{width}x{height}"
        if strict_size and (type(width) is not int or type(height) is not int or (width, height) not in NATIVE_IMAGE_SIZES):
            raise ChatGPTImageGenError("GPT 图片服务尚不支持计划中的精确尺寸；未调整画幅或提交生成。")
        base = normalize_chatgpt_proxy_base_url(self._base_src())
        if not base:
            raise ChatGPTImageGenError(
                "GPT 图片服务未配置：请设置 CHATGPT_PROXY_BASE_URL 或 admin platform-keys.chatgpt-proxy-base-url"
            )
        api_key = self._api_key_src()
        if not api_key:
            raise ChatGPTImageGenError(
                "GPT 图片服务 API key 缺失：请设置 CHATGPT_PROXY_API_KEY 或 admin platform-keys.chatgpt-proxy-api-key"
            )

        size = _snap_size(width, height)
        effective_model = model or self._model

        # ── 路径分发：带参考图走 /images/edits，纯文走 /images/generations ────
        # 之前一直只走 generations,多模态参考图被静默丢弃,角色一致性
        # 完全做不出来 — 现在按 reference_image_urls 是否非空自动切换。
        if reference_image_urls or background is not None or (strict_size and width != height):
            uri = self._call_edits(
                base=base, api_key=api_key,
                prompt=prompt, size=size, model=effective_model,
                reference_image_urls=reference_image_urls or [],
                save_dir=save_dir, filename_stem=filename_stem,
                retry_submission=retry_submission,
                canvas_size=(width, height) if strict_size or background is not None else None,
                background=background,
            )
        else:
            uri = self._call_generations(
                base=base, api_key=api_key,
                prompt=prompt, size=size, model=effective_model,
                save_dir=save_dir, filename_stem=filename_stem,
                retry_submission=retry_submission,
            )
        if strict_size:
            self._validate_result_aspect(uri, width, height)
        if background in ('opaque', 'transparent'):
            self._validate_result_background(uri, background)
        return uri

    @staticmethod
    def _validate_result_background(uri: str, background: str) -> None:
        from PIL import Image
        try:
            parsed = urlparse(uri)
            if parsed.scheme != 'file' or parsed.netloc:
                raise ValueError('Expected local image result')
            with Image.open(Path(local_path_from_file_url(uri))) as image:
                alpha = image.convert('RGBA').getchannel('A').getextrema()
            transparent = alpha[0] < 255
        except Exception as exc:
            raise ChatGPTImageGenUncertainError('图片已返回，但背景无法验证；原文件保留，未重新生成。') from exc
        if (background == 'transparent') != transparent:
            raise ChatGPTImageGenUncertainError('图片实际透明度与请求的背景模式不符；已保留原图，未抠图、填充背景或重新生成。')

    @staticmethod
    def _validate_result_aspect(uri: str, width: int, height: int) -> None:
        # Check the saved bytes outside the submission retry loop. Keep the
        # vendor result intact. Resolution differences are accepted; only a
        # changed aspect ratio is blocked (0.5% tolerance for pixel rounding).
        from PIL import Image
        try:
            parsed = urlparse(uri)
            if parsed.scheme != "file" or parsed.netloc:
                raise ValueError("Expected local image result")
            with Image.open(Path(local_path_from_file_url(uri))) as image:
                image.load()
                actual = image.size
        except Exception as exc:
            raise ChatGPTImageGenUncertainError(
                "图片服务已返回结果，但文件无法解码；已保留原文件，未重新生成。"
            ) from exc
        if abs(actual[0] * height - actual[1] * width) * 200 > actual[1] * width:
            raise ChatGPTImageGenUncertainError(
                f"图片服务返回画幅比例（{actual[0]}×{actual[1]}）与制作计划（{width}×{height}）不一致；"
                "已保留原图，未缩放或重新生成，请核实原任务。"
            )

    # ── /images/generations ────────────────────────────────────────────────
    def _call_generations(
        self, *,
        base: str, api_key: str,
        prompt: str, size: str, model: str,
        save_dir: Path | None, filename_stem: str,
        retry_submission: bool,
    ) -> str:
        url = f"{base}/images/generations"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        body = {
            "model": model,
            "prompt": prompt,
            "size": size,
            "n": 1,
            "response_format": "b64_json",
        }

        last_exc: Exception | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                logger.info(
                    "[ChatGPTImage] gen start model=%s size=%s chars=%d attempt=%d/%d",
                    model, size, len(prompt), attempt, _MAX_RETRIES,
                )
                resp = self._post(url, headers=headers, json=body, timeout=_TIMEOUT)
                self._raise_for_status(resp, "image-gen", api_key=api_key)
            except ChatGPTImageGenError:
                raise
            except Exception as exc:
                if not retry_submission:
                    raise ChatGPTImageGenUncertainError(
                        "图片生成提交结果不确定；未自动重提，请先核实原任务。"
                    ) from exc
                last_exc = exc
                logger.warning(
                    "[ChatGPTImage] gen attempt %d/%d failed: %s", attempt, _MAX_RETRIES, exc,
                )
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
            else:
                # A successful response ends submission retries. Decode/download/disk
                # failures must never purchase another generation implicitly.
                return self._store_response(resp, save_dir, filename_stem)
        raise ChatGPTImageGenError(
            f"ChatGPT image-gen failed after {_MAX_RETRIES} attempts: {last_exc}"
        ) from last_exc

    # ── /images/edits ──────────────────────────────────────────────────────
    def _call_edits(
        self, *,
        base: str, api_key: str,
        prompt: str, size: str, model: str,
        reference_image_urls: list[str],
        save_dir: Path | None, filename_stem: str,
        retry_submission: bool,
        canvas_size: tuple[int, int] | None = None,
        background: str | None = None,
    ) -> str:
        """图生图 — 参考图走 multipart/form-data 上传到 /images/edits。

        ``image[]`` 字段保留全部已校验的参考图，最多 16 张；不静默截断。
        Content-Type 不能手动写 — requests 会自动
        生成带 boundary 的 multipart 头,手动覆盖会让上游解不出 form。
        """
        url = f"{base}/images/edits"
        headers = {
            "Authorization": f"Bearer {api_key}",
            # Content-Type 故意省略 — requests 自动加 multipart boundary
        }
        # 重试复用同一份字节，保留参考图顺序和数量。
        loaded: list[tuple[str, bytes, str]] = []
        for i, src in enumerate(reference_image_urls):
            try:
                data, mime = _normalize_edit_reference(*_load_image(src))
            except Exception as exc:
                raise ChatGPTImageGenError(
                    f"参考图加载失败 ({src[:80]}): {exc}"
                ) from exc
            ext = "png" if "png" in mime else ("jpg" if "jpeg" in mime or "jpg" in mime else "png")
            loaded.append((f"ref{i}.{ext}", data, mime))
            if len(data) > 10 * 1024 * 1024:
                raise ChatGPTImageGenError("图片编辑的单张源图超过10MB；未提交生成。")
            # 排错关键日志:出现"角色没还原"时第一时间能看到每张 ref 的
            # 体积/类型 — 太小说明前端 resize 过狠,太大说明可能爆 4MB
            # 上限被 proxy reject。
            logger.info(
                "[ChatGPTImage] ref[%d] mime=%s bytes=%d (%.0f KB)",
                i, mime, len(data), len(data) / 1024,
            )

        if canvas_size is not None:
            from PIL import Image
            needs_canvas = not loaded
            if loaded:
                try:
                    with Image.open(io.BytesIO(loaded[0][1])) as first:
                        actual = first.size
                except Exception as exc:
                    raise ChatGPTImageGenError("参考图无法解码；未提交生成。") from exc
                needs_canvas = abs(actual[0] * canvas_size[1] - actual[1] * canvas_size[0]) * 200 > actual[1] * canvas_size[0]
            if needs_canvas:
                if len(loaded) >= 16:
                    raise ChatGPTImageGenError("参考图已达16张且首图画幅不符，无法再加入画幅底图；未提交生成。")
                canvas = io.BytesIO()
                Image.new('RGB', canvas_size, 'white').save(canvas, format='PNG')
                # The native author numbers references before transport adds a
                # canvas. Keep those labels aligned with the actual multipart
                # positions instead of asking the model to reconcile two indices.
                reference_count = len(loaded)
                prompt = re.sub(r'(参考图\s*|\breference(?:\s+image)?\s*#?\s*)([1-9]\d*)',
                    lambda match: match[1] + str(int(match[2]) + 1)
                    if int(match[2]) <= reference_count else match[0], prompt, flags=re.IGNORECASE)
                loaded.insert(0, ('layout-canvas.png', canvas.getvalue(), 'image/png'))
                prompt = ("The first input is a blank layout canvas: use its aspect ratio for the entire output, "
                          "and replace its blank contents completely with the requested scene. It is not a visual subject. "
                          "All numbered image references below use the actual input positions: "
                          "input 2 is the first original reference, input 3 is the second, and so on.\n\n" + prompt)

        form_data = {
            "model": model,
            "prompt": prompt,
            "size": size,
            "n": "1",
            "response_format": "b64_json",
            "output_format": "png",
        }
        if background is not None:
            form_data['background'] = background

        # Final transport evidence, after normalization/canvas insertion. No
        # credentials, data URLs, personal filenames or prompt content are logged.
        for ordinal, (filename, content, mime) in enumerate(loaded, 1):
            logger.info('[ChatGPTImage] input[%d] file=%s mime=%s bytes=%d sha256=%s',
                        ordinal, filename, mime, len(content), hashlib.sha256(content).hexdigest())

        last_exc: Exception | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                logger.info(
                    "[ChatGPTImage] edit start model=%s size=%s chars=%d refs=%d attempt=%d/%d",
                    model, size, len(prompt), len(loaded), attempt, _MAX_RETRIES,
                )
                # OpenAI 规范支持 image[] 数组字段(N>1 时)。requests 把同
                # field-name 重复 tuple 自动序列化为多 part — 等价 image[] 0..N。
                files = [("image[]", item) for item in loaded]
                resp = self._post(
                    url, headers=headers, files=files, data=form_data, timeout=_TIMEOUT,
                )
                self._raise_for_status(resp, "image-edit", api_key=api_key)
            except ChatGPTImageGenError:
                raise
            except Exception as exc:
                if not retry_submission:
                    raise ChatGPTImageGenUncertainError(
                        "图片生成提交结果不确定；未自动重提，请先核实原任务。"
                    ) from exc
                last_exc = exc
                logger.warning(
                    "[ChatGPTImage] edit attempt %d/%d failed: %s",
                    attempt, _MAX_RETRIES, exc,
                )
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
            else:
                # A successful response ends submission retries. Decode/download/disk
                # failures must never purchase another generation implicitly.
                return self._store_response(resp, save_dir, filename_stem)
        raise ChatGPTImageGenError(
            f"ChatGPT image-edit failed after {_MAX_RETRIES} attempts: {last_exc}"
        ) from last_exc

    @staticmethod
    def _store_response(resp: requests.Response, save_dir: Path | None, filename_stem: str) -> str:
        try:
            payload = cast(dict[str, Any], resp.json())
            image_bytes = _extract_b64_image(payload)
            return _save_to_local(image_bytes, save_dir, filename_stem).as_uri()
        except Exception as exc:
            raise ChatGPTImageGenUncertainError(
                "图片服务已返回成功，但结果读取或保存失败；未重新生成，请核实原结果。"
            ) from exc

    @staticmethod
    def _raise_for_status(resp: requests.Response, label: str, *, api_key: str = "") -> None:
        if resp.ok:
            return
        detail = _extract_error_detail(resp)
        public_detail = detail.replace(api_key, "[redacted]") if api_key else detail
        public_detail = re.sub(r"https?://\S+|[A-Za-z0-9_-]{24,}", "[redacted]", public_detail)
        public_detail = " ".join(public_detail.split())[:240]
        # 401/403 → 多半是 OAuth token 没了或者 Plus 配额耗尽 — 终态
        if resp.status_code in (401, 403):
            raise ChatGPTImageGenError(
                f"GPT 图片服务鉴权/配额失败 (HTTP {resp.status_code}): {detail}"
            )
        # 429 → 限流终态。立即重试也是 429，让调用方告知用户 5h/7d 窗口耗尽。
        if resp.status_code == 429:
            raise ChatGPTImageGenError(
                f"GPT 图片服务配额限流 (5h/7d 窗口已耗尽): {detail}"
            )
        # 5xx / 408 / 425 → 上游瞬时，让 retry 循环抓 — 抛 RetryableUpstreamError
        # 而非 ChatGPTImageGenError，否则会被 retry 的 `except ChatGPTImageGenError`
        # 立即透传（502 一次就放弃的根因）。
        if _is_retryable_status(resp.status_code):
            raise _RetryableUpstreamError(
                f"ChatGPT {label} HTTP {resp.status_code}: {detail}"
            )
        # 其它 4xx（400 参数错误等）= 终态客户端问题
        raise ChatGPTImageGenError(
            f"ChatGPT {label} HTTP {resp.status_code}: {detail}", public_detail=public_detail
        )


# ── helpers ───────────────────────────────────────────────────────────────


def _normalize_edit_reference(data: bytes, mime: str) -> tuple[bytes, str]:
    """Send the visible primary frame, preserving the imported original and ratio.

    Phone .jpg files can actually be MPOs containing HDR/depth companion frames.
    They render locally but are rejected by the image API as invalid image mode.
    """
    from PIL import Image, ImageOps
    with Image.open(io.BytesIO(data)) as source:
        if (source.format in {'PNG', 'JPEG', 'WEBP'} and source.mode in {'RGB', 'RGBA'}
                and getattr(source, 'n_frames', 1) == 1 and source.getexif().get(274, 1) == 1):
            return data, Image.MIME.get(source.format, mime)
        source.seek(0)
        visible = ImageOps.exif_transpose(source)
        output = io.BytesIO()
        if source.format in {'JPEG', 'MPO'}:
            visible.convert('RGB').save(output, format='JPEG', quality=95, optimize=True)
            return output.getvalue(), 'image/jpeg'
        visible.convert('RGBA' if 'A' in visible.getbands() or 'transparency' in visible.info else 'RGB').save(output, format='PNG')
        return output.getvalue(), 'image/png'


def _load_image(src: str) -> tuple[bytes, str]:
    """把任意形态的图片源读成 (bytes, mime)。

    支持:
      - data:image/...;base64,XXX     → 直接 b64 解
      - http(s)://...                  → requests.get 下载
      - file:///abs/path or 普通本地路径 → 直接读文件
    """
    # data URI
    if src.startswith("data:"):
        header, _, b64 = src.partition(",")
        if not b64:
            raise ChatGPTImageGenError(f"malformed data URI: {src[:80]}")
        # header 形如 "data:image/png;base64"
        mime = "image/png"
        try:
            after_data = header[len("data:"):]
            mime_part = after_data.split(";", 1)[0]
            if mime_part:
                mime = mime_part
        except Exception:
            pass
        return base64.b64decode(b64), mime

    # http(s) URL
    if src.startswith(("http://", "https://")):
        r = requests.get(src, timeout=30)
        if not r.ok:
            raise ChatGPTImageGenError(
                f"参考图下载 HTTP {r.status_code}: {src[:120]}"
            )
        mime = r.headers.get("Content-Type", "image/png").split(";")[0].strip() or "image/png"
        return r.content, mime

    # file:// 或本地路径
    if src.startswith("file://"):
        path = Path(local_path_from_file_url(src))
    else:
        path = Path(src)
    if not path.exists():
        raise ChatGPTImageGenError(f"参考图不存在: {path}")
    suffix = path.suffix.lower()
    mime = (
        "image/jpeg" if suffix in (".jpg", ".jpeg") else
        "image/webp" if suffix == ".webp" else
        "image/gif"  if suffix == ".gif" else
        "image/png"
    )
    return path.read_bytes(), mime


def _snap_size(width: int, height: int) -> str:
    """gpt-image-2 只接受三种尺寸 — 选与请求宽高比最接近的一个."""
    if width <= 0 or height <= 0:
        return "1024x1024"
    ratio = width / height
    # 阈值：~0.85 偏竖 → 1024x1536；~1.15 偏横 → 1536x1024；中间 → 方
    if ratio < 0.85:
        return "1024x1536"
    if ratio > 1.15:
        return "1536x1024"
    return "1024x1024"


def _extract_b64_image(payload: dict[str, Any]) -> bytes:
    data_raw = cast(list[dict[str, Any]], payload.get("data") or [])
    if not data_raw:
        raise ChatGPTImageGenError(f"ChatGPT response missing 'data': {payload!r}")
    first: dict[str, Any] = data_raw[0]
    b64 = first.get("b64_json")
    if isinstance(b64, str) and b64:
        return base64.b64decode(b64)
    # 极少数情况下 proxy 透传 url-only 响应；走一次下载兜底（瞬时 5xx/网络
    # 抖动重试，成功路径不变）。
    img_url = first.get("url")
    if isinstance(img_url, str) and img_url:
        r = request_with_retry(lambda: requests.get(img_url, timeout=30), label="chatgpt-img-url")
        if not r.ok:
            raise ChatGPTImageGenError(
                f"ChatGPT image url download HTTP {r.status_code}"
            )
        return r.content
    raise ChatGPTImageGenError(f"ChatGPT response had no b64_json or url: {first!r}")


def _extract_error_detail(resp: requests.Response) -> str:
    try:
        payload = cast(dict[str, Any], resp.json())
        err = payload.get("error")
        if isinstance(err, dict):
            err_dict = cast(dict[str, Any], err)
            msg = err_dict.get("message") or err_dict.get("type") or ""
            return str(msg)[:300]
        return str(payload)[:300]
    except Exception:
        pass
    return (resp.text or "")[:300]


def _save_to_local(
    data: bytes, save_dir: Path | None, filename_stem: str,
) -> Path:
    """与 ArkImageGenService / GeminiImageGenService 文件名约定一致."""
    if save_dir is not None:
        target_dir = save_dir
    else:
        from services.app_paths import app_data_root
        target_dir = app_data_root() / "images"
    target_dir.mkdir(parents=True, exist_ok=True)
    ts = int(time.time())
    safe_stem = filename_stem if filename_stem else f"chatgpt_{ts}"
    out = target_dir / f"{safe_stem}_{ts}.png"
    out.write_bytes(data)
    return out


__all__ = ["ChatGPTImageGenService", "ChatGPTImageGenError"]
