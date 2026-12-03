import os, re, io
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\TIMELINE-ADSORB.md'
w=io.open(out,'w',encoding='utf-8')
seg=b[0x09847000:0x09849000]
ks=sorted(set(m.group().decode() for m in re.finditer(rb'k[A-Z][A-Za-z0-9]{2,40}', seg)))
seg2=b[0x09ed2000:0x09ed2800]
acts=sorted(set(m.group().decode() for m in re.finditer(rb'[a-z][A-Za-z0-9]{2,30}', seg2)))
ads=sorted(set(m.group().decode() for m in re.finditer(rb'[A-Za-z_][A-Za-z0-9_]{3,60}', b) if b'Adsorb' in m.group()))
svgs=sorted(set(m.group().decode() for m in re.finditer(rb'qrc:/TimeLine/resources/[A-Za-z0-9_/\.\-]{3,80}', b)))

w.write('''# 时间线吸附机制（类层次 + 参数表 + 动作 key）

> 目标：JianyingPro 11.6.0.14552，`VECreator.dll`（272 MB，界面 QML + TimeLine 内核封装）
> 方法：metaobject / 属性字符串表扫描（moc 生成的信号与属性名是明文）
> 证据：`kernel\\_scratch\\timeline-params.md`、`qrc-inventory.md`
> 分档：【实测】字符串直读；【推断】结构推断

---

## 0. 一句话

吸附不是"一个函数"，是**一套 Qt Model/View 架构的四层链条**，而且每一层都有明确的类名和参数载体：

```
QML 界面        MainTimeLineTrackAudioAdsorb.qml
   ↓ ViewModel  AVMainTimeLineTrackAudioAdsorbViewModel
   ↓ Model      AVMainTimeLineAdsorbModel → AVMainTimeLineAdsorbModelImpl
   ↓ 参数        AVMainTrackAdsorbParam        ← 吸附参数（阈值、间距）
   ↓ 请求        USetMainTrackAdsorbReqStruct → AUSetMainTrackAdsorbReqStruct
                 USetMainTrackAdsorbRespStruct
```

---

## 1. 吸附相关全部标识符（80 个，实测）

### 1.1 Model / ViewModel 层

```
AVIMainTimeLineAdsorbModel            ← 抽象接口（I = interface）
AVMainTimeLineAdsorbModelImpl         ← 实现
IMainTimeLineAdsorbModel
VIMainTimeLineAdsorbModel
VMainTimeLineAdsorbModelImpl
MainTimeLineAdsorbModelImpl
AVMainTimeLineTrackAudioAdsorbViewModel
VMainTimeLineTrackAudioAdsorbViewModel
MainTimeLineTrackAudioAdsorb
MainTimeLineTrackAudioAdsorbViewModel
```

### 1.2 参数与请求结构

```
AVMainTrackAdsorbParam                ← ★ 吸附参数载体
USetMainTrackAdsorbReqStruct          ← 设置请求
AUSetMainTrackAdsorbRespStruct        ← 设置响应
```

### 1.3 绑定到 UI 的属性 / 信号

```
adsorb  adsorbChanged  adsorbClicked  adsorbEnabled  adsorbEnabledChanged
adsorbEntrance  adsorbEntranceChanged  adsorbSegment  adsorbed
adsorb_enabled  adsorb_model
mainTrackAdsorb  mainTrackAdsorbChanged  mainTrackAdsorbEnabled
mainTrackAdsorbEntrance  mainTrackAdsorbEntranceChanged
bottomAdsorb  bottomAdsorbEnabled  bottomAdsorbChanged
bottomAdsorbHeight  bottomAdsorbHeightChanged
bottomAdsorbOffset  bottomAdsorbOffsetChanged
isHideByBottomAdsorb  isTrackHideByBottomAdsorbChanged
kAdsorbLineHeight  kAdsorbLineHeightChanged     ← 吸附提示线高度
kAudioAdsorbTrackHeight                        ← 音频吸附轨高度
kSegmentAdsorbedDistanceChanged                ← ★ 段吸附距离（阈值）
```

> **`kSegmentAdsorbedDistance`** 确认了"吸附阈值"这个参数真实存在（单位未拿到）。
> **`kAdsorbLineHeight`** 是拖动时那条对齐提示线的高度。

### 1.4 与上一轮设置项的对应

| 本轮的 QML/Model 命名 | 上一轮的存储位置（已实测） |
|---|---|
| `mainTrackAdsorb` / `mainTrackAdsorbEnabled` | **`draft_info.json → config.maintrack_adsorb`**（草稿级） |
| `adsorbEntrance` / `adsorbEnabled` | UI 工具栏入口（无持久键） |
| `linkageEnabled` / `linkageEntrance` | **`Config\\ToolbarCfg → linkageEnable`**（全局） |
| `preview` | **`Config\\ToolbarCfg → previewEnable`** |
| `bottomAdsorb` | 底部吸附区（时间线底部拖拽区，纯 UI） |

---

## 2. 时间线 UI 参数常量（246 个，实测）

这些是 `TimeLine` 的渲染/交互常量，moc 把 `Q_PROPERTY` 名字全留在了字符串表里。按语义分组：

### 2.1 吸附与对齐
```
kAdsorbLineHeight        kAudioAdsorbTrackHeight
kSegmentAdsorbedDistance kSegmentVerticalGap
kTrackGap                kSegmentCutMinWidth
kSegmentVerticalEdgeMargin
```

### 2.2 轨道与高度
```
kTrackHeight  kTrackHeightColor  kMainTrackHeight  kMainFrameWidth  kMainFrameHeight
kAudioTrackHeight  kFilterHeight  kEmptyTrackCount  kTrackGap
kUpperReservedArea  kLowerReservedArea  kWaveHeight
```

### 2.3 画布与缩放
```
kZoomFitMarginForCanvas  kMoreWidthRatioForCanvas  kCanvasScrollbarHeight
kCursorSeekPositionMaxRatio
```

### 2.4 时间与交互
```
kDoubleClickInterval  kDefaultImageDuration
kTransitionSecond2Microsecond  kTransitionVertexHeight
kAudioPanelOffset  kPerformanceFactor  kTeamInfoWindowHeight  kTeamInfoWindowWidth
```

完整 246 个见 `kernel\\_scratch\\timeline-params.md`。

---

## 3. 工具栏 / 交互动作 key（实测，这段是权威英文名）

```
batchCut  switchToSelect  switchToCut  forwardSelect  backwardSelect
mainTrackAdsorb  adsorb  linkage  preview
zoomIn  zoomOut  toggleSegmentVisibe  toggleVideoAudio
mark  markWithAnotherColor
prevTimeMark  nextTimeMark  selectAll
audioRecord  mainTrackAdsorb  activeSpeedControl  divideSpeedSegment
quicklyAdjustZoomFit  speedPlayBackward  speedPlayPause  speedPlayForward
```

→ 对照你念的界面：`switchToSelect/switchToCut` = 选择/刀片态；`mainTrackAdsorb` = 主轨磁吸；
`lastStep`/`nextStep`（`kStep2f` 附近） = 撤销/恢复；`zoomIn/zoomOut` = 全局预览缩放；
`mark` = 添加标记；`audioRecord` = 录音；`speedPlayForward/Backward/Pause` = 变速预览。

另有吸附按钮图标资源，实测路径：

```
qrc:/TimeLine/resources/ToolBar/btnOpenMainTrackAdsorb.svg
qrc:/TimeLine/resources/ToolBar/btnRecord.svg
qrc:/TimeLine/resources/ToolBar/btnZoomIn.svg   btnZoomOutN.svg
```

---

## 4. TimeLine 资源清单（62 个 qrc 图标/图片）

```
qrc:/TimeLine/resources/ToolBar/…
qrc:/TimeLine/resources/…（其余见 kernel\\_scratch\\timeline-params.md）
```

---

## 5. 拿到了什么、没拿到什么

| 项 | 状态 |
|---|---|
| 吸附的完整类层次（UI→VM→Model→Param→Req） | ✅ 全拿到（80 个标识符）|
| 吸附参数载体 `AVMainTrackAdsorbParam` | ✅ 名字确认 |
| 吸附阈值参数存在性（`kSegmentAdsorbedDistance`） | ✅ 确认存在 |
| 吸附提示线高度 `kAdsorbLineHeight` | ✅ 确认 |
| 吸附的**数值**（多少像素/多少帧内吸附） | ❌ 在常量池里，需反汇编求值 |
| 候选优先级算法 | ❌ 在 `AVMainTimeLineAdsorbModelImpl` 实现里，需反汇编 |
| 吸附 QML 源码（`MainTimeLineTrackAudioAdsorb.qml` 内容） | ❌ 不在明文区；gzip/zlib 魔数全是偶然字节串（2599/26386 个候选，0 个可解） |
| 时间线 QML 内容是否以字节码存在 | 【推断】是（明文区 28 MB 里熵 7.35–7.84、可打印率 44–63%，混合了字节码与资源）|

---

## 6. 下一步要数值，只有两条路

1. **反汇编** `VECreator.dll` 里 `AVMainTimeLineAdsorbModelImpl` 的构造函数/参数初始化（需要 Ghidra 12.2+）。
2. **动态**：在进程里读 `AVMainTrackAdsorbParam` 实例（需要注入/调试，剪映对调试有检测——见 `SECURITY-MECHANISM.md`）。

两条都需要工具或进程，本轮已有的静态产出到此为止。
''')
w.close()
print('written', os.path.getsize(out))
