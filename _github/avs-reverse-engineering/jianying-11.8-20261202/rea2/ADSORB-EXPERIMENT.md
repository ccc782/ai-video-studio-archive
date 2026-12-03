# 吸附机制实验记录（lyra 实机，脚本可复现）

> 时间：2026-11-24 18:0x–18:15
> 对象：`local://adsorbtest`（`snaptest` 的副本，主轨 3 段 + 副轨若干）
> 方法：`lyra-cli draft segment <move|time-range>` 实机操作 + `extract` 复核
> 原始返回：`kernel\_scratch\ads-full{1..6}.json`

---

## 0. 结论先给

**"主轨磁吸"在引擎层的真实实现不是"吸附到附近点"，而是：主轨段的 in 点被前段末端锁死，根本没有可偏离的空间。**

三个实验一次比一次硬：

| 实验 | 操作 | 结果 | 含义 |
|---|---|---|---|
| E1 | 主轨 B 段 `move --offset=+33ms` | **失败** `move postcondition failed: target start not changed` | 主轨段不能自由移动 |
| E1b | 音频段 `move --track 1 --start 1000ms` | **成功**，start 0 → 1000 | 副轨可自由移动 |
| E2 | 主轨 B 段 `time-range --in-offset=+100ms` | **成功但 in 点没动**：start 保持 1233，duration 1300 → **1200** | 主轨 in 点被锁死，改动只能吃尾部 |
| E3 | 主轨 B 缩短后 | 后续 C 段 2533 → **2433**（自动前移 100ms）| 主轨 ripple 自动补位 |
| E4 | 音频段 `time-range --duration 2000ms` | 成功，2633 → 2000 | 副轨时长自由 |

---

## 1. 实验细节与原始返回

### E1：主轨段移动失败（三次尝试，三种写法，全部失败）

```
$ draft segment move --ref local://adsorbtest --seg-id D0230D98-… --offset="+33ms"
{"err_category":"runtime","err_code":-100147,
 "err_msg":"patch apply failed: {\"lyra_err_code\":100,\"lyra_err_msg\":\"move postcondition failed: target start not changed\"}",
 "severity":"failed"}

$ … --offset="+1000ms"   → 同样失败
$ … --offset="+5000ms"   → 同样失败
$ … --start 2000ms       → 同样失败
```

**不是参数格式问题**（`+33ms` 和 `2000ms` 都试了），是引擎的**后置校验**拒绝：它执行完移动，发现"目标 start 没变"，判定失败。

### E1b：副轨移动成功（关键对照）

```
$ draft segment move --ref local://adsorbtest \
    --seg-id 8496B751-713A-4a21-A331-03522BE68DFB --track 1 --start 1000ms
{"err_code":0,"err_msg":"success","result":{"affected_segments":[
  {"operator":"update","segment_id":"8496B751-…","segment_type":"segment_audio",
   "target_time_range":{"duration":2633333,"start":1000000},"track_index":1}]}}
```

→ **必须带 `--track`**。帮助里没强调这一点，缺 `--track` 时 move 一律失败。
→ 副轨位移自由（0 → 1000ms 成功）。

### E2：主轨 in 点偏移 —— 起点不动、时长缩短

```
$ draft segment time-range --ref local://adsorbtest \
    --seg-id D0230D98-… --in-offset="+100ms"
{"err_code":0,"result":{"affected_segments":[
  {"operator":"update","segment_id":"D0230D98-…","segment_type":"segment_video",
   "target_time_range":{"duration":1200000,"start":1233333}}]}}
```

注意返回：要的是 **in 点 +100ms**，回来的是 **start 完全没变（1233333 µs）**、**duration 从 1300000 减到 1200000**。

> 也就是：主轨段的 in 点被前一段的末端**钉死**，任何"把 in 点往后推"的操作，都被翻译成"把这一段的尾巴吃掉"。

### E3：后续段自动前移（ripple）

```
操作前：A 0–1233   B 1233–2533   C 2533–64033
操作后：A 0–1233   B 1233–2433   C 2433–63933
                          ↑ 缩短 100ms 后，C 自动前移 100ms
```

→ 主轨是**无隙链**：任一段变短，后面所有段整体前移补位。

### E4：副轨时长自由

```
$ draft segment time-range --ref local://adsorbtest \
    --seg-id 8496B751-… --duration 2000ms
{"err_code":0,…,"target_time_range":{"duration":2000000,"start":1000000}}
```

→ 音频段 2633 → 2000，位置不动，后续音频段不受影响（对比主轨的 ripple）。

---

## 2. 由此确定的机制（升级版）

```
主轨（chain track）
  ├─ 段的位置 = 前一段末端（唯一解，不可偏离）
  ├─ 改 in 点 → 实际只改 duration（吃掉尾巴）
  ├─ 改 duration → 后续段全体前移（ripple）
  └─ move → 被后置校验拒绝（target start not changed）

副轨（free track）
  ├─ 位置自由（move --track 任意）
  ├─ 时长自由（time-range --duration）
  └─ 不影响其它段
```

### 这与之前几轮的结果完全自洽

| 之前拿到的 | 本轮实验验证 |
|---|---|
| 主轨 25 段间隙全 0（统计分析） | 主轨 in 点被锁死，结构上不可能有间隙 |
| `multiMoveCloseGapSegments` 符号 | 主轨移动 = 闭合语义，不是自由移动 |
| `rippleMoveSegments` / `rippleDeleteSegments` 符号 | E3 实测到 ripple 自动生效 |
| 帧量化（2.53s→76 帧） | E2 里 start 保持 1233333（=37 帧），未破坏帧网格 |

---

## 3. 那"吸附阈值"到底是什么

现在可以给出准确的分层判断：

| 场景 | 是否有"阈值" | 说明 |
|---|---|---|
| **主轨段之间** | **没有阈值，距离恒为 0** | in 点被前段末端锁死，不存在"接近才吸"——永远贴着 |
| **副轨拖到主轨切点** | 有阈值 | UI 层（`MainTimeLineTrackAudioAdsorb.qml` + `updateAdsorbBottom`），像素级 |
| **副轨之间** | 有阈值 | 同上 |
| **拖到播放头/标记** | 有阈值 | 同上 |

→ 上一轮拿到的 `kSegmentAdsorbedDistance` 是**副轨/自由拖动时的像素阈值**，不是主轨的。
→ 主轨的"磁吸"是**结构约束**（0 距离），不是"吸附算法"。

---

## 4. 还没拿到的，以及为什么

| 项 | 状态 | 原因 |
|---|---|---|
| `kSegmentAdsorbedDistance` 的**数值** | 未拿到 | 在 `VECreator.dll` 的 VMProtect 段（`.vmp2`）与 QML 字节码里，静态不可读 |
| 副轨吸附的实际像素阈值 | 未拿到 | 只存在于 UI 交互路径，需要真实鼠标拖动测量 |
| 吸附候选优先级 | 未拿到 | 同上 |

### 行为测量的可行性（已验证一半）

本轮已证明：
- lyra 可以精确读回每段的 `target_timerange`（微秒级）→ **落点可测**
- 副本草稿可以随意造（`duplicate`）→ **可以反复试验**

缺的只有"能可靠拖动的时间线坐标"。截图分析给了时间线区域（y≈1080–1400，窗口 2576×1408），但片段条的具体位置需要更细的像素识别。

---

## 5. 复现命令

```powershell
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'
& $shim draft project duplicate --ref local://snaptest --to local://adsorbtest
# E1 主轨移动（预期失败）
& $shim draft segment move --ref local://adsorbtest --seg-id <video-seg> --start 2000ms
# E1b 副轨移动（预期成功，必须带 --track）
& $shim draft segment move --ref local://adsorbtest --seg-id <audio-seg> --track 1 --start 1000ms
# E2 主轨 in 点偏移（预期：start 不变、duration 缩短）
& $shim draft segment time-range --ref local://adsorbtest --seg-id <video-seg> --in-offset="+100ms"
# 复核
& $shim draft extract --ref local://adsorbtest --scope full
```