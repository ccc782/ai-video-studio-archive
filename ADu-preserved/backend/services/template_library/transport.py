"""Desktop transport. A JWT payload is only an offline routing hint.

Every delivery batch first resolves the SAME token through the authenticated
platform identity endpoint. The server remains the sole ownership authority.
Tokens are kept in memory, never in the outbox; redirects are not followed.
"""
from __future__ import annotations

import base64
import json
import re
from urllib.parse import urlsplit
from typing import Any, cast

import httpx

from services.template_library.contracts import AccumulationEvent, AccumulationReceipt, DesktopIdentity, content_digest

_SUBJECT = re.compile(r'^user:[1-9][0-9]{0,18}$')


class TemplateTransportError(RuntimeError):
    """The platform did not confirm a request. `status` is its HTTP status (None: no answer: offline, timeout).

    Only the status is kept: never the body, a Location, or the credential. 401 / 403 say this token is not
    accepted; anything else (404 before the platform has the endpoint, 5xx, no answer) says the platform is not
    available now."""

    def __init__(self, status: int | None):
        super().__init__('template_transport_unconfirmed')
        self.status = status

    @property
    def rejected(self) -> bool:
        return self.status in (401, 403)


def normalize_base(base: str) -> str:
    base = base.rstrip('/')
    parts = urlsplit(base)
    if (parts.username or parts.password or parts.query or parts.fragment or not parts.hostname
            or (parts.scheme != 'https' and not (parts.scheme == 'http'
                and parts.hostname in {'localhost', '127.0.0.1', '::1'}))):
        raise ValueError('Template platform needs HTTPS (or loopback HTTP for tests)')
    return base


def scope_for(base: str, subject: str) -> str:
    if not _SUBJECT.fullmatch(subject):
        raise ValueError('Invalid desktop account subject')
    return content_digest({'authority': normalize_base(base), 'subject': subject})


def token_scope_hint(base: str, token: str | None) -> str | None:
    """Never use this unverified value as authorization or a network credential."""
    if not token or len(token) > 16384:
        return None
    try:
        parts = token.split('.')
        if len(parts) != 3:
            return None
        body = json.loads(base64.urlsafe_b64decode(parts[1] + '=' * (-len(parts[1]) % 4)))
        if not isinstance(body, dict) or body.get('token_type') != 'user_access':
            return None
        subject = cast(dict[str, Any], body).get('sub')
        return scope_for(base, subject) if isinstance(subject, str) else None
    except (ValueError, UnicodeError):
        return None


class DesktopTransport:
    def __init__(self, base: str, *, client: httpx.Client | None = None):
        self.base = normalize_base(base)
        self._owns_client = client is None
        self.client = client or httpx.Client(timeout=10, follow_redirects=False)

    def _json(self, method: str, path: str, token: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        # Stream with a fixed response limit; don't copy vendor error bodies,
        # Location URLs, or credentials into status/logs/exceptions.
        try:
            with self.client.stream(method, self.base + path,
                    headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/json'},
                    json=payload, follow_redirects=False) as response:
                if response.status_code != 200:
                    raise TemplateTransportError(response.status_code)
                body = bytearray()
                for chunk in response.iter_bytes():
                    body.extend(chunk)
                    if len(body) > 65536:
                        raise ValueError('template_response_limit')
            value = json.loads(body)
            if not isinstance(value, dict):
                raise ValueError('template_response_invalid')
            return cast(dict[str, Any], value)
        except httpx.HTTPError as exc:
            raise TemplateTransportError(None) from exc

    def verified_scope(self, token: str) -> str:
        result = DesktopIdentity.model_validate(self._json('GET', '/templates/identity', token))
        return scope_for(self.base, result.subject)

    def send(self, token: str, event: AccumulationEvent) -> AccumulationReceipt:
        return AccumulationReceipt.model_validate(self._json('POST', '/templates/accumulation', token,
                                                              event.model_dump(mode='json')))

    def close(self) -> None:
        if self._owns_client:
            self.client.close()
