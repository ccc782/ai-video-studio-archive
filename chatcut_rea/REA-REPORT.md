# ChatCut 逆向报告（REA 静态分析版）

工具：**REA 6.10.1** `analyze_javascript_application`
目标：ChatCut Desktop **0.10.10**（Flux **2.0.6**）
证据包：`chatcut_rea/evidence-main.json`（1.67 GB）
分析时间：2026-11-23

---

## 一、REA 分析结果总览

```
输入        chatcut_full/_raw（asar 全量解包）
格式        directory
根 SHA256   681837845d20e428734ea5a7514e9c9407bed8f3dd33dabb9a1f1c7f8626aa47
选中源码    7 个（main + preload + mcp）
未选中      7916 个（node_modules 等）
读取字节    16,562,578
AST 节点    822,870
findings    4,084
解析失败    0
```

**证据 ID**：`ev_da424814630bfcf47aa8bc5df486b9e79e849780095c5b7d7cb5fc7dca30e1e3`

### 图谱规模

| 图谱 | 节点 | 边/关系 |
|---|---|---|
| 应用图谱 `JavaScriptApplicationGraph` | 17,747 | 20,311 |
| 语义图谱 `JavaScriptSemanticRelationGraph` | 93,161 | 46,670 |

---

## 二、Electron 边界（REA 精确统计）

```json
{
  "browser_windows": 2,
  "explicit_web_preferences": 10,
  "preload_entrypoints": 0,
  "context_bridge_apis": 1,
  "ipc": {
    "operations": 831,
    "literal_channels": 263,
    "dynamic_channel_operations": 391,
    "renderer_transmissions": 416,
    "renderer_listeners": 84,
    "main_handlers": 331,
    "paired_renderer_transmissions": 0,
    "ambiguous_renderer_transmissions": 416
  },
  "sender_validation_observations": 34,
  "utility_processes": 1,
  "protocol_registrations": 4,
  "electron_semantics": "partial"
}
```

**831 个 IPC 操作，263 个字面通道，331 个主进程 handler，34 处 sender 校验。**

---

## 三、IPC 面（413 个唯一通道）

从 415 条 handler 记录解析，每条带**文件 + 行号 + 列号**。

### 方向分布

| 方向 | 数量 |
|---|---|
| `main.handle` | 309 |
| `renderer.on` | 84 |
| `main.on` | 22 |

### 命名空间 Top 20（共 103 个）

| 命名空间 | 通道数 |
|---|---|
| `ipc` | 66 |
| `assets` | 39 |
| `file` | 26 |
| `mcp` | 24 |
| `acp-agents` | 16 |
| `auth` | 12 |
| `renderer_timeline` | 11 |
| `project` | 11 |
| `url-import` | 11 |
| `jianying` | 10 |
| `updater` | 10 |
| `renderer_render` | 9 |
| `chatcut` | 8 |
| `storage` | 7 |
| `window` | 7 |
| `brand_kit` | 7 |
| `acquisition` | 6 |
| `agent` | 6 |
| `workspace_layout` | 5 |
| `general_preferences` | 5 |

完整清单见 `chatcut_rea/IPC-MAP.md` 与 `chatcut_rea/ipc-channels.txt`。

### 关键通道样本

**ACP Agent 层（16 个）**
```
acp-agents:detect-presence      acp-agents:get-catalog
acp-agents:select               acp-agents:get-state
acp-agents:authenticate         acp-agents:verify-authentication
acp-agents:set-config-option    acp-agents:goal-control
acp-agents:steer                acp-agents:elicitation-response
acp-agents:magpie-models        acp-agents:open-elicitation-url
acp-agents:reopen-authentication acp-agents:close-home
acp-agents:state (renderer)     acp-agents:error (renderer)
```

**MCP 层（24 个）** —— 这一层是外部 Agent 接入的核心

**素材层（39 个）**
```
assets:ensure-local-source      assets:persist-bytes
assets:retain-file-revision     assets:get-local-content-sha256
assets:materialization-progress assets:locator-changed
assets:stage-deletion           assets:purge-deletion
assets:restore-deletion         assets:synchronize-project-files
```

**剪映导出（10 个）**
```
jianying:listDrafts 等
```

**窗口 / 存储 / 认证**
```
window:set-locale    storage:set-auth-tokens
auth:desktop-login-mint   auth:desktop-login-verify
auth:refresh-jwt          auth:get-session
auth:dev-login            auth:probe-google
```

---

## 四、语义图谱事实

### 关系类型分布（46,670 条）

| 关系 | 数量 | 含义 |
|---|---|---|
| `captures` | 22,255 | 闭包捕获 |
| `defines` | 6,060 | 定义 |
| `aliases` | 5,405 | 别名绑定 |
| `returns-to-call` | 5,260 | 返回值流向 |
| `calls` | 3,302 | 函数调用 |
| `reads` | 2,911 | 变量读取 |
| `influences` | 729 | 数据影响 |
| `reads-property` | 364 | 属性读取 |
| `argument-to-parameter` | 116 | 实参到形参 |
| `writes` | 105 | 写入 |
| `awaits` | 65 | await 链 |
| `creates-promise` | 18 | Promise 创建 |
| `registers-listener` | 13 | 事件监听注册 |
| `coerces` | 10 | 类型转换 |
| `parses` | 6 | 解析 |
| `chains` | 4 | 链式调用 |

**解析质量**：`resolved` 43,260（92.7%），`candidate` 3,410（7.3%）。

### 节点类型（93,161 个）

| 类型 | 数量 |
|---|---|
| `binding` | 23,277 |
| `function` | 15,642 |
| `parameter` | 15,127 |
| `call-site` | 11,054 |
| `expression` | 11,020 |
| `return-site` | 9,161 |
| `module` | 7,339 |
| `property-slot` | 256 |
| `literal` | 144 |
| `task` | 64 |
| `listener` | 19 |
| `promise` | 18 |
| `boundary` | 16 |
| `event` | 12 |
| `config-source` | 4 |
| `timer` | 3 |

---

## 五、应用图谱节点构成

| 类型 | 数量 |
|---|---|
| `unknown` | 7,917 |
| `javascript-asset` | 6,490 |
| `javascript-module` | 1,595 |
| `ipc-channel` | 820 |
| `artifact` | 450 |
| `ipc-handler` | 415 |
| `endpoint` | 50 |
| `url-scheme` | 4 |
| `browser-window` | 2 |
| `context-bridge-api` | 1 |
| `worker` | 1 |
| `electron-utility` | 1 |
| `storage` | 1 |

---

## 六、Flux 2.0.6 渲染引擎

从 `resources/flux/` 直接读取。

```json
{
  "packageName": "@chatcut/flux-win32-x64",
  "version": "2.0.6",
  "gitSha": "5e1ae2f761f27bdaeaab09b0c2a1a0681a651b78",
  "onnxRuntime": { "linkage": "static", "version": "1.30.0" },
  "fileCount": 849,
  "totalBytes": 209,529,288
}
```

### 内容分布

| 目录 | 文件 | 字节 |
|---|---|---|
| `(root)` | 25 | 87,212,002 |
| `inference` | 10 | 72,138,975 |
| `appearance-textures` | 660 | 38,453,330 |
| `geometry` | 4 | 7,096,714 |
| `licenses` | 99 | 3,296,957 |
| `builtin-pixel-effects` | 48 | 838,724 |
| `asset-preview` | 3 | 492,586 |

### 渲染 runtime

| 文件 | 字节 | 用途 |
|---|---|---|
| `pixel-html-runtime.js` | 8,342,443 | 像素特效（HTML） |
| `motion-graphic-html-runtime.js` | 7,270,729 | 花字（HTML） |
| `motion-graphic-remotion-runtime.js` | 5,520,410 | 花字（Remotion） |
| `caption-runtime.js` | 2,272,934 | 字幕 |
| `pixel-web-runtime.js` | 1,081,887 | 像素特效（Web） |
| `audio-web-runtime.js` | 684,788 | 音频 |
| `module-graph-runtime.js` | 332,356 | 模块图 |
| `render-item-runtime.js` | 8,764 | 单元素渲染 |
| `text-runtime.js` | 5,635 | 文字 |

### 内置素材

| 类别 | 数量 | ID 前缀 |
|---|---|---|
| 像素特效 | 83 | `builtin:effect-*` |
| 像素转场 | 30 | `builtin:transition-*` |
| 音频特效 | 22 | `builtin:audio-effect-*` |
| 音频转场 | 4 | `builtin:transition-audio-*` |

**浏览器宿主**：`browser-host.json` 显示 Flux 用 `electron 44.0.0-flux.1`（自定义分支），node module version 149。

---

## 七、插件 SDK（官方公开）

位置：`resources/skills/plugin-authoring/kit/`

```
format      chatcut-plugin-authoring-kit/v1
hostVersion 0.10.10
```

### 可导入模块（12 个）

```
react                      react-dom/client
react/jsx-runtime          react/jsx-dev-runtime
@lingui/core               @chatcut/ui/button
@chatcut/ui/input          @chatcut/ui/textarea
@chatcut/ui/workspace-page @chatcut/ui/theme-snapshot
@chatcut/ui/checkbox       @chatcut/ui/select
```

### 能力参考（20 份官方示例）

| 文件 | 字节 | 能力 |
|---|---|---|
| `guide.md` | 60,918 | 完整开发指南 |
| `motionGraphicSource.md` | 27,085 | 花字源码规范 |
| `nativePreview.ts` | 8,656 | 原生预览 |
| `agents.ts` | 8,280 | Agent 扩展点 |
| `page.tsx` | 5,418 | 自定义页面 |
| `theme.ts` | 4,444 | 主题 |
| `tools.ts` | 4,231 | 工具注册 |
| `native.ts` | 2,681 | 原生能力 |
| `nativeExample.json` | 2,734 | 原生示例 |
| `project.ts` | 2,382 | 工程访问 |
| `composition.tsx` | 2,064 | 合成 |
| `templateData.ts` | 2,051 | 模板数据 |
| `context.ts` | 1,970 | 上下文 |
| `agentTasks.ts` | 1,557 | Agent 任务 |
| `ui.ts` | 1,335 | UI 组件 |
| `storage.ts` | 683 | 存储 |
| `speech.ts` | 643 | 语音 |
| `commands.ts` | 549 | 命令 |
| `templates.ts` | 499 | 模板 |
| `media.ts` | 458 | 媒体 |

**类型定义**：279 个 `.d.ts`，其中最大的 894 KB。

---

## 八、REA 声明的局限（必须如实转述）

REA 明确列出以下未解决项，不能当作「不存在」：

1. **Electron 边界不完整** —— 3 个 Electron 加载源未完全检查，其 BrowserWindow / preload / bridge / IPC 属未知
2. **别名选择预算耗尽** —— `alias_selections=512`，超出部分未知
3. **原始字节预算耗尽** —— `primitive_bytes=1048576`，字符串常量提取不完整
4. **语义节点上限** —— 单文件 20,000 节点上限，大文件被截断
5. **动态 IPC 通道未解析** —— 391 个动态表达式保持未知，未按文本相似度强行配对
6. **未选源码 7,916 个** —— 关系经过这些文件的路径未知
7. **不证明运行时行为** —— 全部为静态语法推导，未执行

覆盖率：`application.status = "partial"`，`electron_semantics = "partial"`。

---

## 九、产物清单

```
chatcut_rea/
├─ evidence-main.json      完整证据包 1.67 GB
├─ facts-summary.json      图谱统计
├─ facts-ipc.json          IPC 原始提取
├─ ipc-full.json           413 通道完整元数据
├─ IPC-MAP.md              IPC 面文档（按命名空间）
├─ ipc-channels.txt        纯通道名清单
├─ flux-2.0.6.json         Flux 引擎全表
└─ plugin-sdk.json         插件 SDK 结构
```

## 复现命令

```bash
# 分析（只选核心源码）
rea analyze-javascript-application "<extracted>" \
  --artifact-format directory \
  --source-path out/main/index.js \
  --source-path out/main/application-Buoe_VPC.js \
  --source-path out/main/chunks/project-runtime-BCRzPl9n.js \
  --detail summary \
  --evidence_output evidence.json

# 查视图（需 16 GB heap）
NODE_OPTIONS=--max-old-space-size=16384 \
rea inspect-analysis-view view.json --evidence-bundle evidence.json
```

---

## 十、和上一版对比

| 项 | 0.10.2（手工分析） | 0.10.10（REA） |
|---|---|---|
| IPC 通道 | 281（192+89，正则粗提） | **413**（精确，带行号） |
| IPC 操作 | 未统计 | **831** |
| 语义关系 | 无 | **46,670** |
| 函数节点 | 无 | **15,642** |
| 调用点 | 无 | **11,054** |
| Flux 版本 | 1.6.20 | **2.0.6** |
| 内置素材 | 部分 | **139 项全表** |
| 插件 SDK | 未发现 | **12 模块 + 20 示例** |
| 别名解析 | 无 | **5,405 条** |
| 数据流 | 无 | **2,911 reads + 105 writes** |
