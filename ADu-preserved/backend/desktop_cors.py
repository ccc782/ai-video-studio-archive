"""Trusted desktop launcher origin, independent of request input."""
from collections.abc import Sequence
from urllib.parse import urlsplit


def desktop_allowed_origins(defaults: Sequence[str], renderer_origin: str | None) -> list[str]:
    allowed = list(defaults)
    if not renderer_origin:
        return allowed
    if renderer_origin == "null":
        origin = "null"
    else:
        if renderer_origin != renderer_origin.strip() or any(c in renderer_origin for c in "\r\n\t"):
            return allowed
        try:
            parsed = urlsplit(renderer_origin)
            port = parsed.port
        except ValueError:
            return allowed
        if (parsed.scheme not in {"http", "https"} or parsed.hostname not in {"localhost", "127.0.0.1", "::1"}
                or parsed.username is not None or parsed.password is not None
                or parsed.path not in {"", "/"} or parsed.query or parsed.fragment):
            return allowed
        host = f"[{parsed.hostname}]" if parsed.hostname == "::1" else parsed.hostname
        origin = f"{parsed.scheme}://{host}"
        if port is not None and port != (443 if parsed.scheme == "https" else 80):
            origin += f":{port}"
    if origin not in allowed:
        allowed.append(origin)
    return allowed
