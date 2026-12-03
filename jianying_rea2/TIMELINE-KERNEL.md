# 剪映时间线内核原理（轨道 / 时间 / 吸附 / 双模型）

> 目标：JianyingPro 11.6.0.14552
> 样本：`User Data\Projects\com.lveditor.draft\批量剪辑视频`（明文 `draft_info.json` 295,636 B；1920×1080@30；64.03 s；video 25 段 / text 43 段 / audio 2 轨 10 段）
> 实验副本：`local://snaptest`（`draft project duplicate` 生成，可随时删）
> 符号来源：`videoeditor.dll` 导出表 32,996 条 MSVC 修饰名（可直接读命名空间/类/方法）
> 分档：【实测】有数据或命令返回；【符号】从导出名直读；【推断】由前两者推出，未直接验证

---

## 0. 一句话

**剪映时间线的唯一真坐标是"帧序号"（整数），微秒只是它的投影；UI 层的吸附只是"候选帧覆盖"，内核只做一件事——把任何时间值强制四舍五入到帧。**

两个独立证据：

1. 主轨 8 个片段起点 ÷ 帧长（33,333.333 µs）全是整数：0 / 79 / 223 / 322 / 402 / 472 / 657 / 687。
2. 给引擎一个非帧时间点 `2.53s`（75.9 帧），它写回 `2,533,333 µs`（= **76 帧**）；给 `1.2345s`（37.035 帧），它写回 `1,233,333 µs`（= **37 帧**）。

---

## 1. 坐标系的三层

```
① 帧序号 (int)      ← 唯一真值。鼠标 → 像素 → 帧 = round(像素 / px_per_frame)
② 微秒 (int64)      ← 落盘投影：round(帧号 × 1e6 / fps)
③ 像素              ← 纯展示：px = (µs / 1e6) × px_per_second(zoom)
```

| 层 | 维护者 | 证据 |
|---|---|---|
| 帧 | 内核 `lvve` | 【符号】`void lvve::AutoAlignDraftFrameTime(const std::shared_ptr<lvve::Draft>&)`；【实测】全部边界为整数帧 |
| 微秒 | 草稿 JSON | 【实测】`draft_info.json` 的 `target_timerange` |
| 像素 | UI（Qt 自绘，未导出）| 【推断】内核导出里几乎没有 pixel/snap 语义，只有 `getTrackPixelColor` |

实测残差（`批量剪辑视频`，50 个视频边界 + 25 个时长）：

| 指标 | 值 |
|---|---|
| 边界偏离最近帧 | max **1.67 µs**，mean 0.453 µs，>1 µs 的 11/50 |
| 时长偏离最近帧 | max **0.33 µs**，>1 µs 的 **0** |

这些不是"没对齐"，正是 `round(帧号 × 1e6 / 30)` 的取整残差。

推论【推断，被数据支持】：**缩放（zoom）不改任何落盘值**，只改 `px_per_frame`。所以不同机器上同一操作产出的草稿字节一致，且放大到极限也拖不出半帧。

---

## 2. 轨道模型：两套视图（这是最容易反的一条）

### 2.1 同一个草稿目录里有**两个不同粒度的模型**

同一个 `snaptest` 目录里同时躺着两份东西：

| 文件 | 性质 | video 轨的组织 |
|---|---|---|
| `draft_info.json`（295,636 B，明文）| UI 编辑视图 | **25 个独立段** |
| `Timelines\B4903C74-…\draft_content.json` | 引擎视图（权威）| **1 个 video 节点，64,033 ms**（= 整条主轨）|

【实测】引擎投影（`lyra-cli draft extract --scope full`）返回：

```
节点类型分布: {draft:1, track:3, video:1, effect:3, audio:4, text:43}
video A7716AA8-542  timeline={'start.ms':0, 'duration.ms':64033, 'end.ms':64033}
```

主轨在引擎眼里**是一条连续的"链"**，`draft_info.json` 里的 25 段是 UI 侧的切点视图。

### 2.2 切一刀就露馅：链是可以被切开的

【实测】在 `snaptest` 上切主轨：

```
$ host-lyra.cmd draft segment split --ref local://snaptest \
    --seg-id A7716AA8-542C-4a1d-BD2E-4CE50846DB4D --points 2.53s
→ update  A7716AA8  duration=2533333  start=0
  add     6D2E339A  duration=61500000 start=2533333
$ host-lyra.cmd draft extract --ref local://snaptest --scope full
→ video 节点数变成 2：2533ms + 61500ms
```

（顺带：`split` 不带 `--ref` 会拿环境里的默认 ref，报 `draft not found: local://DSH-erju-v3-2110` —— 这是它读 `LYRA_CLI_*` 环境变量的行为，不是 bug。）

所以：**主轨 = 一条被切点串联的链（compound chain）**，不是"平铺的段数组"。导出符号里对应的东西：

```
?GetSegmentFromCombination@DraftQuery
?getAllCombinationSegment@DraftQuery
?bind_freeze_segment_to_group_if_contained@DraftQuery
?bind_freeze_segment_to_first_contained_group@DraftQuery
?generate_freeze_group_infos@DraftQuery
?clearEmptyGroup@DraftQuery
```

`combination` / `group` / `freeze_group` 这组符号就是"链 + 冻结组"的模型入口。

### 2.3 主轨 vs 副轨（实测差异，这就是"磁吸"的物理形态）

| | 主轨（`type=video` 第一轨）| 副轨（音频/文字）|
|---|---|---|
| 相邻段间隙 | **非零 0/24，严格首尾相接** | 任意间隙 |
| 对齐对象 | 帧网格 + 相邻段 | 帧网格（+ 语音边界）|
| 谁保证闭合 | `?multiMoveCloseGapSegments@MultiChoiceClient` | 无闭合义务 |

实测三条轨道（`批量剪辑视频`）：

```
video  segs=25  间隙非零 0/24   min=0        max=0
audio#0 segs=4  间隙非零 2/3    min=0        max=25033333
audio#1 segs=6  间隙非零 5/5    min=900000   max=28400000
text   segs=43 间隙非零 32/42  min=-1       max=866667
```

`text` 的 **-1 µs** 是浮点残差导致的轻微重叠，说明副轨允许重叠/紧贴。

**结论：主轨是"无隙链"，副轨是"自由定位层"。** 这不是 UI 特效，是落盘不变量——主轨留空洞在数据上不可能存在。

### 2.4 编辑原语的 API 面（`MultiChoiceClient`，12 个方法全在）

```
multiMoveSegments            普通多选移动
multiStepMoveSegments        按步进移动
multiMoveCloseGapSegments    移动后闭合间隙     ← 主轨磁吸的实现
multiTrackModeMoveSegments   跨轨移动
multiPasteSegments           粘贴
multiPasteMoveSegments       粘贴并移动（不覆盖）
multiVisibleSegments         可见段（视口裁剪）
multiRuntimeVisibleSegments  运行时可见段
rippleDeleteSegments         波纹删除
rippleMoveSegments           波纹移动
multiCopySegments            复制
```

`ripple*` 与 `closeGap*` 的存在说明：**"删除后不留洞"和"移动后不留洞"是两套独立实现**，都作用于主轨链。

---

### 2.5 三条反直觉的存储机制（来自 `draft\DRAFT-MODEL.md` 实测，直接影响"你以为的轨道"）

**① `draft.duration` = 所有轨道里最大的 end，不是主轨求和**

| 草稿 | 主轨末段 end | 字幕轨末段 end | `draft.duration` |
|---|---|---|---|
| `2.陪玩乱玩梗直接飞升` | 1,070,000,000 µs | 1,070,220,000 µs | **1,070,220,000** |

在 `视频切片` 上做的删除实验：删掉主轨末段（5.7 s），`duration` 只从 894,633,323 掉到 894,600,000 —— **只短 33,323 µs**，因为文字轨的 894.6 s 接着当"最长"。
→ 按"主轨求和"理解会算错 5.667 s。总时长是**全轨道 max(end)**。

**② 素材表的去重键是 `material.id`，不是源文件**

`视频切片` 的 433 段共享 1 条 `materials.videos`（1911 s 素材切 433 刀），看着像"按源去重"。
但 `2.陪玩乱玩梗直接飞升` 用 **294 条 `materials.videos` 只服务 2 个源文件**（唯一 path=2、唯一 material_name=2、唯一 id=294）。
→ `material.id` 是**每次把素材卡插入时间线时现铸的**；素材表膨胀来自"插入动作次数"，不来自文件数量。

**③ `extra_material_refs` 是定长位置槽位表，不是无序集合**

引擎体里各片段的槽位顺序固定：

```
video 6 槽：[0]speeds  [1]placeholder_infos  [2]canvases
            [3]sound_channel_mappings  [4]material_colors  [5]vocal_separations
audio 4 槽：[0]speeds  [1]…  [2]…  [3]…
text  1 槽
```

而 `draft_info.json`（旧代数 L45）里 video 段**恒 1 槽**——它缺 11 张表，连 `placeholder_infos` 都没有。
→ **往这个数组末尾 append 第二个元素，等于往 `placeholder_infos` 槽里塞东西**，写进去的 id 谁也解析不到。这是外部写草稿最容易踩的坑。

补充两条实测：`track.flag` / `track.attribute` 在 31 条真实轨道上**全 0**，引擎体根本不落这两个键（`lyra extract` 投影出来的 `flag` 是派生值）；`lyra extract` 只有 `--scope full` 能拿到属性与布局，`attribute` / `layout` / `identify` 三个 scope 直接返回 `-100154 extract failed`。

---

## 3. 吸附（snapping）：两级，职责分离

### 3.1 API 面证据：引擎**没有**吸附参数

`lyra-cli draft segment <move|time-range|split> --help` 的全部时间参数：

```
move       --start <duration>    绝对起点，必须带单位 us/ms/s/min（裸数字和 m 非法）
           --offset <duration>   相对当前起点的有符号偏移
time-range --in / --out / --in-offset / --out-offset / --duration
split      --points <duration-list>  [--absolute]
```

**没有 `--snap` / `--align` / `--magnet` / `--threshold`。** 引擎只接受最终时间值。

| 层 | 负责什么 | 机制 |
|---|---|---|
| UI（Qt，未导出）| **吸附决策** | 鼠标 → 帧号；若距候选帧号 < 阈值，用候选覆盖 |
| 内核（`lvve`）| **帧量化** | 收到任意 µs，`round` 到最近帧后落盘 |

### 3.2 内核量化是强制的（两次实验，改的都是副本）

帧长 = 1e6/30 = 33,333.333 µs。

| 输入切点 | ÷ 帧长 | 引擎写回的 duration | 折算 | 结论 |
|---|---|---|---|---|
| `2.53s` | 75.900 帧 | **2,533,333 µs** | 76 帧 | 向上取整到最近帧 |
| `1.2345s` | 37.035 帧 | **1,233,333 µs** | 37 帧 | 向下取整到最近帧 |

**你给 2,530,000 µs，引擎存 2,533,333 µs。** 输入被强制改写。

再来一条精度陷阱：`extract` 投影把 µs **截断**成整数 ms，所以看到的 `start.ms=2533`、`frames=75.99` 是 `2533333 // 1000` 的显示损失，不是模型误差。

### 3.3 吸附的候选集：用数据反推

吸附决策在内核里查不到符号（全 DLL 里 `snap` 仅 6 次命中，全是 `TaskSnapshot` / `AlgorithmCacheProgressSnapshot` 这类无关词）。但"谁吸到了谁"可以量：拿每条副轨的边界去撞视频切点（容差 ±2 µs）。

实测（26 个视频切点）：

| 对象 | start 命中切点 | end 命中切点 | 解读 |
|---|---|---|---|
| audio#0（4 段）| **4/4** | **4/4** | 100% —— 配音/配乐默认吸画面切点 |
| audio#1（6 段）| 0/6 | 0/6 | 音效自由摆放，不参与画面吸附 |
| text（43 段）| 16/43 ≈ 37% | 10/43 ≈ 23% | 主要跟**语音边界**，只有部分撞上画面切点 |

→ **候选集是按轨道类型分层的，不是全局统一**。字幕走的是另一条对齐链（ASR 词边界），对应导出符号：

```
?AudioAlignManager@lvve              （音频对齐管理器）
?alignMusicToDraft@AiMomentClient    （音乐自动卡点对齐草稿）
?alignMaterialTimeRange@ScriptVideoClient
?alignMusicTimeRange@ScriptVideoClient
```

### 3.4 落点不是"最近值"，是"插入下标"

内核没有 `snapToNearest()`，它有的是**插入位置决策**：

```
?find_target_index_to_insert@DraftQuery       ← 新段插入到数组第几位
?findTargetIndex@DraftQuery
?findTargetTrackIndex@DraftQuery
?FindTargetTrackIndexWithNewTimeRange@DraftQuery  ← 给时间区间，落在哪条轨
?find_segment_index@DraftQuery
```

**吸附的终点是数组下标，不是浮点时间。** 这解释了：拖到两段交界处，段要么整体并入前一段，要么插在后一段——不存在"插一半"。

### 3.5 吸附的连锁

```
吸附(帧对齐) → 插入下标重算 → 重叠/空洞检测 → 闭合 or 波纹 → 再帧对齐 → 生成 patch
```

### 3.6 只提交脏节点：撤销不是回放

```
?dirty_node_to_patch_json  293 个导出    ← 只把脏节点序列化成 patch
?patch_from_json           293
?get_escape_history_nodes  293           ← 撤销逃逸栈
?set_escape_history_nodes  293
?restore_by_diff           293           ← 按 diff 恢复
?get_all_nodes  559   ?get_is_dirty 559
?deep_copy_raw  558   ?get_stash_copy 558   ?restore_from 558   ?restore_to 558
?deep_copy      478
```

机制：每个节点带 dirty 标记 + stash 拷贝；撤销走 `restore_by_diff` + escape history，**不是操作回放**。这也是"改一处只提交一处"的实现，解释了为什么大草稿（4000 万字符级 JSON）编辑仍然不卡。

---

## 4. 播放头与预览（`lvve::PlayerWin`，133 个方法）

```
?CurrentTime                     播放头位置
?GenerateFrameTime               把时间线在区间内展开成"帧 → 段/源"映射表
?InnerSeek / ?PreviewSeek        精确跳转 / 拖动预览跳转（可跳中间帧）
?FlushSeekCmd
?GetSpecificTimeImageAsync / ?GetSpecificFramesAsync / ?CancelSpecificFramesAsync
?GetSpecificTimeUIImageAsync
?GetPlayFrameRate / ?OnPlayFPS / ?IsInPreview / ?IsRefreshing
?RegisterFirstFrameRendered / ?RegisterBeginActionRendered / ?RegisterClipDecoderInfoCallback
```

**播放头是帧号，不是时间。** `GenerateFrameTime` 生成"第 N 帧取哪一段的第几帧"的映射表——这就是变速、静帧、抽帧、倒放能在同一条时间线上共存的原因：每帧独立解析来源。拖动进度条走 `PreviewSeek`（可丢帧），松手走 `InnerSeek`（精确），对应体验上的"拖动模糊/松手清晰"。

---

## 5. 多时间线与草稿索引（打不开的根因）

### 5.1 `Timelines\` 的机制

```
MultiTimelineContext: allTimelines / currentTimeline / mainTimelineId / catchTimelineTid
                      findTimelineDataBySegmentId / findTimelineItem
                      pushBackDraft / removeTimelineItem
                      updateCurrentTimeline / updateMainTimeline / updateTimelineTid
draft_store:          MultiTimelineContext / MultiTimelineCommonResult / VDraftStore
                      VVirtualStore / VStoreWrapper / VDraftIOFactoryBase / kv_json
```

一个草稿目录 = 多条时间线；`mainTimelineId` 指主时间线，`currentTimeline` 是当前编辑的那条，`timeline_layout.json:activeTimeline` 记住"你上次在编哪条"。`findTimelineDataBySegmentId` 支持跨时间线按段 id 找归属。

### 5.2 `root_meta_info.json` 的 `draft_json_file` 决定"读哪份"（实测故障）

同一台机器上两个草稿，一条能读、一条报错，差异只在索引指向：

| 草稿 | `root_meta_info.json` 的 `draft_json_file` 指向 | `lyra-cli draft extract` 结果 |
|---|---|---|
| `批量剪辑视频`（用户原生）| `…\com.lveditor.draft\批量剪辑视频\draft_content.json`（根目录旧镜像，233,928 B 密文）| **失败** `-100136 draft json content is empty, maybe the file is broken or lost` |
| `snaptest`（`duplicate` 生成）| `…\snaptest\Timelines\B4903C74-…\draft_content.json` | **成功**，正常返回 52 个节点 |

→ 根目录那份 `draft_content.json` 是无效旧镜像；**权威是 `Timelines\<activeTimeline>\draft_content.json`**。
（上一轮已知"引擎只读写 Timelines 那份"，这轮给出了**失败证据**和**索引字段级根因**。）

**注册规则（外部生成草稿必须遵守）**：
```
root_meta_info.json: all_draft_store[].draft_json_file
  = <草稿目录>\Timelines\<timeline_layout.json:activeTimeline>\draft_content.json
```

`root_meta_info.json` 结构（实测）：`{all_draft_store:[{draft_id, draft_fold_path, draft_json_file, draft_cover, …}], root_path}`。
用户机器上这份文件会被剪映频繁重写（实测 18 小时内从 9,255 B/6 条变成 1,486 B/3 条），并发操作时会返回降级 warning `-100140 failed to update root_meta_info.json`（副本照样生成）。

---

## 6. 确定性边界

| 结论 | 档位 |
|---|---|
| 内部坐标是帧号，微秒是投影 | 【实测】整数帧 + 【符号】`AutoAlignDraftFrameTime` |
| 引擎强制把任意时间四舍五入到帧 | 【实测】2.53s→76 帧、1.2345s→37 帧 |
| 主轨 = 无隙链；副轨 = 自由层 | 【实测】间隙统计 + 【符号】`multiMoveCloseGapSegments` |
| 主轨在引擎里是 1 个链节点，`draft_info.json` 里是 N 段 | 【实测】同目录双视图 + split 后变 2 节点 |
| 音频轨默认吸画面切点，字幕跟语音边界 | 【实测】100% vs 37% |
| 落点是插入下标而非最近值 | 【符号】`find_target_index_to_insert` 等 |
| 撤销 = diff 恢复 + escape history，非回放 | 【符号】`restore_by_diff` / `escape_history_nodes` |
| 播放头是帧号，`GenerateFrameTime` 逐帧解析来源 | 【符号】+【推断】 |
| 草稿能被读的前提是索引指向 `Timelines\` | 【实测】对照故障 |
| **吸附阈值（多少像素内吸附）、候选优先级权重** | **未知**：在未导出的 Qt UI 层，静态符号到不了，需要动态调试 |
| 主轨磁吸/联动开关的实现 | **未知**：同上，只有行为没有符号 |
| 双视图之间的同步谁写谁（`draft_info.json` 何时刷新） | **未知**：本轮只观察到"lyra 改 draft_content 后 draft_info 不变" |

---

## 7. 复现命令（全部脚本已留在 `jianying_rea2\kernel\`）

```powershell
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'

# 数据侧：帧网格 / 间隙 / 吸附命中率
python jianying_rea2\kernel\snap_probe.py
python jianying_rea2\kernel\snap_targets.py
python jianying_rea2\kernel\view_contrast.py

# 符号侧：聚类 / 类方法
python jianying_rea2\kernel\grep_sym.py
python jianying_rea2\kernel\class_methods.py

# 引擎侧：双视图对照 + 强制量化实验（只在副本上做）
& $shim draft project duplicate --ref local://批量剪辑视频 --to local://snaptest
& $shim draft extract --ref local://snaptest --scope full
& $shim draft segment split --ref local://snaptest --seg-id <video节点id> --points 1.2345s
& $shim draft extract --ref local://snaptest --scope full
```

原始返回都留档在 `jianying_rea2\kernel\_scratch\`：
`extract-summary.json` / `extract-timeline.json` / `extract-full{,2,3,4}.json` / `split.json` / `split2.json` / `orig-full.json`（故障对照）