# 剪映主窗口 + 时间线：组件树与源码可得性（11.8.0.14778 实测）

> 目标：JianyingPro **11.8.0.14778**（2026-12 升级，上一轮的 11.6.0.14552 已被替换）
> 方法：进程内存扫描（`OpenProcess` + `VirtualQueryEx` + `ReadProcessMemory`）+ VECreator .rdata 明文提取
> 证据：`kernel\_scratch\qml-type-registry.txt`（1767 个类型全表）、`kernel\_scratch\qml-types-group.txt`
> 分档：【实测】

---

## 0. 先说版本

剪映在 11-25 到 12-02 之间升级了：

| | 旧 | 新 |
|---|---|---|
| 版本 | 11.6.0.14552 | **11.8.0.14778** |
| `VECreator.dll` | 272 MB | **284.3 MB** |
| `videoeditor.dll` | 72.5 MB | 71.6 MB |
| `lyra-cli.exe` | 13.5 MB | **17.3 MB** |
| `lyra_cli_client.dll` | 10.6 MB | 15.0 MB |
| `canvas_agent` | 15.9 MB | **336.6 MB** |
| `agent_runtime_env` | — | **480.8 MB** |
| 首页 QML 类 | `HomePage_QMLTYPE_214` | `HomePage_QMLTYPE_215` |

**注意**：旧版本的 `.qml` 提取物（`qml-extracted\319 个`）与旧报告仍有效，但对新版本要重新取。旧版本目录 `Apps\11.6.0.14552\` 已不含 exe。

---

## 1. 主窗口架构（从运行时类型表还原）

从进程内存提取到 **1,767 个 `QQmlListProperty<T>` 类型**，按功能域分组：

| 域 | 类型数 |
|---|---|
| 面板/参数（FunctionPanel/Inspector/Dialog/Setting）| **394** |
| 转写/字幕（Transcript/Subtitle/Caption/Lyric/Text）| 186 |
| 粗剪/模板（RoughCut/Template/Creator/Publish）| 109 |
| 主窗口/布局（MainWindow/Docker/Layout/Tab/ToolBar/Menu）| 102 |
| Agent/AI（Agent/Chat/Skill）| 101 |
| 时间线核心（MainTimeLine/Cursor/Axis）| **71** |
| 媒体/素材 | 79 |
| 关键帧/动画 | 69 |
| 片段/轨道（Segment/Track）| **65** |
| 预览/播放 | 59 |

### 1.1 主窗口骨架（实测类名）

```
MainWindowViewModel                          主窗口
├─ MainWindowStyleTitleBarViewModel          标题栏
├─ EditorLayoutViewModel                     编辑器布局
│   ├─ EditorLayoutComponent / EditorLayoutContainerViewModel
│   ├─ MainTimelineDockerViewModel           ← 时间线停靠
│   ├─ MainTimelineLayoutViewModel           ← 时间线布局
│   └─ DockWidgets::MainWindowInstantiator   停靠实例化器
├─ MainTabPanelViewModel                     主 Tab 容器
│   ├─ ITabPanelViewModel（接口）/ ITabPanelDataSource / ITabPanelDelegate
│   └─ MainTabEnum                           面板枚举
├─ FullScreenToolBarViewModel                全屏工具栏
├─ MainTimeLineToolBarViewModel              ← 时间线工具栏
└─ HomePageTabControl_QMLTYPE_20 / HomePageTabView_QMLTYPE_240   首页 Tab
```

**架构判断**：主窗口是 `MainWindow → EditorLayout（Docker + Layout）→ TabPanel → 各功能面板` 的停靠式布局，时间线作为独立 Docker 嵌入。

---

## 2. 时间线组件树（71 个核心类 + 65 个片段/轨道类）

### 2.1 核心（Canvas / Cursor / Axis）

```
MainTimeLineViewModel                    时间线总 ViewModel
MainTimeLineCanvasViewModel              画布（缩放/滚动/命中测试）
MainTimeLineAxis                         时间轴
MainTimeLineCuttingAxis                  切割轴
MainTimeLinePreviewAxis                  预览轴
MainTimeLineCursorViewModel              光标
VECTimelineCursor / VECTimelineRuler     ← 原生绘制原语（C++ 侧）
TimelineCursorViewModel / TimelineCursorPreviewViewModel
RoughCutTimelineCanvasViewModel          粗剪画布
```

### 2.2 轨道（Track）

```
MainTimeLineTrackViewModel               轨道基类
MainTimeLineTrackVideoViewModel          视频轨
MainTimeLineTrackTextViewModel           文字轨
MainTimeLineTrackAudioAdsorbViewModel    ★ 音频吸附轨（吸附组件）
MainTimeLineMainTrackViewModel           主轨
```

### 2.3 片段（Segment，14 种）

```
MainTimeLineSegmentViewModel                 片段基类
MainTimeLineSegmentVideoViewModel            视频
MainTimeLineSegmentAudioViewModel            音频
MainTimeLineSegmentTextViewModel             文字
MainTimeLineSegmentTextTemplateViewModel     文字模板
MainTimeLineSegmentStickerViewModel          贴纸
MainTimeLineSegmentImageStickerViewModel     图片贴纸
MainTimeLineSegmentEffectViewModel           特效
MainTimeLineSegmentPluginEffectViewModel     插件特效
MainTimeLineSegmentVideoEffectEditingViewModel  特效编辑态
MainTimeLineSegmentFilterViewModel           滤镜
MainTimeLineSegmentAdjustViewModel           调节
MainTimeLineSegmentHandwriteViewModel        手写
MainTimeLineSegmentShapeViewModel            图形
MainTimeLineSegmentTransitionViewModel       转场
```

### 2.4 行为与交互（这批是"磁吸/联动/闭合"的实现位）

```
MainTimeLineCloseGapViewModel            ★ 闭合间隙（磁吸核心）
MainTimeLineFollowSegmentsViewModel      ★ 跟随段（联动）
MainTimeLineLinkageViewModel             ★ 联动
MainTimeLineSpeedControlViewModel        ★ 变速控制
MainTimeLineSpeedControlItemViewModel
MainTimeLinePrerenderIndicator           预渲染指示
MainTimeLineToolBarViewModel             时间线工具栏
TimeLineMenuViewModel / TimelineToolbarViewModel
PasteSegmentAttributeViewModel           粘贴属性
```

### 2.5 关键帧（6 类）

```
SegmentKeyframeMgr / SegmentKeyframePanelView
SegmentKeyframeGroupData / SegmentKeyframeItemData
SegmentKeyFrameAudioLine / SegmentKeyframePresetViewModel
```

### 2.6 特殊时间线（各自独立一套）

```
RoughCutTimeline{ViewModel,Canvas,Track,SegmentVideo,SegmentAudio}ViewModel   粗剪
TemplateTimeline* / TemplateCreatorTimeline* / TemplatePublishTimeline*      模板三套
TextRoughEditor{Timeline,Canvas,Track,Segment*}ViewModel                     文字粗剪
TranscriptEditTrackViewModel                                                口播转写轨
```

---

## 3. QML **源码**到底拿到了多少

### 3.1 明文可提取的部分：319 个

`VECreator.dll` 的 `.rdata`（文件偏移 0x7E00000–0x9800000，约 28 MB 区间）里，QML 源码是**明文 UTF-8、以 `\x00` 结尾**。已提取 319 个（在 `qml-extracted\`，0.55 MB）。

内存里同一位置命中 `import QtQuick` **2,157 处**（`0x7ffaa2f7b000` 附近），与文件一致。

### 3.2 时间线那批：**源码拿不到，原因是编译成字节码**

实测三件事：

| 检查 | 结果 |
|---|---|
| 28 MB 明文区里搜 `Adsorb` | **0 次** |
| `MainTimeLineTrackAudioAdsorb.qml` 的出现形态 | 只在 UTF-16 路径表里（UTF-8 ×1、UTF-16 ×2），**没有源码文本** |
| 内存堆里 `MainTimeLine` 86 处命中的内容 | **全是类型注册表**（`QQmlListProperty<MainTimeLineViewModel>`、`TimeLine/TimelineCursor`、`TimeLine/SoundWaveRenderer` 等），**不是 QML 源码** |

→ 时间线的 QML 走 `qmlcachegen` 编译进二进制，**运行时内存里也没有原始文本**，只有：
- 类型名（`QQmlListProperty<T>`，已全取）
- 路径名（qrc 清单 1,451 条）
- 属性名（moc 字符串表：246 个 `k*` 常量）
- 信号名（`kXxxChanged`、`adsorbChanged` 等）

### 3.3 但结构信息是完整的

拿不到 `.qml` 文本，不影响还原设计：

| 要素 | 来源 | 状态 |
|---|---|---|
| 组件层级 | qrc 路径（`TimeLine/main/MainTimeLine.qml` → `TimeLine/track/…` → `TimeLine/segment/…`）| ✅ 全 |
| 组件 ↔ ViewModel 绑定 | 运行时类型表（`QQmlListProperty<MainTimeLineSegmentTextViewModel>` 等）| ✅ 全 |
| 属性与信号 | moc 字符串表（246 个 `k*` + 80 个 Adsorb 标识符）| ✅ 全 |
| 渲染参数 | `kAdsorbLineHeight` / `kSegmentAdsorbedDistance` / `kTrackHeight` 等 | ✅ 名字全，数值在常量池 |
| 交互行为 | 引擎侧实验（`ADSORB-EXPERIMENT.md`）+ 类型表 | ✅ 机制级 |

---

## 4. 复现命令

```powershell
# 1) 启动并进入编辑界面（触发时间线 QML 加载）
$new='C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.8.0.14778\JianyingPro.exe'
$psi=New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName=$new
$psi.Arguments='-open-file="<某个 mp4>"'
$psi.UseShellExecute=$true
[void][System.Diagnostics.Process]::Start($psi)

# 2) 读内存提取 QML 类型注册表
python jianying_rea2\kernel\qml_type_registry.py
python jianying_rea2\kernel\qml_types_group.py

# 3) 从文件提取明文 QML（319 个）
python jianying_rea2\kernel\qrc_inventory.py      # 先看 qrc 清单
python jianying_rea2\kernel\qml_extract2.py

# 4) 看某个堆地址里到底是什么
python jianying_rea2\kernel\mem_heap_dump.py
```

---

## 5. 结论

- **主窗口 + 时间线的完整组件树和 ViewModel 绑定已经全拿到**（1,767 个类型，时间线 136 个类）。
- **QML 源码文本只拿到 319 个组件**（设置/面板类），**时间线那一批在二进制里是字节码，内存里也没有文本** —— 这是 qmlcachegen 的设计，不是提取方法的问题。
- 要还原时间线界面，路是：**类型表（组件与绑定）+ 246 个属性名 + qrc 路径 + 引擎侧行为实验**，四项拼起来等价于源码结构。真需要逐行 QML 文本，只能反编译 QV4 字节码（该部分在 `.vmp2` 里，被 VMProtect 覆盖）。