"""Automatic desktop metadata synchronization; no generation or extraction IO."""
from __future__ import annotations

from copy import deepcopy
import hashlib
import sqlite3
import threading
import time
from typing import Any, Callable, TYPE_CHECKING, cast
import uuid

from services.template_library.contracts import AccumulationEvent, content_digest
from services.template_library.launch import launched_at_ms
from services.template_library.outbox import MetadataOutbox
from services.template_library.transport import DesktopTransport, TemplateTransportError, token_scope_hint


if TYPE_CHECKING:
    from services.director_production.workspace import DirectorWorkspace


def _observed_at(payload: object) -> int | None:
    """An event's observed_at_ms as staged in a project (None when it is not one)."""
    if not isinstance(payload, dict):
        return None
    value = cast(dict[str, Any], payload).get('observed_at_ms')
    return value if isinstance(value, int) else None


class TemplateSync:
    """Stages each project's observations in the ledger and sends the queued ones as their account.

    2026-11-09 (none had ever reached adudir.com): each token the desktop is given is verified as soon as it is seen
    (it is renewed hourly; a row is sent only if the token it was captured with was verified while valid, so
    verifying only when rows were waiting stranded every row captured while the platform did not answer); a
    platform that does not answer (404 before it has the endpoint, 5xx, offline) is asked again later and later,
    not every 30 s; a test profile (offline) never goes to the network at all; held rows are never sent.

    Nothing before the launch (launch.py; the person, 11-09: statistics count only after the official launch):
    until then a round does nothing at all (no project is read or bound, nothing is asked); after it, an observation
    made before it is dropped from its project, not staged, and a row made before it is never sent."""

    VERIFIED_TOKENS_KEPT = 32

    def __init__(self, outbox: MetadataOutbox, transport: DesktopTransport,
                 token: Callable[[], str | None], *, interval: float = 30, max_backoff: float = 1800,
                 offline: bool = False, clock: Callable[[], float] = time.monotonic,
                 launched_at: Callable[[], int | None] = launched_at_ms):
        self.outbox, self.transport, self.token = outbox, transport, token
        self.launched_at = launched_at
        self.interval, self.max_backoff, self.offline, self.clock = interval, max_backoff, offline, clock
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._thread: threading.Thread | None = None
        self._tick_lock = threading.Lock()
        self.last_error: str | None = None
        # token digest → the scope the platform confirmed for it; never the token itself
        self._verified: dict[str, str] = {}
        self._backoff = 0.0
        self._retry_at = 0.0
        self._backoff_credential: str | None = None
        self.platform: str = 'offline' if offline else 'unknown'

    def scope(self) -> str | None:
        return token_scope_hint(self.transport.base, self.token())

    def capture_identity(self) -> tuple[str | None, str | None]:
        token = self.token()
        scope = token_scope_hint(self.transport.base, token)
        return (scope, hashlib.sha256(token.encode()).hexdigest()) if scope and token else (None, None)

    def project_key(self, workspace: DirectorWorkspace, project_id: str) -> str:
        return content_digest({'root': str(workspace.projects_root), 'project': project_id})

    def prepare(self, workspace: DirectorWorkspace, project_id: str, state: dict[str, Any]) -> None:
        """Imported/legacy events are retained but cannot acquire a new owner."""
        from services.director_production.template_accumulation import KEY
        binding = {'installation': self.outbox.installation, 'project_key': self.project_key(workspace, project_id)}
        old = state.get(KEY) or {}
        if old.get('local_binding') == binding:
            return
        pending = deepcopy(old.get('pending', {}))
        box = {'version': 2, 'local_binding': binding, 'source_work_id': uuid.uuid4().hex,
               'sequence': 0, 'observations': {}, 'pending': pending,
               'pending_scopes': {identity: None for identity in pending},
               'pending_credentials': {identity: None for identity in pending}, 'acknowledged': 0}
        # A task already present before collection was enabled / an archive was
        # restored has no trustworthy launch provenance on this installation.
        for stream, key, identity in [('task', 'agent', 'operation_id'), ('build', 'build_request', 'id')]:
            current = state.get(key) or {}
            if isinstance(current.get(identity), str):
                box.setdefault('actor_affinity', {})[stream] = {
                    'identity': content_digest(current[identity]), 'scope': None}
        state[KEY] = box
        if old:
            # Establish a held baseline before the next user's save. Existing
            # edits/inputs/results in an archive are not new contributions by
            # whoever happens to open it on this installation.
            from services.director_production.template_accumulation import observe_state
            observe_state(state)

    def committed(self, workspace: DirectorWorkspace, project_id: str, state: dict[str, Any]) -> None:
        """Caller holds the project lock, AFTER edit journal removal.

        No network here. Failed local staging leaves the original durable
        project events intact and must not turn a successful edit into a retry.
        """
        from services.director_production.template_accumulation import KEY
        from services.director_production.workspace import atomic_write, json_bytes
        old_binding = (state.get(KEY) or {}).get('local_binding')
        self.prepare(workspace, project_id, state)
        box = state[KEY]
        pending = box.get('pending', {})
        # observed before the launch: not counted (launch.py); dropped from the project, never staged
        launch = self.launched_at()
        early = [identity for identity, payload in pending.items()
                 if launch is None or (observed := _observed_at(payload)) is None or observed < launch]
        for identity in early:
            del pending[identity]
            box.get('pending_scopes', {}).pop(identity, None)
            box.get('pending_credentials', {}).pop(identity, None)
        if not pending and not early and old_binding == box.get('local_binding'):
            return
        try:
            if pending:
                self.outbox.stage(self.project_key(workspace, project_id), [
                    (payload, box.get('pending_scopes', {}).get(identity), box.get('pending_credentials', {}).get(identity))
                    for identity, payload in pending.items()])
                box['staged'] = box.get('staged', 0) + len(pending)
                box['pending'] = {}
                box['pending_scopes'] = {}
                box['pending_credentials'] = {}
            # The second atomic write only prunes observations already committed
            # to SQLite. A crash before it replays the same IDs, without loss.
            atomic_write(workspace.record_path(project_id), json_bytes(state))
            self.last_error = None
        except (OSError, ValueError, sqlite3.Error):
            self.last_error = 'local_staging_unconfirmed'

    def sweep(self, workspace: DirectorWorkspace) -> None:
        """Recover committed staging after a restart, even for unopened projects."""
        from services.director_production.workspace import DirectorWorkspaceError
        if not workspace.projects_root.is_dir():
            return
        for entry in workspace.projects_root.iterdir():
            if self._stop.is_set():
                break
            if entry.is_symlink() or not entry.is_dir() or entry.name.startswith('.'):
                continue
            try:
                if not workspace.record_path(entry.name).is_file():
                    continue
                with workspace.locked(entry.name):
                    state = workspace.state(entry.name)  # also recovers unfinished edits
                    self.committed(workspace, entry.name, state)
            except (DirectorWorkspaceError, OSError, ValueError, sqlite3.Error):
                self.last_error = 'project_staging_unconfirmed'

    def wake(self) -> None:
        """A new token was given (auth/set-user-token): verify it now, not at the next round."""
        self._wake.set()

    def _unavailable(self, credential: str) -> None:
        """The platform did not answer: ask again after 30 s, 60 s, … up to `max_backoff` (a new token: at once)."""
        self._backoff = self.interval if self._backoff <= 0 else min(self.max_backoff, self._backoff * 2)
        self._retry_at = self.clock() + self._backoff
        self._backoff_credential = credential
        self.platform, self.last_error = 'unavailable', 'platform_unavailable'

    def _available(self) -> None:
        self._backoff, self._retry_at, self._backoff_credential = 0.0, 0.0, None
        self.platform = 'available'

    def _verify(self, token: str, scope: str, credential: str) -> bool:
        """Verify this token once, while it is valid, whether or not rows are waiting: its rows can then be sent
        later, after it has expired. The identity endpoint checks its signature, expiry and ban; the token's own
        claim (the scope hint) is never trusted alone. Only a confirmation is kept: a token refused (401 / 403) or
        confirmed as another account is asked again next round, as before; a platform that does not answer is
        asked again later and later (_unavailable)."""
        if self._verified.get(credential) == scope:
            return True
        try:
            confirmed: str | None = self.transport.verified_scope(token)
        except TemplateTransportError as exc:
            if not exc.rejected:
                self._unavailable(credential)
                return False
            confirmed = None
        self._available()
        if confirmed != scope:
            self.last_error = 'identity_unconfirmed'
            return False
        self.outbox.trust_credential(credential, scope)
        self._verified[credential] = scope
        while len(self._verified) > self.VERIFIED_TOKENS_KEPT:
            self._verified.pop(next(iter(self._verified)))
        return True

    def tick(self, workspace: DirectorWorkspace, *, limit: int = 50) -> int:
        """Capture one immutable credential snapshot for identity AND every POST."""
        if not self._tick_lock.acquire(blocking=False):
            return 0
        sent = 0
        try:
            launch = self.launched_at()
            if launch is None:
                return 0                           # not launched: no project read or bound, nothing asked
            self.sweep(workspace)
            if self.offline:
                return 0                           # a test profile: never the network
            token = self.token()
            scope = token_scope_hint(self.transport.base, token)
            if not scope or not token or self._stop.is_set():
                return 0
            credential = hashlib.sha256(token.encode()).hexdigest()
            if self._retry_at and credential != self._backoff_credential:
                self._backoff, self._retry_at = 0.0, 0.0   # a new token is asked at once, from the first step
            if self._retry_at and self.clock() < self._retry_at:
                return 0
            if not self._verify(token, scope, credential):
                return 0
            # A forged hint cannot be laundered by logging in later with a real
            # token for the same subject. Its exact capture credential must
            # have been verified, either now or during an earlier online batch.
            queued = self.outbox.pending(scope, limit=limit, since_ms=launch)
            for item in queued:
                if self._stop.is_set() or self.token() != token:
                    break
                try:
                    event = AccumulationEvent.model_validate_json(item['payload'])
                except ValueError:
                    self.outbox.unconfirmed(item['event_id'], conflict=True)
                    continue
                try:
                    receipt = self.transport.send(token, event)
                    self.outbox.acknowledge(scope, event, receipt)
                    sent += 1
                except TemplateTransportError as exc:
                    self.outbox.unconfirmed(item['event_id'])
                    if exc.rejected:
                        self._verified.pop(credential, None)   # asked again with the next round's token
                        self.last_error = 'delivery_unconfirmed'
                    else:
                        self._unavailable(credential)
                    break
                except (OSError, ValueError, RuntimeError):
                    self.outbox.unconfirmed(item['event_id'])
                    self.last_error = 'delivery_unconfirmed'
                    break
            return sent
        except (OSError, ValueError, RuntimeError, sqlite3.Error):
            self.last_error = 'sync_unconfirmed'
            return sent
        finally:
            self._tick_lock.release()

    def platform_status(self) -> dict[str, Any]:
        """Whether the platform answers (平台暂不可用 while it does not, and when it is asked again)."""
        state: dict[str, Any] = {'platform': self.platform}
        if self.platform == 'unavailable':
            state['platform_label'] = '平台暂不可用'
            state['retry_in_s'] = max(0, round(self._retry_at - self.clock()))
        elif self.platform == 'offline':
            state['platform_label'] = '测试实例：不发送'
        return state

    def status(self, workspace: DirectorWorkspace, project_id: str) -> dict[str, Any]:
        token = self.token()
        current = hashlib.sha256(token.encode()).hexdigest() if token else None
        try:
            return {**self.outbox.status(self.project_key(workspace, project_id), current_credential=current),
                    **self.platform_status(), 'last_error': self.last_error}
        except (OSError, ValueError, sqlite3.Error):
            return {'delivery': 'local_only', 'last_error': 'local_store_unavailable'}

    def start(self, workspace: DirectorWorkspace) -> None:
        if self._thread is not None:
            return
        def run() -> None:
            while not self._stop.is_set():
                self.tick(workspace)
                self._wake.wait(self.interval)
                self._wake.clear()
        self._thread = threading.Thread(target=run, name='template-metadata-sync', daemon=True)
        self._thread.start()

    def close(self) -> None:
        self._stop.set()
        self._wake.set()
        if self._thread is not None:
            self._thread.join(timeout=12)
        if self._thread is None or not self._thread.is_alive():
            self.transport.close()
