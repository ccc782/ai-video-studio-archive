"""Binary payloads for the existing native edit journal and template artifacts.

JSON records keep byte identities; immutable bytes travel inside the same .adudir.
"""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
import re
import stat
import tempfile

from services.director_production.workspace import DirectorWorkspaceError, fail, within

RESOURCE_LIMIT = 2 * 1024**3


def inspect_resource(path: Path) -> dict:
    try:
        fd = os.open(path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0))
    except FileNotFoundError as exc:
        raise DirectorWorkspaceError(404, 'file_missing', f'文件不存在：{path.name}') from exc
    with os.fdopen(fd, 'rb') as stream:
        before = os.fstat(stream.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_size > RESOURCE_LIMIT:
            fail(413, 'resource_limit', '组件资源不是普通文件或超过2GiB。')
        sha = hashlib.file_digest(stream, 'sha256').hexdigest()
        after = os.fstat(stream.fileno())
    if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        fail(409, 'resource_changed', '读取期间组件资源发生改变。')
    return {'sha256': sha, 'size': after.st_size}


def resource_path(folder: Path, value: dict) -> Path:
    if (not isinstance(value, dict) or set(value) != {'sha256', 'size'}
            or not isinstance(value['sha256'], str) or not re.fullmatch(r'[a-f0-9]{64}', value['sha256'])
            or type(value['size']) is not int or not 0 <= value['size'] <= RESOURCE_LIMIT):
        fail(422, 'resource_identity', '组件资源记录无效。')
    return within(folder, value['sha256'])


def copy_resource(source: Path, destination: Path, expected: dict) -> None:
    """Stream, verify and atomically install without expanding bytes into JSON."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix='.adu-resource-', dir=destination.parent)
    try:
        with os.fdopen(fd, 'wb') as output, source.open('rb') as stream:
            digest = hashlib.sha256(); size = 0
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                size += len(chunk)
                if size > RESOURCE_LIMIT:
                    fail(413, 'resource_limit', '组件资源超过2GiB。')
                output.write(chunk); digest.update(chunk)
            output.flush(); os.fsync(output.fileno())
        if {'sha256': digest.hexdigest(), 'size': size} != expected:
            fail(409, 'resource_changed', '组件资源与保存版本不一致，未覆盖。')
        os.replace(temporary, destination)
    finally:
        Path(temporary).unlink(missing_ok=True)


def store_resource(source: Path, folder: Path, expected: dict | None = None) -> dict:
    value = expected if expected is not None else inspect_resource(source)
    destination = resource_path(folder, value)
    if destination.exists():
        if inspect_resource(destination) != value:
            fail(409, 'resource_changed', '已保存组件资源的内容发生改变。')
    else:
        copy_resource(source, destination, value)
    return value


def payload_digest(value) -> str | None:
    if value is None:
        return None
    return value['sha256'] if isinstance(value, dict) else hashlib.sha256(value.encode('utf-8')).hexdigest()
