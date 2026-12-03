"""Local metadata delivery ledger, separate from tasks and exported projects.

Project state stages observations atomically with native edits. Only after that
commit is final are they inserted here. Insert-before-prune and immutable IDs
make either crash window replayable. No token, private path or media is stored.
"""
from __future__ import annotations

from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Any, Iterator
import uuid

from services.template_library.contracts import AccumulationEvent, AccumulationReceipt, canonical_bytes


class MetadataOutbox:
    def __init__(self, path: Path):
        self.path = path
        if path.is_symlink():
            raise ValueError('template_outbox_path_invalid')
        path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS local_identity (id INTEGER PRIMARY KEY CHECK(id=1), installation TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS observations (
                    event_id TEXT PRIMARY KEY, scope TEXT, credential TEXT, project_key TEXT NOT NULL,
                    payload TEXT, receipt TEXT,
                    state TEXT NOT NULL CHECK(state IN ('queued','held','acknowledged','conflict')),
                    error TEXT, created_order INTEGER NOT NULL);
                CREATE INDEX IF NOT EXISTS observations_delivery ON observations(scope, state, created_order);
                CREATE TABLE IF NOT EXISTS verified_credentials (digest TEXT PRIMARY KEY, scope TEXT NOT NULL);
            ''')
            if 'credential' not in {row['name'] for row in db.execute('PRAGMA table_info(observations)')}:
                db.execute('ALTER TABLE observations ADD COLUMN credential TEXT')
            db.execute('INSERT OR IGNORE INTO local_identity VALUES (1, ?)', (uuid.uuid4().hex,))
            self.installation = db.execute('SELECT installation FROM local_identity WHERE id=1').fetchone()[0]

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        if self.path.is_symlink():
            raise ValueError('template_outbox_path_invalid')
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def stage(self, project_key: str, entries: list[tuple[dict[str, Any], str | None, str | None]]) -> None:
        normalized = [(AccumulationEvent.model_validate(payload), scope, credential) for payload, scope, credential in entries]
        with self.connection() as db:
            for event, scope, credential in normalized:
                payload = canonical_bytes(event.model_dump(mode='json')).decode()
                previous = db.execute('SELECT * FROM observations WHERE event_id=?', (event.event_id,)).fetchone()
                if previous:
                    # An imported copy must never promote held observations or
                    # change ownership; acknowledged IDs remain replay tombstones.
                    if previous['project_key'] != project_key:
                        continue
                    if (previous['scope'] != scope or previous['credential'] != credential
                            or (previous['payload'] is not None and previous['payload'] != payload)):
                        raise ValueError('template_outbox_identity_conflict')
                    continue
                db.execute('''INSERT INTO observations(event_id,scope,credential,project_key,payload,state,created_order)
                              VALUES (?,?,?,?,?,?,?)''',
                           (event.event_id, scope, credential, project_key, payload,
                            'queued' if scope and credential else 'held', event.observed_at_ms))

    def trust_credential(self, credential: str, scope: str) -> None:
        """Only called AFTER the exact in-memory token was verified by platform."""
        with self.connection() as db:
            previous = db.execute('SELECT scope FROM verified_credentials WHERE digest=?', (credential,)).fetchone()
            if previous is not None and previous['scope'] != scope:
                raise ValueError('template_credential_identity_conflict')
            db.execute('INSERT OR IGNORE INTO verified_credentials VALUES (?,?)', (credential, scope))

    def pending(self, scope: str, *, limit: int = 50, trusted_only: bool = True, since_ms: int = 0) -> list[dict[str, Any]]:
        """Queued rows of an account, oldest first; `since_ms`: none observed before it (the launch: launch.py)."""
        if not 1 <= limit <= 100:
            raise ValueError('template_batch_limit')
        with self.connection() as db:
            trust = '''AND EXISTS (SELECT 1 FROM verified_credentials v
                       WHERE v.digest=o.credential AND v.scope=o.scope)''' if trusted_only else ''
            return [dict(row) for row in db.execute(f'''SELECT o.* FROM observations o WHERE o.scope=? AND o.state='queued'
                             AND o.created_order>=? {trust} ORDER BY o.created_order, o.rowid LIMIT ?''',
                             (scope, since_ms, limit)).fetchall()]

    def acknowledge(self, scope: str, event: AccumulationEvent, receipt: AccumulationReceipt) -> None:
        if receipt.event_id != event.event_id:
            raise ValueError('template_receipt_mismatch')
        with self.connection() as db:
            db.execute('''UPDATE observations SET state='acknowledged',payload=NULL,receipt=?,error=NULL
                          WHERE event_id=? AND scope=? AND state='queued' AND payload=?''',
                       (canonical_bytes(receipt.model_dump(mode='json')).decode(), event.event_id, scope,
                        canonical_bytes(event.model_dump(mode='json')).decode()))

    def unconfirmed(self, event_id: str, *, conflict: bool = False) -> None:
        with self.connection() as db:
            db.execute("UPDATE observations SET error=?,state=? WHERE event_id=? AND state='queued'",
                       ('invalid_persisted_event' if conflict else 'delivery_unconfirmed',
                        'conflict' if conflict else 'queued', event_id))

    _UNVERIFIED = '''NOT EXISTS (SELECT 1 FROM verified_credentials v WHERE v.digest=o.credential AND v.scope=o.scope)'''

    def stranded(self, scope: str | None = None, *, current_credential: str | None = None) -> int:
        """Queued rows no batch can send: the token they were captured with was never verified, and it is not the
        current one (verified while still valid, it would have been). 11-09: 448 rows, 68 tokens, 09-23 to 10-02,
        captured while the platform did not answer and expired before it could."""
        with self.connection() as db:
            return db.execute(f'''SELECT COUNT(*) FROM observations o WHERE o.state='queued' AND {self._UNVERIFIED}
                AND (? IS NULL OR o.scope=?) AND (? IS NULL OR o.credential IS NOT ?)''',
                (scope, scope, current_credential, current_credential)).fetchone()[0]

    def status(self, project_key: str, *, current_credential: str | None = None) -> dict[str, Any]:
        with self.connection() as db:
            counts = {row['state']: row['count'] for row in db.execute(
                'SELECT state,COUNT(*) AS count FROM observations WHERE project_key=? GROUP BY state', (project_key,))}
            errors = db.execute('SELECT COUNT(*) FROM observations WHERE project_key=? AND error IS NOT NULL',
                                (project_key,)).fetchone()[0]
            awaiting = db.execute(f'''SELECT COUNT(*) FROM observations o WHERE project_key=? AND state='queued'
                AND {self._UNVERIFIED}''', (project_key,)).fetchone()[0]
            stranded = db.execute(f'''SELECT COUNT(*) FROM observations o WHERE project_key=? AND state='queued'
                AND {self._UNVERIFIED} AND (? IS NULL OR o.credential IS NOT ?)''',
                (project_key, current_credential, current_credential)).fetchone()[0]
        return {'queued': counts.get('queued', 0), 'held': counts.get('held', 0),
                'acknowledged': counts.get('acknowledged', 0), 'conflicts': counts.get('conflict', 0),
                'unconfirmed': errors, 'awaiting_identity': awaiting, 'stranded': stranded}
