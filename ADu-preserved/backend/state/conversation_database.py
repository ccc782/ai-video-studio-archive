"""Local conversation authority: snapshots, indexed messages and durable turns.

SQLite transactions are short; no connection or DB lock crosses a model/tool
call. Existing CreationSession IDs and ProductionRun IDs remain authoritative.
"""
from __future__ import annotations

import json
import sqlite3
import time
from contextlib import contextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Any, Iterator

from state.creation_session_state import (
    CreationSession, JsonCreationSessionStore, creation_session_from_dict,
    validate_creation_session_id,
)


class ConversationConflict(ValueError):
    """A request has already run, is in flight, or has a newer baseline."""


class ConversationDatabase:
    def __init__(self, path: Path, *, legacy_root: Path | None = None) -> None:
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        new_file = not path.exists()
        with self.connection() as db:
            if new_file:
                path.chmod(0o600)
            db.execute("PRAGMA journal_mode=WAL")
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version > 1:
                raise RuntimeError("conversation database is newer than this app")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS sessions (
                    id TEXT PRIMARY KEY, thread_id TEXT NOT NULL UNIQUE,
                    project_id TEXT, idempotency_key TEXT, revision INTEGER NOT NULL,
                    updated_at REAL NOT NULL, payload TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS sessions_recent ON sessions(updated_at DESC, id);
                CREATE INDEX IF NOT EXISTS sessions_project ON sessions(project_id);
                CREATE UNIQUE INDEX IF NOT EXISTS sessions_request ON sessions(idempotency_key)
                    WHERE idempotency_key IS NOT NULL;
                CREATE TABLE IF NOT EXISTS messages (
                    session_id TEXT NOT NULL REFERENCES sessions(id), id TEXT NOT NULL,
                    position INTEGER NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL,
                    payload TEXT NOT NULL, PRIMARY KEY(session_id, id)
                );
                CREATE INDEX IF NOT EXISTS messages_order ON messages(session_id, position);
                CREATE TABLE IF NOT EXISTS turns (
                    session_id TEXT NOT NULL REFERENCES sessions(id), operation_id TEXT NOT NULL,
                    purpose TEXT NOT NULL, model TEXT NOT NULL, provider TEXT NOT NULL,
                    status TEXT NOT NULL, base_revision INTEGER NOT NULL,
                    request TEXT NOT NULL, result TEXT, run_id TEXT,
                    created_at REAL NOT NULL, updated_at REAL NOT NULL,
                    PRIMARY KEY(session_id, operation_id)
                );
                CREATE UNIQUE INDEX IF NOT EXISTS one_active_turn ON turns(session_id)
                    WHERE status='running';
                CREATE TABLE IF NOT EXISTS turn_events (
                    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL, operation_id TEXT NOT NULL,
                    kind TEXT NOT NULL, payload TEXT NOT NULL, created_at REAL NOT NULL,
                    FOREIGN KEY(session_id, operation_id) REFERENCES turns(session_id, operation_id)
                );
                CREATE INDEX IF NOT EXISTS events_turn ON turn_events(session_id, operation_id, sequence);
                CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at REAL NOT NULL);
                PRAGMA user_version=1;
            """)
        if legacy_root is not None:
            self.import_legacy(legacy_root)

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA synchronous=FULL")
        try:
            with db:
                yield db
        finally:
            db.close()

    def get(self, session_id: str) -> CreationSession | None:
        validate_creation_session_id(session_id)
        with self.connection() as db:
            row = db.execute("SELECT payload FROM sessions WHERE id=?", (session_id,)).fetchone()
        return creation_session_from_dict(json.loads(row[0])) if row else None

    def _find(self, field: str, value: str) -> CreationSession | None:
        # field is only supplied by the two fixed entry points below.
        with self.connection() as db:
            row = db.execute(f"SELECT payload FROM sessions WHERE {field}=? ORDER BY updated_at DESC LIMIT 1", (value,)).fetchone()
        return creation_session_from_dict(json.loads(row[0])) if row else None

    def find_by_project(self, project_id: str) -> CreationSession | None:
        return self._find("project_id", project_id)

    def find_by_idempotency(self, key: str) -> CreationSession | None:
        return self._find("idempotency_key", key)

    def list_recent(self, limit: int = 50) -> list[CreationSession]:
        with self.connection() as db:
            rows = db.execute("SELECT payload FROM sessions ORDER BY updated_at DESC, id LIMIT ?", (max(0, min(limit, 200)),)).fetchall()
        return [creation_session_from_dict(json.loads(row[0])) for row in rows]

    def save(self, session: CreationSession) -> None:
        # Serialize and validate before taking the write lock.
        payload = json.dumps(asdict(session), ensure_ascii=False)
        creation_session_from_dict(json.loads(payload))
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            self._save(db, session, payload)

    @staticmethod
    def _save(db: sqlite3.Connection, session: CreationSession, payload: str) -> None:
        row = db.execute("SELECT revision,payload,thread_id FROM sessions WHERE id=?", (session.id,)).fetchone()
        if row and row["payload"] == payload:
            return
        if row and row["thread_id"] != session.thread_id:
            raise ConversationConflict("conversation thread identity cannot change")
        if row and session.revision <= row["revision"]:
            raise ConversationConflict("conversation has a newer revision; reload before writing")
        project = session.bound_project_id or (session.launch.project_id if session.launch else None)
        db.execute("""INSERT INTO sessions VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
            project_id=excluded.project_id, idempotency_key=excluded.idempotency_key,
            revision=excluded.revision, updated_at=excluded.updated_at, payload=excluded.payload""",
            (session.id, session.thread_id, project, session.idempotency_key, session.revision, session.updated_at, payload))
        db.execute("DELETE FROM messages WHERE session_id=?", (session.id,))
        db.executemany("INSERT INTO messages VALUES(?,?,?,?,?,?)", [
            (session.id, m.id, index, m.role, m.text, json.dumps(asdict(m), ensure_ascii=False))
            for index, m in enumerate(session.messages)
        ])

    def import_legacy(self, root: Path) -> None:
        marker = "json-sessions-v1:" + str(root.resolve())
        # Read every legacy session, including ones outside the old 200-row cache.
        store = JsonCreationSessionStore(root)
        with self.connection() as db:
            if db.execute("SELECT 1 FROM migrations WHERE name=?", (marker,)).fetchone():
                return
        sessions = [session for path in sorted(root.glob("cs_*.json"))
                    if (session := store.get(path.stem)) is not None]
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT 1 FROM migrations WHERE name=?", (marker,)).fetchone():
                return
            for session in sessions:
                if not db.execute("SELECT 1 FROM sessions WHERE id=?", (session.id,)).fetchone():
                    self._save(db, session, json.dumps(asdict(session), ensure_ascii=False))
            db.execute("INSERT INTO migrations VALUES(?,?)", (marker, time.time()))

    def begin_turn(self, session_id: str, operation_id: str, *, purpose: str,
                   model: str, provider: str, request: dict[str, Any]) -> dict[str, Any]:
        encoded = json.dumps(request, ensure_ascii=False, sort_keys=True)
        now = time.time()
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            session = db.execute("SELECT revision FROM sessions WHERE id=?", (session_id,)).fetchone()
            if session is None:
                raise KeyError(session_id)
            old = db.execute("SELECT * FROM turns WHERE session_id=? AND operation_id=?", (session_id, operation_id)).fetchone()
            if old:
                if (old["request"] != encoded or old["purpose"] != purpose
                        or old["model"] != model or old["provider"] != provider):
                    raise ConversationConflict("turn idempotency key has conflicting request facts")
                return {**dict(old), "created": False}
            if db.execute("SELECT 1 FROM turns WHERE session_id=? AND status='running'", (session_id,)).fetchone():
                raise ConversationConflict("another conversation turn is running")
            db.execute("INSERT INTO turns VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", (
                session_id, operation_id, purpose, model, provider, "running", session[0],
                encoded, None, None, now, now,
            ))
            self._event(db, session_id, operation_id, "received", request)
        return {"created": True, "status": "running", "base_revision": session[0]}

    @staticmethod
    def _event(db: sqlite3.Connection, session_id: str, operation_id: str, kind: str, payload: dict[str, Any]) -> None:
        db.execute("INSERT INTO turn_events(session_id,operation_id,kind,payload,created_at) VALUES(?,?,?,?,?)",
                   (session_id, operation_id, kind, json.dumps(payload, ensure_ascii=False), time.time()))

    def record_event(self, session_id: str, operation_id: str, kind: str, payload: dict[str, Any]) -> None:
        with self.connection() as db:
            self._event(db, session_id, operation_id, kind, payload)

    def finish_turn(self, session_id: str, operation_id: str, *, status: str,
                    result: dict[str, Any], run_id: str | None = None) -> None:
        if status not in {"completed", "failed", "interrupted", "cancelled", "blocked"}:
            raise ValueError("invalid conversation turn status")
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT status FROM turns WHERE session_id=? AND operation_id=?", (session_id, operation_id)).fetchone()
            if row is None:
                raise KeyError(operation_id)
            if row[0] != "running":
                return
            db.execute("UPDATE turns SET status=?,result=?,run_id=?,updated_at=? WHERE session_id=? AND operation_id=?",
                       (status, json.dumps(result, ensure_ascii=False), run_id, time.time(), session_id, operation_id))
            self._event(db, session_id, operation_id, status, result)

    def recover_interrupted(self) -> int:
        """Only call at backend startup. Never dispatch a model or replay a tool."""
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            rows = db.execute("SELECT session_id,operation_id FROM turns WHERE status='running'").fetchall()
            for row in rows:
                self._event(db, row[0], row[1], "interrupted", {"reason": "backend_restart", "replay": False})
            db.execute("UPDATE turns SET status='interrupted',updated_at=? WHERE status='running'", (time.time(),))
        return len(rows)

    def history(self, session_id: str, *, after: int = 0, limit: int = 100) -> dict[str, Any]:
        with self.connection() as db:
            rows = db.execute("SELECT sequence,operation_id,kind,payload,created_at FROM turn_events WHERE session_id=? AND sequence>? ORDER BY sequence LIMIT ?",
                              (session_id, after, max(1, min(limit, 200)))).fetchall()
            turns = db.execute("SELECT operation_id,purpose,model,provider,status,base_revision,run_id,created_at,updated_at FROM turns WHERE session_id=? ORDER BY created_at DESC LIMIT 200", (session_id,)).fetchall()
        events = [{**dict(row), "payload": json.loads(row["payload"])} for row in rows]
        return {"turns": [dict(row) for row in turns], "events": events,
                "next_cursor": events[-1]["sequence"] if events else after}

    def has_turn(self, session_id: str, operation_id: str) -> bool:
        with self.connection() as db:
            return db.execute("SELECT 1 FROM turns WHERE session_id=? AND operation_id=?", (session_id, operation_id)).fetchone() is not None

    def recent_tool_context(self, session_id: str, *, max_chars: int = 24000) -> list[dict[str, Any]]:
        with self.connection() as db:
            rows = db.execute("SELECT sequence,operation_id,payload FROM turn_events WHERE session_id=? AND kind='tool_result' ORDER BY sequence DESC LIMIT 24", (session_id,)).fetchall()
        selected: list[dict[str, Any]] = []
        size = 0
        for row in rows:
            item = {"sequence": row["sequence"], "operation_id": row["operation_id"], "payload": json.loads(row["payload"])}
            encoded = json.dumps(item, ensure_ascii=False)
            if len(encoded) + size > max_chars:
                selected.append({"sequence": row["sequence"], "operation_id": row["operation_id"],
                                 "note": "完整回执保存在本地执行日志，内容过大，需读取当前工程核实。"})
                break
            selected.append(item)
            size += len(encoded)
        return list(reversed(selected))

    def read_message(self, session_id: str, message_id: str, *, offset: int = 0, limit: int = 16000) -> dict[str, Any]:
        with self.connection() as db:
            row = db.execute("SELECT role,text FROM messages WHERE session_id=? AND id=?", (session_id, message_id)).fetchone()
        if row is None:
            raise KeyError(message_id)
        start, size = max(0, offset), max(1, min(limit, 16000))
        text = row["text"]
        end = min(start + size, len(text))
        return {"id": message_id, "role": row["role"], "text": text[start:end],
                "total_chars": len(text), "next_offset": end if end < len(text) else None}

    def search(self, text: str, *, limit: int = 50, session_id: str | None = None) -> list[dict[str, Any]]:
        # instr treats %, _, quotes and user content literally, never as SQL.
        if not text.strip():
            return []
        with self.connection() as db:
            rows = db.execute("""SELECT m.session_id,m.id,m.role,m.text,s.project_id
                FROM messages m JOIN sessions s ON s.id=m.session_id
                WHERE instr(lower(m.text),lower(?))>0 AND (? IS NULL OR m.session_id=?)
                ORDER BY s.updated_at DESC,m.position DESC LIMIT ?""",
                (text.strip(), session_id, session_id, max(1, min(limit, 200)))).fetchall()
        return [dict(row) for row in rows]
