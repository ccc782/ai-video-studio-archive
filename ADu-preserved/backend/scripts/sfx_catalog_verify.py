"""P0 SFX 统一共享层 — 契约验收(无头平替 GUI / 回归基线)。

目标:确认「视觉模版 SFX」和「时间线音效库」共用同一份 catalog ——
  ① 视觉模版的 24 个 custom wav 已注册进共享 catalog(source=custom_wav),文件可服务;
  ② 来源/license 元数据齐全(source / commercial_ok / redistribution_standalone_ok)。

复跑:  cd backend && PYTHONPATH=. uv run python scripts/sfx_catalog_verify.py
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path

from services.sfx_library_service.sfx_library_service import SfxLibraryServiceImpl

_fails: list[str] = []


def _check(name: str, ok: bool, detail: str = "") -> None:
    print(f"  {'✓' if ok else '✗'} {name}" + (f" — {detail}" if detail and not ok else ""))
    if not ok:
        _fails.append(name)


def main() -> int:
    backend = Path(__file__).resolve().parents[1]
    repo = backend.parent
    custom_dir = repo / "resources" / "sfx-custom"
    _check("custom wav 目录存在", custom_dir.is_dir(), str(custom_dir))

    with tempfile.TemporaryDirectory() as td:
        svc = SfxLibraryServiceImpl(root_dir=Path(td), bundled_custom_dir=custom_dir)
        entries = svc.list_entries()
        custom = [e for e in entries if e.source == "custom_wav"]

        # ① 24 个 custom wav 全注册(= resources/sfx-custom 下的 wav 数)。
        n_wav = len(list(custom_dir.glob("*.wav")))
        _check(f"全部 custom wav 注册进共享 catalog(wav {n_wav} / 注册 {len(custom)})",
               len(custom) == n_wav == 24)
        # 文件可服务(/api/sfx-library/file/{id})。
        servable = all(
            (fp := svc.get_file_path(e.id)) is not None and fp.is_file()
            for e in custom
        )
        _check("custom wav 文件可服务(get_file_path 命中)", servable)

        # ② 来源/license 元数据。
        _check("custom 条目 source=custom_wav + 可商用 + 不作独立 clip 重分发",
               all(e.source == "custom_wav" and e.commercial_ok
                   and not e.redistribution_standalone_ok for e in custom))
        # curated(Freesound)条目仍在,且带 source。
        freesound = [e for e in entries if e.source == "freesound"]
        _check(f"Freesound curated 条目保留并带 source(实 {len(freesound)})", len(freesound) > 100)

        # 幂等:再 list 一次不重复 ingest。
        n1 = len(svc.list_entries())
        _check("幂等:重复 list 不重复 ingest custom", n1 == len(entries))

    print(f"\n{'✅ 全部契约通过' if not _fails else '✗ ' + str(len(_fails)) + ' 处失败: ' + ', '.join(_fails)}")
    return 0 if not _fails else 1


if __name__ == "__main__":
    sys.exit(main())
