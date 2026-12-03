"""生成全量导出的总索引与 README。"""
import json, os

OUT = r"C:\AI Video Studio工程参考\chatcut_full_export"

files = sorted(os.listdir(OUT))
rows = []
for fn in files:
    if fn == "README.md":
        continue
    p = os.path.join(OUT, fn)
    if os.path.isfile(p):
        rows.append((fn, os.path.getsize(p)))

total = sum(s for _, s in rows)
md = ["# ChatCut 全量逆向导出", "",
      "**目标**：ChatCut Desktop 0.10.10 / Flux 2.0.6",
      "**方法**：asar 解包 + REA 6.10.1 静态分析 + 源码直读",
      "**日期**：2026-11-24",
      "",
      "共 **%d** 个文件 / **%.1f MB**" % (len(rows), total / 1048576),
      "",
      "---", "",
      "## 文件清单", "",
      "| 文件 | 大小 | 内容 |",
      "|---|---|---|"]

DESC = {
    "01-系统提示词全文.md": "30,345 字符，32 章节，Agent 的全部行为准则",
    "02-工具全表.md": "72 个 MCP 工具的完整 schema",
    "03-IPC全表.md": "413 个 IPC 通道，带文件与方向",
    "04-内置素材全表.md": "139 项内置特效/转场/音效 ID 与参数",
    "05-插件SDK类型.md": "279 个 .d.ts 完整类型定义",
    "06-工具描述原文.md": "96 个工具的描述文本原文",
    "07-API端点全表.md": "31 个后端端点",
    "08-数据库Schema.md": "3 个 SQLite 库的建表语句",
    "09-工程格式.md": "project.json / timeline 完整结构与元素样例",
    "SKILL-剪辑核心.md": "talking-head / multicam / transcription / caption / visual-analysis / recreate / cloner 全文 + references",
    "SKILL-生成类.md": "video-gen / image-gen / music / voice / voice-isolation / lipsync / digital-human / video-translation 全文 + references",
    "SKILL-动效图形.md": "create-motion-graphics / motion-graphic-gen / create-pixel-processor / audio-processing-gen 全文 + references",
    "SKILL-商业场景.md": "ugc-ad-guide / app-promo-guide / short-film-guide / short-drama / replace-background 全文 + references",
    "SKILL-系统能力.md": "widget-forms / skill-creator / plugin-authoring / web-browser / doctor / product-help / media-offer / auto-screen-recorder 全文 + references",
    "index.json": "SKILL 索引与分类",
}

for fn, sz in rows:
    md.append("| [%s](%s) | %.1f KB | %s |" % (fn, fn, sz / 1024, DESC.get(fn, "")))

md += ["", "---", "",
       "## 核心数字", "",
       "| 项 | 值 |",
       "|---|---|",
       "| 系统提示词 | 30,345 字符 / 32 章节 |",
       "| SKILL 全文 | 475,617 字节（32 个） |",
       "| SKILL references | 722,417 字节 |",
       "| MCP 工具 | 72 个（含 schema） |",
       "| IPC 通道 | 413 个 |",
       "| 内置素材 | 139 项 |",
       "| 插件 SDK 类型 | 279 个 .d.ts |",
       "| 后端端点 | 31 个 |",
       "| ONNX 模型 | Depth-Anything-V2-Small (47.3 MB) |",
       "",
       "---", "",
       "## 阅读顺序建议", "",
       "**想懂它怎么剪视频**：",
       "1. `01-系统提示词全文.md` — 编辑器心智模型",
       "2. `SKILL-剪辑核心.md` — 具体方法论",
       "3. `06-工具描述原文.md` — 工具能力边界",
       "",
       "**想接它做开发**：",
       "1. `02-工具全表.md` — MCP 接口",
       "2. `05-插件SDK类型.md` — 插件开发",
       "3. `09-工程格式.md` — 数据结构",
       "",
       "**想研究实现**：",
       "1. `03-IPC全表.md` — 进程间通信",
       "2. `07-API端点全表.md` — 后端接口",
       "3. `08-数据库Schema.md` — 本地存储",
       "",
       "---", "",
       "## 说明", "",
       "- 所有内容来自本地安装的 ChatCut 0.10.10，静态读取，未执行任何代码",
       "- SKILL 文件是官方随应用分发的文档，属公开材料",
       "- 插件 SDK 是官方提供的开发工具包",
       "- 系统提示词从打包代码中提取，未经改动",
       ]

open(os.path.join(OUT, "README.md"), "w", encoding="utf-8").write("\n".join(md))
print("wrote README.md")
for fn, sz in rows:
    print("  %-34s %8.1f KB" % (fn, sz / 1024))
print("\n合计: %.1f MB" % (total / 1048576))
