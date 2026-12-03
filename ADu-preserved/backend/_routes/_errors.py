"""Typed HTTP error for route functions."""


class HTTPError(Exception):
    """Raised by route functions to signal an HTTP error response.

    ``extra`` carries optional structured context (e.g. ``remote_url`` for a
    download failure) that the frontend can use to offer targeted retry
    actions. The default exception handler merges it into the JSON body.
    """

    def __init__(
        self,
        status_code: int,
        detail: str,
        extra: dict[str, object] | None = None,
        *,
        quiet: bool = False,
    ) -> None:
        self.status_code = status_code
        self.detail = detail
        self.extra = extra or {}
        # ``quiet=True`` suppresses the WARNING log in logging_policy — use
        # for routine "resource not found by id" cases where the FE is
        # polling and a 404 is just normal state drift, not a server bug.
        self.quiet = quiet
        super().__init__(detail)
