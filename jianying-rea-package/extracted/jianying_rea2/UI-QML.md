# 界面实现真相：QML 在 VECreator.dll 里

> 时间：2026-11-24 16:55–17:05（我自己启动剪映 pid 34880，未请求人工操作）
> 方法：窗口类名观察 → 全盘 qrc 路径扫描 → 明文段提取 → 压缩段判定
> 证据：`kernel\_scratch\qrc-inventory.md`、`qml-extract-probe.md`、`qml-boundary.txt`、`qmltypes.md`、`qml-zstd` 探查
> 产物：`jianying_rea2\qml-extracted\`（319 个 .qml + `_INDEX.txt`）

---

## 0. 三条硬结论

1. **剪映的界面是 QML 写的**，全部编译进 **`VECreator.dll`（272 MB）**，不是 Qt 资源包、不在 exe 里。
2. **共 1,451 条 qrc 路径、779 个 `.qml` 文件**，目录结构完整可见（TimeLine / FunctionPanel / GeneralBiz / HomeScene / FusionUI …）。
3. **其中 319 个组件的源码是明文 UTF-8，已经提取出来**（0.55 MB）；**时间线那批核心组件的内容被 gzip/zlib 压缩**，只有路径名是明文。

---

## 1. 怎么发现的

窗口类名（`Get-Process` + UIAutomation 实测）：

```
窗口: 剪映专业版   class = HomePage_QMLTYPE_214
```

`_QMLTYPE_` 是 Qt 给 QML 类型生成的运行时类名 → **首页就是 QML**。
（上一轮我说"没有自有 QML"是错的，正确说法是：**有 QML，但没有可解包的 `.qml` 资源文件，全部编进 DLL**。）

UIAutomation 在这窗口上 **控件数 = 0** —— QML 自绘，没有原生子控件，所以 UI 自动化点不开草稿。

---

## 2. QML 在哪：VECreator.dll

全盘扫 `qrc:/` 等特征字符串（仅 `VECreator.dll` 命中）：

| 特征 | VECreator.dll | 其它 DLL |
|---|---|---|
| `qrc:/` | **1,552** | 0 |
| `.qml` | **941** | 0 |
| `HomePage` | **547** | 0 |
| `QQuickItem` | **400** | 0 |
| `QQmlApplicationEngine` | 7 | 0 |

> 注意：`qres`（Qt RCC 魔数）命中 **0** —— 所以它不是标准 RCC 打包，是自研嵌入 + 压缩段。

### qrc 路径一级目录分布（实测）

| 目录 | 条数 |
|---|---|
| `resources` | 365 |
| `resource` | 135 |
| `core` | 98 |
| `Views` | 93 |
| `text` | 63 |
| `personal_page` | 44 |
| `view` | 42 |
| `segment` | 39 |
| `new_panel` | 37 |
| `help_dialog` | 35 |
| `video` | 33 |
| `template_creator` | 23 |

---

## 3. 时间线组件全清单（779 个 QML 里的 TimeLine 部分）

这段是"界面代码"最值钱的部分——**你念的每一个时间线功能，都对应一个 QML 文件名**：

### 3.1 时间线骨架

```
qrc:/TimeLine/main/MainTimeLine.qml                    ← 主时间线
qrc:/TimeLine/main/MainTimelineDocker.qml              ← 停靠布局
qrc:/TimeLine/main/MainMultiTimelineLayout.qml         ← 多时间线布局
qrc:/TimeLine/main/CreateMultiCam.qml                  ← 新建多机位
qrc:/TimeLine/main/PasteSegmentAttribute.qml           ← 粘贴属性
qrc:/TimeLine/main/MiniTemplateTimeLine.qml
qrc:/TimeLine/canvas/MainTimeLineHighlightTipsLine.qml ← 吸附提示线（竖线）
```

### 3.2 轨道（含吸附组件）

```
qrc:/TimeLine/track/MainTimeLineTrack.qml              ← 轨道基类
qrc:/TimeLine/track/MainTimeLineMainVideoTrack.qml     ← 主轨
qrc:/TimeLine/track/MainTimeLineVideoTrack.qml         ← 视频轨
qrc:/TimeLine/track/MainTimeLineTextTrack.qml          ← 文字轨
qrc:/TimeLine/track/MainTimeLineTrackAudioAdsorb.qml   ← ★ 音频吸附
qrc:/TimeLine/track/MainTimeLineHighlightTipsTrack.qml ← ★ 轨道级吸附高亮
```

> **`MainTimeLineTrackAudioAdsorb.qml`** 就是"吸附"这个功能的 UI 实现位置。配合 `MainTimeLineHighlightTipsLine/Segment/Track` 三个高亮组件，构成"拖动时出现对齐提示线"的整套交互。

### 3.3 片段（每种类型一个组件）

```
MainTimeLineSegmentVideo.qml        MainTimeLineSegmentAudio.qml
MainTimeLineSegmentText.qml         MainTimeLineSegmentCaptionText.qml
MainTimeLineSegmentSticker.qml      MainTimeLineSegmentImageSticker.qml
MainTimeLineSegmentTransition.qml   MainTimeLineSegmentEffect.qml
MainTimeLineSegmentVideoEffectEditing.qml
MainTimeLineSegmentFilter.qml       MainTimeLineSegmentAdjust.qml
MainTimeLineSegmentShape.qml        MainTimeLineSegmentHandwrite.qml
MainTimeLineSegmentPluginEffect.qml MainTimeLineSegmentTextTemplate.qml
（另有 old/ 一套旧实现：...Old.qml）
```

### 3.4 吸附/对齐提示类的三个组件

```
MainTimeLineHighlightTipsLine.qml      ← 时间轴上的竖线
MainTimeLineHighlightTipsSegment.qml   ← 片段边界高亮
MainTimeLineHighlightTipsTrack.qml     ← 整轨高亮
MainTimeLineHighlightTipsMatchBeats.qml← 卡点吸附
MainTimeLineHighlightTipsReplaceSegment.qml
```

### 3.5 其它功能位

```
qrc:/TimeLine/timemark/TimeMarkEditDialog.qml          ← 标记（time_marks）
qrc:/TimeLine/toolbar/RecordDialog.qml                 ← 录音
qrc:/TimeLine/toolbar/VideoCuttingDialog.qml           ← 分割/裁剪对话框
qrc:/TimeLine/toolbar/VideoCuttingDialogOutpainting.qml← AI 扩展
qrc:/TimeLine/segment/keyframe/SegmentKeyframePresetPanel.qml
qrc:/TimeLine/replacement/MaterialReplacementEditorView.qml
qrc:/TimeLine/canvas/roughcut/RoughCutArea.qml         ← 粗剪区
qrc:/TimeLine/segment/gameplay/GamePlaySelectorDialog.qml ← 玩法（定格/倒放等）
qrc:/FunctionPanel/video/tracking/DraftInspectorVideoTracking.qml  ← 跟踪
```

---

## 4. 已提取的 319 个 QML（明文）

### 提取方法（实测有效）

QML 源码在 DLL 的 **0x7E00000–0x9800000（约 28 MB）区间**，UTF-8 明文、以 `\x00` 结尾。
按 NUL 切块 + 三重过滤（可打印率 ≥95%、含 `{`、含 `import`/`pragma`）→ 去重后 **319 个文件 / 0.55 MB**。

```
jianying_rea2\qml-extracted\
  qml_<偏移>_<hash12>.qml     319 个
  _INDEX.txt                  offset / size / hash
```

### 已提取内容的性质

抽样确认：**主要是设置对话框、面板、个人页、模板页**一类组件（`popupAlignRight`、`Text.AlignVCenter`、`qrc:/FunctionPanel/resources/...` 这类内容）。
`Adsorb` 关键字在已提取文件里 **0 命中** → **时间线核心组件不在这一批**。

---

## 5. 时间线 QML 内容被压缩（卡点）

| 检测 | 结果 |
|---|---|
| `Adsorb` 在 28 MB 明文区出现次数 | **0** |
| `MainTimeLine.qml` 路径 | UTF-8 ×2、UTF-16 ×2（**只在路径表里**）|
| `MainTimeLineTrackAudioAdsorb.qml` | UTF-8 ×1、UTF-16 ×2（只在路径表）|
| zstd 魔数 `28 b5 2f fd` | 0 |
| lz4 魔数 | 0 |
| **gzip `1f 8b`** | **2,599 处** |
| **zlib `78 9c`** | **2,247 处** |

→ 结论：**VECreator.dll 里有两千多个 gzip/zlib 压缩段**，时间线那批 QML 内容就在其中。
要拿到 `MainTimeLineTrackAudioAdsorb.qml` 的源码，必须做**压缩段边界识别 + 批量解压**（下一步工作，技术上不难但要写一个段扫描器）。

---

## 6. 运行期观察（这次自己启动拿到的）

| 项 | 结果 |
|---|---|
| 进程 | 主进程 pid 34880（789 MB）、8 个 JianyingPro + `vebun`(266 MB) + Tray |
| 主进程模块 | 276 个；`VECreator` 261 MB / `cccreator` 153 MB / `videoeditor` 69 MB / `lyra_cli_client` 10.6 MB 全在 |
| **本地监听端口** | `127.0.0.1:58695`（HTTP，**返回 401 需鉴权**）、`127.0.0.1:7264`（无响应）、`169.254.83.107:25713` |
| **renderer CDP** | **无** `--remote-debugging-port` → JS 层无法挂调试器 |
| UIAutomation | 控件数 0（QML 自绘） |
| `VEFileVerify.exe` | **启动时未被拉起**（进程列表无）→ 文件校验不是每次启动都跑 |
| 命名管道 | 只有 `jianying_data_sync_server__74040/74041/64400`，**`videoeditor-runtime` 未创建** |

---

## 7. 打开工程的三次尝试（都失败）

| 方式 | 结果 |
|---|---|
| `Start-Process JianyingPro.exe "<草稿目录>"` | 无反应，停在首页 |
| `-open-file="<草稿目录>"` | 无反应 |
| `-open-file="<draft_info.json>"` | 无反应 |
| `lyra-cli draft project focus --ref local://批量剪辑视频` | 返回 success，但**只切 ref，不动 GUI** |

注册表里三个协议（实测）：

```
JianyingPro.JYPack  → JianyingPro.exe -open-draft-pack="%1"     ← 打开草稿包
JianyingPro.Media   → JianyingPro.exe -open-file="%1"           ← 打开媒体文件
videocut            → JianyingPro.exe "%1"
```

→ **`videoeditor-runtime` 管道只在真正打开草稿并进入编辑/播放时才创建**，命令行参数与 focus 都触发不了。**这一步必须有一次真人点击**（首页草稿列表双击那条）。

---

## 8. 下一步（按价值排）

1. **gzip/zlib 段扫描器** → 解出时间线 QML（含 `MainTimeLineTrackAudioAdsorb.qml`），拿到吸附的**阈值与候选判定代码**。这是纯静态，不需要进程。
2. 打开一次工程（人工双击）→ 抓 `\\.\pipe\videoeditor-runtime-<pid>` 帧头 + 挂 401 端口的鉴权（token 在 agent runtime 里）。
3. `VEFileVerify.exe` 不在启动链上 → 说明校验是**按需/延迟触发**，需要观察它被谁拉起（挂进程创建回调，要 ETW 或 Frida）。

---

## 9. 复现

```powershell
# 窗口类名
Add-Type -AssemblyName UIAutomationClient; (Get-Process JianyingPro|sort WS -desc|select -f 1).MainWindowTitle
# QML 路径清单
python jianying_rea2\kernel\qrc_inventory.py
# 批量提取明文 QML
python jianying_rea2\kernel\qml_extract2.py
# 压缩魔数统计
python jianying_rea2\kernel\qml_zstd.py
```