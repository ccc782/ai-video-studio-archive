"""Fake BgmLibraryService for tests — in-memory, no disk IO."""

from __future__ import annotations

import time
from dataclasses import asdict
from pathlib import Path

from .bgm_library_service import (
    ALLOWED_AUDIO_EXTS,
    BgmLibraryEntry,
    BgmLibraryError,
)


class FakeBgmLibraryService:
    def __init__(self, seed_entries: list[BgmLibraryEntry] | None = None) -> None:
        self._entries: list[BgmLibraryEntry] = [
            BgmLibraryEntry(**asdict(e)) for e in (seed_entries or [])
        ]

    def list_entries(self) -> list[BgmLibraryEntry]:
        return [BgmLibraryEntry(**asdict(e)) for e in self._entries]

    def get_entry(self, entry_id: str) -> BgmLibraryEntry | None:
        for e in self._entries:
            if e.id == entry_id:
                return BgmLibraryEntry(**asdict(e))
        return None

    def get_file_path(self, entry_id: str) -> Path | None:
        # Tests that need a real file path can override this method on a
        # subclass; the default fake returns a stub path so routing can
        # exercise the "file exists" branch without touching disk.
        e = self.get_entry(entry_id)
        if e is None or not e.filename:
            return None
        return Path(f"/fake/bgm-library/{e.filename}")

    def is_cached(self, entry_id: str) -> bool:
        return self.get_file_path(entry_id) is not None

    def ensure_local(self, entry_id: str, *, timeout: int = 60) -> Path:
        # 仅 fake — 不真下载,有 filename 就返,没有就编一个稳定路径让测试断言.
        for e in self._entries:
            if e.id == entry_id:
                if not e.filename:
                    e.filename = f"{e.id}.mp3"
                return Path(f"/fake/bgm-library/{e.filename}")
        raise BgmLibraryError(f"entry 不存在: {entry_id}")

    def prepare(self, entry_id: str) -> dict[str, str]:
        # fake: made ready at once (ensure_local's stub path)
        if self.get_entry(entry_id) is None:
            return {"state": "missing"}
        self.ensure_local(entry_id)
        return {"state": "ready"}

    def prepare_state(self, entry_id: str) -> dict[str, str]:
        if self.get_entry(entry_id) is None:
            return {"state": "missing"}
        return {"state": "ready" if self.is_cached(entry_id) else "idle"}

    def add_remote_entry(
        self,
        *,
        remote_url: str,
        title: str,
        mood_tags: list[str],
        style: str,
        bpm: int | None = None,
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> BgmLibraryEntry:
        title = title.strip()
        if not title:
            raise BgmLibraryError("title 不能为空")
        entry_id = f"fake_remote_{len(self._entries):03d}"
        entry = BgmLibraryEntry(
            id=entry_id,
            title=title,
            filename="",  # 未缓存
            original_filename=remote_url.rsplit("/", 1)[-1],
            mood_tags=[t.strip().lower() for t in mood_tags if t.strip()],
            style=style.strip().lower(),
            bpm=bpm if bpm and bpm > 0 else None,
            duration_sec=float(duration_sec),
            license=license or "CC0",
            note=note,
            added_at=int(time.time()),
            remote_url=remote_url,
        )
        self._entries.append(entry)
        return BgmLibraryEntry(**asdict(entry))

    def add_file(
        self,
        *,
        src_path: Path,
        original_filename: str,
        title: str,
        mood_tags: list[str],
        style: str,
        bpm: int | None = None,
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> BgmLibraryEntry:
        ext = src_path.suffix.lower()
        if ext not in ALLOWED_AUDIO_EXTS:
            raise BgmLibraryError(f"不支持的音频格式: {ext}")
        title = title.strip()
        if not title:
            raise BgmLibraryError("title 不能为空")
        # 测试 id 直接用 title 派生,容易在断言里写
        entry_id = f"fake_{len(self._entries):03d}"
        entry = BgmLibraryEntry(
            id=entry_id,
            title=title,
            filename=f"{entry_id}{ext}",
            original_filename=original_filename or src_path.name,
            mood_tags=[t.strip().lower() for t in mood_tags if t.strip()],
            style=style.strip().lower(),
            bpm=bpm if bpm and bpm > 0 else None,
            duration_sec=float(duration_sec),
            license=license or "CC0",
            note=note,
            added_at=int(time.time()),
        )
        self._entries.append(entry)
        return BgmLibraryEntry(**asdict(entry))

    def update_metadata(
        self,
        entry_id: str,
        *,
        title: str | None = None,
        mood_tags: list[str] | None = None,
        style: str | None = None,
        bpm: int | None = None,
        license: str | None = None,
        note: str | None = None,
    ) -> BgmLibraryEntry:
        for e in self._entries:
            if e.id == entry_id:
                if title is not None:
                    e.title = title.strip()
                if mood_tags is not None:
                    e.mood_tags = [t.strip().lower() for t in mood_tags if t.strip()]
                if style is not None:
                    e.style = style.strip().lower()
                if bpm is not None:
                    e.bpm = None if bpm <= 0 else int(bpm)
                if license is not None:
                    e.license = license
                if note is not None:
                    e.note = note
                return BgmLibraryEntry(**asdict(e))
        raise BgmLibraryError(f"entry 不存在: {entry_id}")

    def remove(self, entry_id: str) -> None:
        for i, e in enumerate(self._entries):
            if e.id == entry_id:
                self._entries.pop(i)
                return
        raise BgmLibraryError(f"entry 不存在: {entry_id}")


__all__ = ["FakeBgmLibraryService"]
