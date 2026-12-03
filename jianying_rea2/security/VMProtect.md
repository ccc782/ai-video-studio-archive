# VECreator.dll 的 VMProtect + Detours 与逆向可行性（实测）

> 时间：2026-11-24 17:4x，剪映运行中（pid 34880，VECreator 基址 `0x7fffac940000`）
> 方法：PE 段表解析 + 进程内存读取（`OpenProcess` + `ReadProcessMemory`）
> 分档：【实测】

---

## 0. 一句话

**界面与时间线的实现代码在 `VECreator.dll`，而这个 DLL 被 VMProtect 虚拟化保护**——`.vmp0/.vmp1/.vmp2` 三段共约 19 MB，另有 Detours 的 `.detourc/.detourd`。
所以：**静态反汇编（无论 capstone 还是 Ghidra）看不到吸附逻辑；动态读内存可以，但 QML 已被编译成字节码，源码不在内存里。**

---

## 1. 段表实测（六个二进制的对比）

| 二进制 | 段 | VMProtect | Detours |
|---|---|---|---|
| **VECreator.dll** | `.text .rdata .data .pdata .qtmetad .detourc .detourd .vmp0 .vmp1 .vmp2 .rsrc .reloc gpS` | **`.vmp0 .vmp1 .vmp2`** | **`.detourc .detourd`** |
| cccreator.dll | `.text .rdata .data .pdata __nv_mod __nv_rel .nvFatBi .nv_fatb .detourc .detourd _RDATA .rsrc .reloc` | 无 | **`.detourc .detourd`** |
| videoeditor.dll | `.text .rdata .data .pdata .rsrc .reloc` | 无 | 无（**干净**）|
| lens.dll | `.text .rdata .data .pdata .nv_fatb … _RDATA .rsrc .reloc` | 无 | 无 |
| JianyingPro.exe | `.text .rdata .data .pdata .rsrc .reloc gpS` | 无 | 无 |
| avcodec-61.dll | `.text .rdata .data .pdata .idata .00cfg .rsrc .reloc` | 无 | 无 |

### 尺寸（VECreator）

```
.vmp0  vsize 0x077782b  ≈  7.5 MB
.vmp1  vsize 0x0018748  ≈  0.1 MB
.vmp2  vsize 0x0aac964  ≈ 10.9 MB
.detourc vsize 0x21c0
.detourd vsize 0x18
.qtmetad vsize 0xe15   ← Qt 专用元数据段
gpS      vsize 0x1000  ← gp 安全组件段
```

---

## 2. 这解释了三个之前卡住的现象

| 现象 | 原因 |
|---|---|
| 对 `kSegmentAdsorbedDistance` 字符串做全 `.text` xref 扫描，**命中 0** | 引用它的代码在 `.vmp*`（虚拟化），不在 `.text` |
| QML 明文区 28 MB 里 `Adsorb` 命中 **0** | 时间线 QML 内容在 `.vmp2`，不在明文区 |
| `1f 8b` 2599 处、`78 9c` 26386 处**无一能解压** | 这些是 `.vmp*` 段里的随机字节，不是压缩流 |

→ **静态路线（含 Ghidra）对 VECreator 的 TimeLine 实现无效**：Ghidra 打开只会看到 VMProtect 的 dispatcher，反编译不出一条有效语义。

---

## 3. 动态读内存：可行（实测）

```
OpenProcess(PROCESS_VM_READ|QUERY_INFORMATION, pid=34880) -> handle 340，err 0
EnumProcessModules -> 276 个模块
VECreator base = 0x7fffac940000
ReadProcessMemory(VECreator+0x9848ece-0x40, 128) -> OK，读到
  ioForCanvas.kZoomFitMarginForCanvas.kCursorSeekPositionMaxRatio
  .kSegmentAdsorbedDistance.kDoubleClickInterval.kDefaultImageDurat…
```

**结论**：`gp.dll` 的反调试**没有拦被动读内存**（`IsDebuggerPresent`/`NtQueryInformationProcess` 只针对调试器，`ReadProcessMemory` 不是调试行为）。
→ 只要不 `DebugActiveProcess`、不注入、不设断点，读内存是通的。

---

## 4. 内存里读到的实现级日志串（这是本轮最实的收获）

在 `VECreator.dll` 的 74.7 MB 可读区域里，含 `Adsorb` 的区块有 3 个。抽出的内容：

```
MainTimeLineCanvasModelImpl::updateTrackLayout
MainTimeLineCanvasModelImpl::updateSelectedSegments
MainTimeLineCanvasModelImpl::setPixelSize
MainTimeLineCanvasModelImpl::updateAdsorbBottom
click_zoom_to_fit / shortkey_zoom_to_fit
track load : start! / add track models! / update layout! / update contentxy!
MOVE_SEGMENT / MULTI_MOVE_ACTION / MULTI_TRACK_MODE_MOVE_ACTION
selected_segs_ selectedSegChangedChanged
oprate_type / oprate_time / zoom_count
mutisegment_optimizing_enable_
qrc:/TimeLine/track/MainTimeLineTrackAudioAdsorb.qml
(%s:%d,%s) create adsorb track
(%s:%d,%s) create adsorb track failed
(%s:%d,%s) get adsorb track vm failed
```

### 由此确定的机制

| 结论 | 证据 |
|---|---|
| 吸附轨是**运行时动态创建**的 QML 组件 | `create adsorb track` / `create adsorb track failed` + 紧跟 `qrc:/TimeLine/track/MainTimeLineTrackAudioAdsorb.qml` |
| 吸附区有独立的"底部吸附"实现 | `updateAdsorbBottom` |
| 时间线的缩放是 `setPixelSize` + `updateTrackLayout` + `update contentxy` | 日志串直出 |
| 移动操作分三种枚举 | `MOVE_SEGMENT` / `MULTI_MOVE_ACTION` / `MULTI_TRACK_MODE_MOVE_ACTION` |
| 存在"多段优化"开关 | `mutisegment_optimizing_enable_` |
| 埋点带 `zoom_count` / `oprate_type` / `oprate_time` | 同上 |

---

## 5. 为什么还是没拿到"吸附距离"的数值

三条都试过了：

| 路线 | 结果 |
|---|---|
| 静态 xref → 属性表 → 成员偏移 → 构造函数常量 | ✗ 构造函数在 `.vmp*` 里 |
| 内存里找 QML 源码（`Adsorb` + `property`/`function` 同区） | ✗ 命中 2 处都是日志格式串，**QML 已编译成字节码**，源码不在内存 |
| 内存里扫 double 常量池 | ✗ 无结构锚点，盲扫等于猜 |

### 要拿到数值，只剩两条

1. **注入 hook**（frida / 自写 DLL）挂 `AVMainTimeLineAdsorbModelImpl` 的 getter，或 hook `updateAdsorbBottom` 读参数结构 —— 需要绕过 gp 的注入检测（`inject_check_enable=1` 已开，但**黑名单只有 5 个模块**，见 `SECURITY-MECHANISM.md`；且 `inject_sign_check=0`，不验签）。
2. **解 VMProtect**（虚拟化还原）—— 成本极高，不建议。

### 更省的一条"旁路"

**行为测量**：吸附阈值可以在 UI 上量出来。把片段拖到接近切点的不同距离，记录"从多少像素开始吸附"。这不需要任何注入，只需要能操作鼠标与读草稿落点。
代价：需要真人拖几次，或写 SendInput 盲拖（无视觉反馈，容易误操作）。

---

## 6. 结论

- **VECreator 是 VMProtect 保护的**，时间线/吸附的实现代码静态拿不到，这是硬边界，不是工具问题。
- **`videoeditor.dll` 是干净的**（无壳无 hook），所以草稿/加密/渲染那层的静态逆向一直是有效的——这与之前几轮的结果完全自洽。
- 动态读内存可行且已被 gp 放行，但**字节码化让"读源码"这条路失效**；要数值必须注入 hook。
- 相比之下，**吸附的类层次、参数名、动作 key、提示线组件**都已经拿到（见 `TIMELINE-ADSORB.md`），剩下的只是"几个数字"。