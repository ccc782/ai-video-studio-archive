"""阿杜导演 CLI —— GUI 之外的第二个前端。

后端 246 个 HTTP 端点早已是完整 API；本包是一个**薄客户端**：解析参数 → 经 transport
打端点 → 渲染结果。业务逻辑全在后端，CLI 不含业务逻辑。

两种 transport(见 cli/transport.py）：
  - --server <url>  连运行中的后端(干活/生产/远程)
  - --embedded      内嵌起一个 app，用完即拆(测试/CI/agent/可复现)

设计与边界见 docs/ADUDIR_CLI_ARCHITECTURE.md。
"""
