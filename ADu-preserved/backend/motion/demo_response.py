"""Byte-range delivery of already verified, small viewing exports."""
import re

from fastapi.responses import Response
from services.motion_demo_service import DemoMedia


def demo_response(media: DemoMedia, *, range_header: str | None = None,
                  if_range: str | None = None, head: bool = False) -> Response:
    size = len(media.content)
    etag = f'"{media.sha256}"'
    headers = {"Accept-Ranges": "bytes", "ETag": etag, "Cache-Control": "private, no-store",
               "X-Content-Type-Options": "nosniff"}
    content, status = media.content, 200
    if range_header and (not if_range or if_range == etag):
        match = re.fullmatch(r"bytes=([0-9]{0,20})-([0-9]{0,20})", range_header)
        if not match or not any(match.groups()):
            return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{size}"})
        first, last = match.groups()
        if first:
            start, end = int(first), min(int(last), size - 1) if last else size - 1
        else:
            start, end = max(0, size - int(last)), size - 1
        if start > end or start >= size:
            return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{size}"})
        content, status = content[start:end + 1], 206
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    headers["Content-Length"] = str(len(content))
    return Response(b"" if head else content, status_code=status, media_type=media.media_type, headers=headers)
