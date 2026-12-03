"""统一 transport —— 让同一套 CLI 命令既能连真服务器，又能内嵌起 app。

地基事实(实测)：starlette 的 ``TestClient`` 是 ``httpx.Client`` 的子类，二者
``.get/.post/.request(path, json=) → .status_code/.json()`` 完全同构。所以命令代码
对一个 httpx 同构 client 编程即可，与后端在哪无关。

    with transport(embedded=True) as client:      # 内嵌起，用完即拆
        r = client.get("/health")
    with transport(server="http://127.0.0.1:8000", token=tok) as client:  # 连真后端
        r = client.post("/api/timeline-ai/detect-bpm", json={...})

见 docs/ADUDIR_CLI_ARCHITECTURE.md §1。
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import httpx


DEFAULT_SERVER = "http://127.0.0.1:8000"


@contextmanager
def transport(
    *,
    server: str | None = None,
    embedded: bool = False,
    real_llm: bool = False,
    stub_llm_reply: str | None = None,
    token: str | None = None,
    timeout: float = 300.0,
    data_root: str | None = None,
) -> Iterator["httpx.Client"]:
    """产出一个 httpx 同构 client。

    Args:
        server: 后端 base URL；默认 http://127.0.0.1:8000。与 embedded 互斥。
        embedded: True 时内嵌起一个 app(走 tests.harness.headless_app)，用完即拆。
        real_llm: 仅 embedded 有意义——把 LLM 换真(验真模型行为)。
        stub_llm_reply: 仅 embedded + 非 real_llm 有意义——给对话类端点装固定回复桩(验通路)。
        token: --server 模式的 Bearer token(线上 ADUDIR_AUTH_TOKEN)。
        timeout: 请求超时秒数(生成/渲染类端点慢，默认 300)。
        data_root: 仅 embedded——持久工作区目录。默认每次新临时目录(隔离);
            指定后多次 CLI 调用共享同一 projects 落盘,agent 能跨调用接续
            创建→修改→渲染同一批工程(批量创作的无 GUI 工作流)。

    Yields:
        httpx.Client 同构对象(embedded 下是 TestClient)。
    """
    if embedded:
        from pathlib import Path

        from tests.harness import headless_app

        root = Path(data_root).expanduser() if data_root else None
        if root is not None:
            root.mkdir(parents=True, exist_ok=True)
        with headless_app(real_llm=real_llm, stub_llm_reply=stub_llm_reply,
                          tmp_root=root) as (client, _handler):
            yield client
    else:
        import httpx

        base = server or DEFAULT_SERVER
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        with httpx.Client(base_url=base, headers=headers, timeout=timeout) as client:
            yield client
