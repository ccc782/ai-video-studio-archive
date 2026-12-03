# 剪映专业版 11.6.0.14552 — 草稿数据模型形式化规格

> 目标：把"数据之间怎么约束、改动会连锁什么"讲透，而不是字段罗列。
> 每条结论标 `【文档原文】`（来自 `xmldraft/v1` 协议原文或官方 skill 文档）、`【实测】`（本机真实草稿里读到/跑出来的）、`【推断】`（由实测外推，未直接验证）。

---

## 0. 证据基座（先读这一节，不然下面的路径全对不上）

### 0.1 素材路径已变更【实测】

任务书给的 `<draft_root>\视频切片` 现在位于 **`.recycle_bin\视频切片`**。`11月21日`、`11月23日`、`1.飘柔直接宣告倒闭_八卦线`、`打手洗号`、`2.陪玩乱玩梗直接飞升` 同在里面。草稿根目录下当前活跃的只有 `11月24日`、`批量剪辑视频`、`snaptest`。

```
C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\
├─ .recycle_bin\视频切片\draft_info.json        4,064,348 B  ← 本规格的主证据 [DI]
├─ .recycle_bin\视频切片\draft_content.json     2,399,304 B  ← 密文，读不了
├─ 11月24日\  snaptest\  批量剪辑视频\                        ← 活跃草稿
└─ root_meta_info.json                                        ← 草稿注册表
```

### 0.2 文件族与加密状态【实测】

对 6 份草稿的 11 类文件逐字节看首字节（`{` = 明文 JSON）：

| 文件 | 明文 / 总数 | 说明 |
|---|---:|---|
| `draft_info.json` | **5 / 6** | 明文全量草稿。只有 `1.飘柔…` 那份是密文 |
| `draft_content.json`（根） | **0 / 11** | 全部是 base64 流密码密文 |
| `subdraft\<uuid>\draft_content.json` | **100%** | 明文引擎体 |
| `draft.extra` | 0 / 11 | 自定义 TLV 头 + base64 密文 + 4 字节尾 |
| `draft_meta_info.json` | 4 / 6 | 草稿列表元信息，明文 |
| `draft_settings` | 明文 INI | 生命周期计数 |
| `key_value.json` | 明文 | 素材元数据缓存 |
| `timeline_layout.json` | 明文 | 多时间线的 UI 布局 |
| `draft_virtual_store.json` | 明文 | 素材面板虚拟列表 |
| `attachment_*.json` | 明文 | 各功能的草稿级附件 |
| `.backup\**\*.bak` | 混合 | **有明文！见 0.4** |

→ **写入路径的密码学不必碰。** `draft_info.json` 就是明文全量，`subdraft\*/draft_content.json` 是明文引擎体。

### 0.3 三代 schema 同时存在【实测】

| 代号 | 载体 | 顶层键 | materials 表 | 特征 |
|---|---|---:|---:|---|
| **L45** | `draft_info.json` | 29 | 45 | 写实默认值；`extra_material_refs` 只有 1 槽；`videos` 按 id 去重 |
| **E56** | `draft_content.json` / `.load.bak` | 36 | 56 | 落盘稀疏（省略默认值）；`extra_material_refs` 满槽（video 6 / audio 4 / text 1）；`videos` 同 id 多副本 |
| **TPL** | `template-2.tmp` / `template.tmp` | 36 | 56 | 空草稿骨架：`tracks: []`、`duration: 0`、`canvas 0×0`、`new_version "75.0.0"` |

`L45 ∪ E56` 差集【实测】：

```
E56 有、L45 无（7 个）：draft_type, function_assistant_info, is_drop_frame_timecode,
                        lyrics_effects, mixed_track_mode_on, smart_ads_info,
                        uneven_animation_template_info
L45 有、E56 无：无
```

表集合差集【实测，`draft_info.json` vs `template.tmp`】：L45 缺这 11 张表 ——
`ai_generate_holders, ai_text_effects, audio_pannings, audio_pitch_shifts, digital_human_model_dressing, hsl_curves, manual_beautys, placeholder_infos, video_radius, video_shadows, video_strokes`。

**这 11 张里 `placeholder_infos` 是关键**：E56 里每个 video/audio 段都挂一个 `placeholder_infos` 引用，L45 里连表都不存在 —— 这就是 1 槽 vs 6 槽的根因。

### 0.4 明文引擎体的突破口【实测】

`snaptest\.backup\B4903C74-…\20261123230346_c7f884109e53f04853ea08821c6d592f.load.bak`
= **119,812 B 明文引擎体**，且与同目录 `draft_info.json` 是**同一快照**：
78 个 segment id（video 25 + audio 10 + text 43）逐一相同、顺序相同。

由此第一次拿到了 L45 与 E56 在**同一时刻**的并排对照，第 5 节的对照表是这么建起来的。

`.backup` 一轮完整的写盘周期【实测，`timeline_backup_manifest.json`】：

```
20261123230346  …c7f884….load.bak    明文 119,812 B   ← load 时快照
20261123230347  …7c37c7….save.bak    密文 160,520 B
20261123231524  …67e68a….save.bak    密文 213,584 B   ← 中途编辑（25 段被切成 3 段）
20261123232343  …021e8c….close.bak   密文 233,928 B   ← 关盘，= 当前 draft_content.json
```

---

## 1. 引用模型

### 1.1 三层结构

```
draft
 ├─ tracks[]                    ← 片段表：按"引用"复制，一刀一条
 │   └─ segments[]              ← 有 id / target_timerange / source_timerange / speed / clip
 └─ materials{}                 ← 素材表：按 id 存放，多段共享
     ├─ videos / audios / images / texts / stickers …   ← 宿主材料（1 个 material_id）
     └─ speeds / canvases / material_colors / …         ← 附属材料（extra_material_refs 引用）
```

`[DI]` 的实测规模（`draft_stats.py` 输出）：

```
顶层键 29 / materials 表 45 / tracks 2
  material_animations        条数=615   引用次数 min/med/max = 1/1/1     零引用=0
  speeds                     条数=433   引用次数 min/med/max = 1/1/1     零引用=0
  texts                      条数=615   引用次数 min/med/max = 1/1/1     零引用=0
  videos                     条数=1     引用次数 min/med/max = 433/433/433 零引用=0
  #0 type=video flag=0 attribute=0 segs=433 render_index={0:433}    tri={0:433}
  #1 type=text  flag=0 attribute=0 segs=615 render_index={14000:615} tri={1:615}
```

### 1.2 引用图

```mermaid
graph LR
  subgraph TRACKS["tracks[]  片段表（按引用复制）"]
    V0["#0 video · 433 段"]
    T1["#1 text · 615 段"]
    VS["segment<br/>id / target_timerange<br/>source_timerange / speed / clip"]
    TS["segment<br/>target_timerange / render_timerange<br/>clip / source='segmentsourcenormal'"]
    V0 --> VS
    T1 --> TS
  end

  subgraph MAT["materials{}  素材表（按 id 存放）"]
    VID["videos[0]<br/>id=b9c2cf49…<br/>duration=1911240000"]
    SPD["speeds[0..432]<br/>每段一条 · speed=1"]
    TXT["texts[0..614]<br/>content=JSON字符串"]
    ANI["material_animations[0..614]<br/>type=sticker_animation<br/>animations=[]"]
  end

  VS -- "material_id  ×433<br/>（1 行材料被 433 段共享）" --> VID
  VS -- "extra_material_refs[0]  ×1 段 1 条" --> SPD
  TS -- "material_id  ×1 段 1 条" --> TXT
  TS -- "extra_material_refs[0]  ×1 段 1 条" --> ANI

  KF["keyframe_refs[]"]
  TS -. "全部为空数组（1048 段 × 0 条）" .-> KF
  VS -. "全部为空数组" .-> KF
```

### 1.3 四条引用边的语义

| 边 | 出处 | 基数 | 归属 | 实测证据 |
|---|---|---|---|---|
| **宿主引用** | `segment.material_id` | N 段 → 1 材料（可 N:1） | 共享，**不随段删除** | `videos` 1 行被 433 段引用 |
| **附属引用** | `segment.extra_material_refs[]` | 1 段 → 1 条（1:1） | **段私有**，段删即回收 | `speeds` 433 行，每行 `min/med/max = 1/1/1` |
| **关键帧引用** | `segment.keyframe_refs[]` | 1 段 → N 条 | 段私有 | `[DI]` 1048 段全部 `[]`；顶层 `keyframes.*` 8 个数组全 `[]` |
| **轨道引用** | `track.segments[]` | 段由**所属轨道数组位置**持存 | 顺序即时间序 | 主轨 433 段按 `target.start` 单调排列 |

### 1.4 `extra_material_refs` 是**位置槽位表**，不是无序集合

这是整份规格里最容易踩崩的一条。同一份草稿、同一时刻，两种序列化的槽位数不同，但**每个位置对应哪张表是固定的**：

`[EB]` 引擎体（满槽）【实测】：

| 宿主轨道 | refs 长度 | [0] | [1] | [2] | [3] | [4] | [5] |
|---|---:|---|---|---|---|---|---|
| `video` | 6 | `speeds` | `placeholder_infos` | `canvases` | `sound_channel_mappings` | `material_colors` | `vocal_separations` |
| `audio` | 4 | `speeds` | `placeholder_infos` | `sound_channel_mappings` | `vocal_separations` | — | — |
| `text` | 1 | `material_animations` | — | — | — | — | — |

`[DI]` / `[SN]` 的 L45（稀有槽）【实测】：所有轨道的所有段，`extra_material_refs` 长度恒为 **1**，槽 [0] 依旧是上表那个表（video/audio → `speeds`，text → `material_animations`）。

**连锁影响**：往 L45 的 `extra_material_refs` 里追加第 2 个元素，等于在"`placeholder_infos` 槽"塞东西 —— 而 L45 连这张表都没有。写进去的 id 谁也解析不到。**槽位禁止按数组末尾追加，只能按类别定位写入**。

### 1.5 素材去重的真实键：`material id`，不是源文件 ← 最反直觉的一条

任务书的假设是"素材表按源文件去重、片段表按引用复制"。**前半句是错的。**

`[DI]` 视频切片：**433 段共享 1 条 videos**，素材时长 1911240000 µs（1911.24 s），成片 894.63 s —— 一条 mp4 切了 433 刀。

但全库扫描（11 份明文 `draft_info.json`）里有一份反例：

| 草稿 | `materials.videos` 行数 | 唯一 id | **唯一 path** | **唯一 material_name** | 视频段数 | 段/材料 |
|---|---:|---:|---:|---:|---:|---:|
| `视频切片` | 1 | 1 | 1 | 1 | 433 | **433.0** |
| `打手洗号` | 1 | 1 | 1 | 1 | 134 | **134.0** |
| `批量剪辑视频` | 1 | 1 | 1 | 1 | 25 | **25.0** |
| `2.陪玩乱玩梗直接飞升` | **294** | **294** | **2** | **2** | 294 | **1.0** |

`2.陪玩乱玩梗直接飞升` 用 294 条 materiales 只为 2 个源文件服务：

```
materials.videos: 294 行 / 唯一 id 294 / 唯一 path 2 / 唯一 material_name 2
tracks[0].segments: 294 段 / 不同 material_id 294
```

→ 去重键是 **`material.id`**，而 `material.id` 是**每次"把素材卡加进时间线"时现铸的**。
- 同一张素材卡上切 433 刀 → `material.id` 不变 → 1 行材料、433 条引用。
- 同一文件反复加入时间线 147 次 → 147 个新 `material.id` → 294 行材料，其中 147 对互为副本。

**这是"改动会连锁"的第一处**：素材表膨胀不来自源文件数量，来自**插入动作次数**。清理素材表的键是"同 path + 同 duration 的多行且内容等价"，不是"同 path"。

E56 里还有第三层：同一个 `material.id` 在一个数组里出现多次、**逐条内容全等**（`[EB]` 的 `videos` 有 25 行，id 全为 `ee7cf57f…`，内容 md5 全同）。这是"每个 segment 槽位持有自己那份副本"的内存展开态，落盘到 L45 时才按 id 折叠成 1 行。`check_invariants.py` 的 INV-12 就是按"同 id 副本须全等"来判的。

### 1.6 删除一个 segment 的回收算法

引用计数规则（全部来自 1.3/1.4/1.5 的实测基数）：

1. **宿主材料（`material_id` 指向的）**：`refcount > 1` → 保留不动；`refcount == 1`（本次删的就是最后一个引用者）→ 该材料整行进入待回收。**但**：这一行会被同一 path 的其他 `material.id` 顶替，所以"删行"是安全的，只损失一次重新解析。
2. **附属材料（`extra_material_refs` 里每一条）**：设计上 1:1，`refcount` 应当恒为 1 → 段删即回收该条。**实测存在悬空**，所以回收前必须先判存在性（见 1.7）。
3. **关键帧（`keyframe_refs` + 顶层 `keyframes.*`）**：1:N，按 `keyframe_refs` 里实际出现的 id 反向清。
4. **轨道**：段从 `track.segments[]` 移除后，该轨为空则整轨删除（`tracks` 是数组，删轨道 = 数组元素移除，后续轨 `render_index` 全部要 -1，见 3.4）。
5. **`draft.duration` 必须重算**（不是减），因为它是全轨最大 end，见 2.5。

可跑的实现（`_tools/gc_plan.py` 的做法，逻辑与 `draft_stats.py` 的 `refcount()` 一致）：

```python
def gc_plan(draft, seg_ids_to_remove):
    """返回 (要删的材料 id 集合, 要删的轨道下标)；不写盘。"""
    idx = {}                                     # material_id -> 表名
    for tbl, arr in draft["materials"].items():
        for m in (arr or []):
            idx.setdefault(m["id"], tbl)

    alive = {}                                   # 剩余段对每个 id 的引用次数
    for t in draft["tracks"]:
        for s in t["segments"]:
            if s["id"] in seg_ids_to_remove:
                continue
            for rid in [s.get("material_id")] + (s.get("extra_material_refs") or []) \
                       + (s.get("keyframe_refs") or []):
                if rid:
                    alive[rid] = alive.get(rid, 0) + 1

    reap = []
    for t in draft["tracks"]:
        for s in t["segments"]:
            if s["id"] not in seg_ids_to_remove:
                continue
            for rid in [s.get("material_id")] + (s.get("extra_material_refs") or []) \
                       + (s.get("keyframe_refs") or []):
                if rid and alive.get(rid, 0) == 0 and rid not in reap:
                    reap.append(rid)             # 悬空 id 也会进来，按"不存在"跳过即可

    drop_tracks = [i for i, t in enumerate(draft["tracks"])
                   if all(s["id"] in seg_ids_to_remove for s in t["segments"])]
    return reap, drop_tracks
```

`[DI]` 上跑一遍的实测量级：删掉 433 段视频里任意 1 段 →
- `videos` 行**不动**（`refcount 433 → 432`）；
- 回收 **1 条 `speeds`**（该段私有）；
- 轨道**不动**（还剩 432 段）；
- `duration` 减少该段的 `target.duration`（因为它原本是末段的话 —— 否则完全不变）。

### 1.7 回收算法不得假设引用可解析【实测】

`2.陪玩乱玩梗直接飞升` 有 **482 处悬空的 `extra_material_refs`**：

```
materials.material_animations 条数 = 0
text 轨（标题 5 + 字幕 476 + 水印 1 = 482 段）每段的 extra_material_refs[0] 都指向不存在的 id
例: 0e2007320f53474cbdf029fb3f3e0f3a / e8da65b40a9f4a60b357714c8b391982
```

这份草稿在草稿库里、能正常打开。→ **引用完整性不是引擎的硬约束**；但回收器/校验器一旦对悬空 id 调 `materials[tbl][i]` 就崩。所有遍历引用表的代码必须先 `if rid not in idx: continue`。

---

## 2. 时间模型

### 2.1 单位与字段语义

| 字段 | 单位 | 语义 | 缺失时的含义 |
|---|---|---|---|
| `target_timerange.start` | µs | 片段在**成片时间轴**上的入点 | E56 落盘时省略 = `0`【实测：`[EB]` 每轨首段都无 `start`】 |
| `target_timerange.duration` | µs | 片段在成片上占的时长 | 必填 |
| `source_timerange.start` | µs | 从**源素材内部**取用的起点 | 必填（video/audio） |
| `source_timerange.duration` | µs | 从源素材内部取用的长度 | 必填（video/audio） |
| `speed` | 倍率 | 播放速度，1 = 原速 | `1` |
| `draft.duration` | µs | **全轨最大 end**（见 2.5） | — |
| `fps` | 帧 | 画布帧率 | `30` |

XML 侧全部换毫秒【文档原文，`references/timeline.md`】：

> 所有时间属性只接受不带单位后缀的裸数字，统一按毫秒解释；us、ms、s、min、m 等单位后缀均非法。

### 2.2 三个区间，各自管一件事

| 区间 | 归属 | 含义 | `[DI]` 实测 |
|---|---|---|---|
| `source_timerange` | 视频/音频段 | 素材内部窗口 | 433 段全部有值；求和 894,633,323 µs |
| `target_timerange` | 所有段 | 成片时间轴窗口 | 433 段求和 894,633,323 µs |
| `render_timerange` | 视频/文字段 | 渲染层可见窗口（预渲染用） | 615 段全部 `{start:0, duration:0}` = 未启用 |

文字段 `[DI]` 的 `source_timerange` **全部是 `null`**（615/615），`speed` 全为 `1`。
→ **文字没有"源素材窗口"这个概念**，只有成片窗口。往文字段塞 `source_timerange` 属于违反 INV-06。

### 2.3 不变量与换算

```
①  target.duration  =  source.duration / speed
       实测：433/433 段成立（speed=1，两边相等）

②  source.end  =  source.start + source.duration  ≤  material.duration
       实测：433/433 段成立，最大 source.end = 1,666,000,000 ≤ 1,911,240,000
       文档原文：「源区间结束点 material_start + duration * speed（speed 缺省 1）
                 必须小于等于当前 ref 的真实素材时长」

③  main.target.start[0] = 0，且 main.target.start[i] = main.target.start[i-1] + duration[i-1]
       实测：432 个相邻间隙全部 = 0 µs

④  draft.duration = max(所有轨道所有段的 target.end)   （见 2.5，不是主轨求和）
```

**变速后 `source_timerange.duration` 怎么变**【文档原文，`references/timeline.md` + `selection.md`】：

> `duration` 宿主片段在时间线上占用的持续时长，**不随 speed 改写**。例如 duration="3000" 始终表示时间线上 3 秒；恒定 speed="2" 时会消耗 6 秒源素材，必须确认素材范围足够。
> `material_start > 0` 时，`duration` 上限为 `(素材时长 - material_start) / speed`。

→ 可变的是 **`source_timerange.duration`**，`target_timerange.duration` 是"用户要的长度"，是主变量。
把 3 s 的成片窗口设成 2 倍速，`source.duration` 从 3,000,000 µs 变 6,000,000 µs，`target.duration` 不动。
本机数据没提供 non-1 倍速样本（`[DI]` 433 段全 1、`[SN]` 35 段全 1、`[EB]` speeds 表 35 条 `{"type":"speed"}`），因此公式取文档原文。

变速是**双写**【实测 + 文档原文】：
- `segment.speed`（L45 写实值；E56 省略）
- `extra_material_refs[0]` → `materials.speeds[id]` = `{"type":"speed","speed":1,"mode":0,"curve_speed":null}`

曲线变速落在 `speeds[].curve_speed` 【文档原文，`property:speed_curve`】：`preset` 模式只写 `ref`；`custom` 模式不写 `ref`、至少 2 个有序 `point`，首点 `x=0`、末点 `x=1`，`y` 是倍率且必须为正。

### 2.4 时间换算图

```mermaid
graph TD
  M["源素材<br/>material.duration = 1,911,240,000 µs"]
  S["source_timerange<br/>start=1,083,933,333<br/>duration=1,733,333"]
  T["target_timerange<br/>start=0<br/>duration=1,733,333"]
  D["draft.duration<br/>= max(全轨 target.end)"]

  M -- "取窗口 [start, start+duration)<br/>不越界：INV-07" --> S
  S -- "÷ speed  →  target.duration<br/>× speed  ←  source.duration" --> T
  T -- "主轨首尾相接累加<br/>start[i] = start[i-1]+dur[i-1]" --> D

  subgraph "换算示例（[DI] 第 1 段，speed=1）"
    E1["source: 1,083,933,333 +1,733,333 = 1,085,666,666 ≤ 1,911,240,000 ✓"]
    E2["target: 0 + 1,733,333 = 1,733,333"]
    E3["下一段 target.start = 1,733,333（实测间隙 0 µs）"]
  end
```

### 2.5 `draft.duration` 的真身 = 全轨最大 end，不是主轨求和 ← 最反直觉的第二条

对 11 份明文草稿逐一比【实测，`p13_sweep.py`】：

| 草稿 | `duration` | 主轨求和 | 差 | 主轨最大 end | **全轨最大 end** | duration − 全轨max |
|---|---:|---:|---:|---:|---:|---:|
| `视频切片` | 894,633,323 | 894,633,323 | **0** | 894,633,323 | 894,633,323 | **0** |
| `打手洗号` | 707,233,333 | 707,233,332 | 1 | 707,233,332 | 707,233,332 | 1 |
| `批量剪辑视频` | 64,033,334 | 64,033,332 | 2 | 64,033,332 | 64,033,334 | **0** |
| `2.陪玩乱玩梗直接飞升` | 1,070,220,000 | 1,070,000,000 | **220,000** | 1,070,000,000 | **1,070,220,000** | **0** |

`2.陪玩` 这一行把答案钉死了：

```
tracks[0] video  末段 end = 1,070,000,000
tracks[2] text   末段 end = 1,070,220,000   ← 字幕比主轨多出 220 ms
draft.duration          = 1,070,220,000
```

→ **`draft.duration = max(所有轨道所有段的 target.end)`，允许比主轨长。**
`视频切片` 的 894.63 s **精确等于**视频段 target 时长之和（差 0 µs），是因为它的文字轨末段 end = 894,600,000 < 894,633,323，没顶到顶。

**连锁**：在成片尾部拖一段超长文字/音频，`duration` 会跟着变长，不报错；把视频段删短，`duration` 只在它是最后一个"最长的"时才缩短。
`duration` 是**缓存值**，不是派生值 —— 所以任何编辑后必须重算，而不是加减。

帧对齐余量【实测】：`打手洗号` +1 µs、`批量剪辑视频` +2 µs，都在 1 帧（33,333 µs）内。校验容差取 `1e6/fps`。

**这条规则的真实连锁，跑一遍 `_tools/gc_plan.py` 就看见了**（`[DI]` 上实测）：

```
删掉主轨第 0 段（1,733,333 µs）：
  [回收] speeds 583eb42fc862（删后剩 0 个引用）
  [保留] videos b9c2cf496c92（删后剩 432 个引用）
  duration 旧值 894,633,323 → 重算 894,633,323  Δ = 0        ← 总时长纹丝不动

删掉主轨末段（5,700,000 µs）：
  tracks[0] end: 894,633,323 → 888,933,323
  tracks[1] end: 894,600,000        （文字轨没动）
  duration 旧值 894,633,323 → 重算 894,600,000  Δ = −33,323   ← 只短了 33 ms！
```

删掉一段 5.7 s 的视频，成片只短 33 ms —— 因为**文字轨末段 894.6 s 接过了"最长"的位置**。如果按"主轨求和"理解，这里会算成短 5.7 s，与实际落盘值差 5.667 s。这就是为什么 INV-02 必须按"全轨最大 end"判。

### 2.6 主轨连续，但 source 窗口不连续【实测】

`[DI]` 433 段按 `source.start` 排序后：

```
相邻 source 窗口：空隙 349 处、重叠 63 处（重叠量恰好 = 33,333 µs = 1 帧 @30fps）
source 覆盖终点 = 1,666,000,000；素材 1,911,240,000 → 素材尾部 245.24 s 未使用
source 求和 894,633,323 µs，素材 1,911,240,000 µs → 跳过 1,016.607 s
```

→ **"成片连续"与"源连续"是两件独立的事**：主轨 432 个间隙全 0（成片无缝），但源素材被跳切了 1016.6 s，同时有 63 处 1 帧回切。校验器只对主轨查连续性，不要去查 source 连续性（会全红）。

---

## 3. 轨道模型

### 3.1 类型与容器

`xmldraft/v1` 只有两个容器【文档原文，`references/timeline.md`】：

| 容器 | 允许的子片段 |
|---|---|
| `<main>` | `segment:image`, `segment:video` —— **只有这两种** |
| `<multi>` | `segment:audio / sound / text / subtitle / sticker / filter / effect / material_package / template_package / image / video` |

对应到 JSON：`tracks[0]` 是主轨，其余全部是副轨。

全库 31 条真实轨道的类型分布【实测】：`video` 11 / `text` 11 / `audio` 9。
**`effect`、`filter`、`sticker` 轨在本机 11 份草稿里一次都没出现** —— 它们存在于 schema（是 `track.type` 的枚举成员）但本机无样本。

### 3.2 各类型的排他规则

| `track.type` | 位置 | 段内 `source_timerange` | 段内 `speed` | 实测样本 |
|---|---|---|---|---|
| `video` | **只能 1 条，必须在 `tracks[0]`** | 必须有 | 可变 1 | 11 份草稿各 1 条 |
| `audio` | 副轨，可多条 | 必须有 | 可变 | `批量剪辑视频` 2 条（4 + 6 段） |
| `text` | 副轨，可多条 | **必须为 `null`** | **必须 1** | `视频切片` 1 条 615 段；`2.陪玩` 3 条 |
| `filter` / `effect` / `sticker` | 副轨 | 待补 | — | 本机无样本 |

`2.陪玩乱玩梗直接飞升` 的 5 轨结构（唯一一份多文字轨样本）【实测】：

```
#0 video name='主视频'   segs=294  render_index={0:294}     tri={0:294}
#1 text  name='标题'     segs=5    render_index={1:5}       tri={0:5}
#2 text  name='字幕'     segs=476  render_index={2:476}     tri={0:476}
#3 audio name='开头口播' segs=1    render_index={3:1}       tri={0:1}
#4 text  name='水印'     segs=1    render_index={4:1}       tri={0:1}
```

→ 文字轨可以有多条、各自独立命名、`render_index` 逐轨递增。**"一条轨只能有一种 `track.type`"是硬约束，同类型的轨道可以有多条（video 除外）。**

### 3.3 `main` 与多轨的差别

| 维度 | 主轨（`tracks[0]`, `type=video`） | 副轨 |
|---|---|---|
| 段类型 | `video` / `image` | 全部 |
| `target.start` | **不写**，由前段累加隐式决定 | **必须写** |
| 连续性 | 强制首尾相接（INV-04） | 允许任意空隙/重叠 |
| 铺底 | 是画布铺底来源，决定 `recommended_canvas` | 不决定画布 |
| 转场 | 可挂 `<transition>`，且**末段禁止挂** | 不适用 |
| 混合模式 | 禁止 `<mix_mode>` | 允许 |
| 尾部淡出 | 用 `fade` / `animation`，不用 `transition` | — |
| `draft.duration` | 参与 max | 参与 max（**能顶长总时长**） |

【文档原文，`references/timeline.md` / `segment-visual.md`】：

> main 片段不写 start。material_start（素材内起点）不得代替 start（时间线起点）。
> `<transition>` 只能挂在存在后继主轨 video/image 的边界左侧片段内；最后一个或唯一一个 main-track 片段后面没有相邻片段，禁止包含 `<transition>`。
> [主轨开头插入 video/image 时] 底层 apply 会按实际落轨后的新增主轨时长自动联动后移已有 multi 片段 …… 不得再对这些既有副轨片段的 `time.start` 增加相同偏移。

最后这条是重要连锁：**主轨插料 → 全部副轨自动后移 → 不要在同一个 Selection 里手算偏移，否则双倍位移。**

### 3.4 `render_index` / `track_render_index` / `layer` ← 反直觉的第三条

实测规律（全库 31 轨、4233 段）：

```
(track.type, render_index, track_render_index) 段数
  text, 14000, 1  : 2132   ← "字幕轨"约定
  video, 0,     0 : 1528   ← 主轨
  text, 2,      0 :  476   ← 第 3 轨的文字
  audio, 2,     0 :   24
  audio, 1,     0 :   16
  text, 1,      0 :    5
  video, 14000, 0 :    2
  audio, 3,     0 :    1
  text, 4,      0 :    1
```

→ **`render_index` = 该轨道在 `tracks[]` 里的下标**（0,1,2,3,4 逐轨一个值），**唯一例外是"字幕轨"固定 14000 且 `track_render_index = 1`**（其余轨道 `track_render_index = 0`）。

一处不守规矩的样本【实测，`试剪02-啄木鸟怒斥`】：主轨 `tracks[0]`（`video`，1 段 433,733,333 µs）的 `render_index` 是 **14000**、`track_render_index` 是 0。这份草稿由外部工具写入（目录里有 `.capcut-cli-history`）。它照样在库里、照样能读 —— 说明**引擎不校验 `render_index` 的取值**。代价是它与字幕轨同层（见 3.6 的重叠规则）。
→ 做法：写入时按"轨道下标 / 字幕轨 14000"给值；读到 14000 时不要假定那一定是字幕轨。

`[SN]` 三视图并排印证【实测】：

```
draft_info:  #0=0   #1=1   #2=2   #3=14000(字幕轨)   tri = 0,0,0,1
引擎体[EB]:  #0=未写 #1=未写 #2=未写 #3=14000          ← E56 不落这个派生值
lyra 投影:   layout.layer = 14000 + 段内序号（14000…14042 共 43 值）
             text 段的 layer 逐段 +1；video 段无 layer 键
```

**连锁**：删一条轨道 → 后面所有轨道的 `render_index` 全部 -1。字幕轨不受影响（它锚在 14000）。`14000` 的用途【推断】是让字幕永远压在所有普通图层之上。

`render_index` 在 E56 里是**派生值、不落盘**（`[EB]` 的 4 条轨道里前 3 条整轨无此键，字幕轨仍写 14000）。所以"改 `render_index`"在引擎侧等于不改 —— 它由数组下标重算。

### 3.5 `track.flag` / `track.attribute` 实测恒为 0

全库 31 条轨道：

```
track.flag      取值分布: {0: 31}
track.attribute 取值分布: {0: 31}
```

E56 引擎体里这两个键**根本不落盘**（`[EB]` 的 track 键集合只有 `id / is_default_name / segments / type`）。

lyra 投影**会合成出 `flag`**（`attributes.flag`），值取自上表；另一份历史探针草稿的投影里出现过 `flag: 2` 配 `track_index: 1`，但真草稿里一处都没有。
→ 【推断】`flag` 是位掩码（隐藏/锁定/静音类的位），本机 11 份草稿都没用到；`attribute` 是更早一代的同类字段，已废弃。**不要给它赋非 0 值** —— 没有样本能证明引擎会按预期解释它。

轨道级的 `hide / lock / mute` 在投影里是独立布尔（`attributes.hide/lock/mute`，全 `false`），**不从 `flag` 位解出来**【实测，`[LY]` full scope 每条 track 都有这三个键且全 false】。

### 3.6 能否重叠

| 场景 | 结论 | 证据 |
|---|---|---|
| 主轨内部段重叠 | **不允许**（引擎规范化掉） | 432 间隙全 0【实测】 |
| 副轨之间（不同轨） | **允许，且这是能力**：文字/贴纸/画中画靠"多轨并存 + `render_index` 分层"实现 | 5 轨样本【实测】 |
| 同一条副轨内部段重叠 | **允许**（时间轴上是并列区间，不是串行） | `[DI]` 文字轨 615 段 target 求和 852,299,990 µs ≠ 轨长 894,633,323 µs【实测】 |
| 副轨段超出主轨末尾 | **允许**，并且会顶长 `draft.duration` | `2.陪玩` 字幕超出 220,000 µs → duration 跟着变长【实测】 |
| `source_timerange` 重叠 | 允许（回切同一段素材） | `[DI]` 63 处 1 帧重叠【实测】 |

---

## 4. 状态机

### 4.1 文件角色表

| 文件 | 层级 | 管什么 | 谁写 | 实测 |
|---|---|---|---|---|
| `draft_content.json` | 时间线 | **引擎体**：时间线真身 | 引擎（E56，密文） | 0/11 明文 |
| `draft_info.json` | 草稿 | **L45 全量快照**：给旧版/导出/兼容读的扁平全量 | 保存钩子 | 5/6 明文 |
| `draft_content.json.bak` | 时间线 | 上一次引擎体 | 引擎 | 与主文件等长 |
| `template-2.tmp` | 时间线 | **落盘前的一份完整拷贝**，成功后提升为 `draft_content.json` | 原子写 | 与 `draft_content.json` **逐字节相同**（11月24日 / 批量剪辑视频 / snaptest 三份都验过） |
| `template.tmp` | 时间线 | **空草稿骨架**（E56 满表、`tracks:[]`、`canvas 0×0`） | 新建草稿时 | 3,984 B 明文 |
| `Timelines\project.json` | 项目 | 多时间线注册表：`main_timeline_id` / `timelines[]` / 项目级 config | 引擎 | 明文 |
| `timeline_layout.json` | UI | 当前激活哪条时间线、停靠布局 | UI | 明文 `{activeTimeline, dockItems[], layoutOrientation}` |
| `draft_virtual_store.json` | 素材面板 | 虚拟素材列表 + 父子关系 | 素材面板 | 明文 |
| `draft.extra` | 草稿 | 草稿级 extra 二进制（TLV 头 + 密文 payload） | 引擎 | 全密文 |
| `key_value.json` | 草稿 | 素材元数据缓存 + **Local Agent 会话态** | 素材面板 / Agent | 明文 |
| `attachment_*.json` | 草稿 / 时间线 | 各功能的草稿级附件 | 各功能模块 | 明文 |
| `draft_meta_info.json` | 草稿 | 草稿列表项元信息（封面、时长、素材清单） | 列表层 | 4/6 明文 |
| `draft_settings` | 草稿 | 生命周期计数 INI | 引擎 | 明文 |
| `.backup\…` + `timeline_backup_manifest.json` | 时间线 | 写盘周期快照 | 引擎 | 混合 |
| `subdraft\<uuid>\…` | 子草稿 | **复合片段**内层完整草稿 | 引擎 | 明文 |

### 4.2 状态机图

```mermaid
stateDiagram-v2
  [*] --> Empty: 新建<br/>template.tmp（56表/tracks:[]/0×0）

  Empty --> Editing: 加素材 / 落轨
  Editing --> Editing: 编辑（memory only）

  state Editing {
    [*] --> Dirty
    Dirty --> Dirty: 改 segment / track / material
    note right of Dirty
      只改内存 + 打脏标
      draft_content.json 不动
    end note
  }

  Editing --> Staged: Agent 侧 staged<br/>key_value.json 里
  note right of Staged
    kPendingLocalAgentSessionInfoKey
    有 conversation_id_list
    ← 缓存已写，草稿未落地
    （官方原话：draft_status=staged 时不得提交结果）
  end note

  Staged --> Applied: draft.apply()
  note right of Applied
    kLocalAgentSessionInfoKey
    与 Pending 同步
    target_xml == current_xml
  end note

  Applied --> Saving: 保存 / 关盘

  state Saving {
    [*] --> Sync
    Sync --> Backup: .backup\<tid>\<ts>_hash.save.bak
    Backup --> Temp: 写 template-2.tmp
    Temp --> Promote: 校验通过，原子替换
    Promote --> Manifest: timeline_backup_manifest.json 追加时间戳
  }

  Saving --> Persisted: draft_content.json 落盘（E56，密文）
  Persisted --> Persisted: 另存 draft_info.json（L45，明文）<br/>+ draft_meta_info.json + draft_settings
  Persisted --> Editing: 下次打开

  Persisted --> [*]: close.bak + .recycle_bin
```

### 4.3 一周期实测（snaptest）

```
23:03:46  load.bak   明文 119,812 B   ← 打开时快照（这次是明文的，捡到宝）
23:03:47  save.bak   密文 160,520 B
23:15:24  save.bak   密文 213,584 B   ← 25 段视频被切成 3 段，4+6 音频变 4
23:23:43  close.bak  密文 233,928 B   ← = 当前 draft_content.json 字节数
```

`.backup\<timeline-id>\` 与 `.backup\projectBackUp\` 两套并行，`timeline_backup_manifest.json` 用同一个时间戳键索引两边：

```json
{ "B4903C74-…":  { "20261123230346": "…_c7f884….load.bak", "…": "…" },
  "projectBackUp":{ "20261123230346": "…_4e4f2f….load.bak", "…": "…" } }
```

`timeline_backup_manifest.json` 就是"哪几次写盘成功"的账本。**只保留最近 4 个时间戳**（实测就是 4 个）。

`draft_settings`（明文 INI）记的是生命周期，不是内容：

```ini
[General]
draft_create_time=1795446149
draft_last_edit_time=1795447422
real_edit_keys=1
real_edit_seconds=1195
cloud_last_modify_platform=windows
```

### 4.4 各辅助文件管什么（逐个实测）

**`draft_virtual_store.json`** —— 素材面板的虚拟列表，三段式：

```json
{"draft_materials": [],
 "draft_virtual_store": [
   {"type":0, "value":[{"id":"","display_name":"","import_time":0,"sort_type":0,
                        "material_color_tag":"","subdraft_filter_type":0}]},
   {"type":1, "value":[{"child_id":"c426b7cf-4a12-483d-88c1-168d4bd08430","parent_id":""}]},
   {"type":2, "value":[]}]}
```

- `type 0` = 素材条目（可排序、可打色标）
- `type 1` = **父子关系**：`child_id` / `parent_id`，复合片段与子草稿挂在这
- `type 2` = 预留

**它跟时间线脱钩**：`11月24日` 是**空草稿**（无 tracks）却仍有一条 `type 1` 记录（`child_id: c426b7cf…`）。→ 素材进了面板但没上时间线，记录留在虚拟存储里。
**它不去重**：`2.陪玩乱玩梗直接飞升` 的 `type 1` 里有 **`child_id` 重复 2 次**（`e43f9ce7c6f94e06b0b5a87e99f44285` 出现两遍，`parent_id` 都是 `""`）。清理它只能按 `(child_id, parent_id)` 去重。

**`key_value.json`** —— 两个职责混在一张表里：

1. 素材元数据缓存，键 = 平台素材 id（19 位数字串）：
   `7687561012337495358` → `materialName: "荧幕噪点"`, `materialCategory: "effect"`
   `7399497357248843043` → `"精细锐化"`
   `7399494077831466280` → `"暗角噪点"`
   这正是 lyra 投影里 `effect` 节点的 `attributes.source` 值 —— **投影只给数字 id，人名靠这张表**。
2. **Local Agent 会话态**（状态机的关键）：
   ```json
   "kLocalAgentSessionInfoKey":        {"conversation_id_list": ["867981887809786+DB03171F-…"]}
   "kPendingLocalAgentSessionInfoKey": {"conversation_id_list": ["867981887809786+DB03171F-…"]}
   ```
   两个键同值 = 已 apply 且已同步；`Pending` 有值而正式键落后 = **staged 未提交**【推断，依据这两个键名与官方文档的 `draft_status=staged` 描述严格对上】。

**`draft.extra`** —— 20 字节 TLV 头 + payload + 4 字节尾：

```
空草稿（26 B）:  69 06000000 69 00000000 65 69 00000000 02000000 | 7b7d | 99c065c3
                                                                  ↑"{}"  ↑4B 尾
批量剪辑(13016 B): 69 06000000 69 01000000 65 69 01000000 c0320000 | 443042782f30… (12992 字符 base64) | 34413d3dd15036a9
                                                                    ↑ 0x32c0 = 12992 = payload 长度
```

头里的 `c0320000`（`0x32c0 = 12992`）正好等于 base64 字符数。空值直接写字面 `{}`。→ 这是个"带长度前缀 + 可选加密"的通用容器，与密钥库容器同族（`\x03keys\x00` + u32 长度 + `\x05cipher_key\x00` + …）【实测，`jianying_rea\crypto\CRYPTO.md` 第四节的 TLV 结构】。

**`timeline_layout.json`** —— 纯 UI：

```json
{"activeTimeline":"B4903C74-0070-49C2-B360-AD8CD52B165E",
 "dockItems":[{"dockIndex":0,"ratio":1,
               "timelineIds":["B4903C74-…"],"timelineNames":["时间线01"]}],
 "layoutOrientation":1}
```

**`attachment_*.json`** —— 每个功能一块，全是"该功能在本草稿上的状态"：

| 文件 | 管什么 | 实测内容 |
|---|---|---|
| `attachment_editing.json` | 编辑会话态（**47 个键，其中 22 个 `is_use_*` 开关** + `paste_segment_list`） | snaptest 的 `paste_segment_list` 有 3 个 id：`70385414` / `ACE7908A` 在 lyra 投影里仍是当前音频段，`1B89EBDA` 已不在时间线上 —— **粘贴历史残留，不随段删除而清** |
| `attachment_pc_timeline.json` | 参考线、安全区 | `{reference_lines_config, safe_area_type:0}` |
| `attachment_id_mapping.json` | **短 id ↔ uuid** | `{"short_id":"1035","uuid":"8A85FD49-…"}` 共 **95** 条（`1035`…`1139`，`short_id` 全部纯十进制），覆盖 43 个文字段与音频段 |
| `attachment_ai_create.json` | AI 生成的场景/提示词上下文 | 全空 |
| `attachment_script_video.json` | 脚本驱动视频的口播/翻译 | 全空 |
| `attachment_gen_ai_info.json` | 生成式素材来源 | 529 B |
| `attachment_action_scene.json` | 动作场景（已删除段 / 段信息） | 全空 |
| `attachment_pc_common.json` | PC 侧公共：`recognize_tasks` / `template_item_infos` / `pc_feature_flag` | 全空 |
| `draft_biz_config.json` | 轨道高度等 UI 业务配置 | `{"track_settings":{"b3b4a82f…":{"height":76}}}` |
| `draft_agency_config.json` | 代理/转码分辨率 | `video_resolution: 720` |

`attachment_id_mapping.json` 最值得单独拎出来：**它就是"XML 里那个短 `id` 从哪来"的答案来源**【推断，短 id 是纯十进制序号，与 XML `id` 属性的 `id` 类型对得上；未做写入验证】。

### 4.5 `VDraftStore` / `VVirtualStore` / `VStoreWrapper` / `VDraftIOFactoryBase` 命名空间线索

本机解不出这些符号的定义（`videoeditor.dll` 只有导出名，没有实现），但从文件族分工能反推【推断】：

| 符号 | 对应的实体文件 | 依据 |
|---|---|---|
| `VDraftIOFactoryBase` | `draft_content.json` + `.bak` + `template-2.tmp` | 这三件是同一份数据的三个写盘阶段（`template-2.tmp` 与正文件逐字节相同 = 原子写的临时件） |
| `VDraftStore` | `draft_content.json`（时间线真身） + `Timelines\project.json`（多时间线） | 一个 store 管一条时间线，`project.json` 管 store 的集合 |
| `VVirtualStore` | `draft_virtual_store.json` | 文件名直译，`type 0/1/2` 三段式 = 素材/关系/预留 |
| `VStoreWrapper` | `key_value.json` + `draft.extra` | 两者都是"草稿级附属 KV/二进制"，键是任意字符串（平台 id、`kLocalAgentSessionInfoKey`） |

**顺序是 `VDraftIOFactoryBase` 拿 store → `VStoreWrapper` 取附属 → `VVirtualStore` 取面板可见性。** 三者的失效彼此独立：清空 `draft_virtual_store.json` 不会动时间线；删 `key_value.json` 只丢素材人名。

### 4.6 `subdraft` = 复合片段，不是"子项目"

`视频切片\subdraft\<uuid>\sub_draft_config.json`【实测】：

```json
{"id":"697D288B-203F-4cef-8E40-F7742141E221","name":"复合片段2",
 "is_from_sub_draft":true,"is_from_multi_timeline":false,
 "draft_json_file":"draft_content.json","project_id":"697D288B-…",
 "rough_cut_duration":873000000,"rough_cut_start":0,"source":"timeline",
 "cover_path":"draft_cover.jpg","cover_width":320,"cover_height":180,"type":"video"}
```

内层 `draft_content.json` 里 **`materials.drafts[0].draft`** 是一份**嵌套的完整草稿**（含自己的 `canvas_config 1920×1080` / `config` / `materials`）。外层这份子草稿自己的 `canvas_config` 是 **`0×0`**、`duration: 0`、`new_version: "189.0.0"` —— 它不是一个项目，只是复合片段的容器。

交叉验证：`rough_cut_duration` 873,000,000 µs 与内层 video 段的 `source.duration` 873,000,000 **完全一致**；另一份是 21,633,333 µs，也一致。→ `rough_cut_duration` 是"这个复合片段对外暴露的时长"，由内层主轨累计而来【实测】。

外层草稿引用内层的方式是 `materials.drafts`（表 45/56 里都有 `drafts`）。`视频切片` 的 L45 `draft_info.json` 里 `materials.drafts` 是 `[]` —— 说明那 2 个复合片段当时**已被解散**，只剩 `subdraft\` 目录残留在盘上。**这是"孤儿目录"的成因：解散复合片段不删 `subdraft\`。**

---

## 5. 三视图对照

### 5.1 四个视图的定位

| 视图 | 文件 | 用途 | 单位 | id 稳定性 |
|---|---|---|---|---|
| **V1 L45** | `draft_info.json` | 明文全量快照 / 兼容 / 导出 | µs | 原 id |
| **V2 E56** | `draft_content.json`（密文） / `.load.bak`（明文） | 引擎真身 | µs | 原 id |
| **V3 投影** | `lyra-cli draft extract` | 给 Agent 读的扁平节点树 | **ms** | 原 id（未被编辑的轨） |
| **V4 XML** | `xmldraft/v1` | 给 Agent 写的规范形态 | **ms** | 原 id 或 `attachment_id_mapping` 短 id |

**V3 与 V2 才是同一快照；V1 是另一次写盘的产物。** 实测证据：snaptest 的 `draft_info.json`（V1）有 25 段视频，V3 投影只有 3 段 —— 因为草稿在 V1 写完之后被重新切过。**文字轨 43 段的 id 在 V1/V2/V3 三边逐个相同**（`8A85FD49-…` 起 43 个），因为那轨没被动过。

→ **剪一刀就换 segment id。** 这是 id 稳定性的边界：未被编辑的轨 id 保留，被重切的轨整轨换新 id【实测：video 轨 3 个新 id 与 V1 的 25 个老 id 一个都对不上，audio 轨 4 个也全换】。

### 5.2 对照表（可实现）

**草稿级**

| V1 `draft_info.json` | V2 `draft_content.json` | V3 lyra `draft` 节点 | V4 XML `<draft>` |
|---|---|---|---|
| `canvas_config.width` | 同 | `attributes.width` | `width`（px，整数） |
| `canvas_config.height` | 同 | `attributes.height` | `height`（px，整数） |
| `canvas_config.ratio`（`"original"`） | 同 | — | `ratio`（`"16:9"` / `"9:16"`） |
| `fps` | 缺省 30 时不落盘 | — | `fps` |
| `duration` | 同（稀疏写） | — | — （由 main 累计派生） |
| `color_space` | 同 | — | — |
| `config.*` | 只落非默认键（`{"maintrack_adsorb":false}`） | — | `loudness_normalize` 一个子集 |
| `version` / `new_version` | 同 | — | `version`（`1`） |
| `draft_type` | 有（`"video"`） | — | — |
| — | — | — | `background_color` |
| `cover` / `retouch_cover` / `static_cover_image_path` | 同 | — | — |

**轨道级**

| V1 `tracks[i]` | V2 | V3 `track` 节点 | V4 |
|---|---|---|---|
| `id` | `id` | `id` | 隐式（无 track 节点，只有 `<main>` / `<multi>`） |
| `type` | `type` | `type` 字段本身 | 容器：`video`→`<main>`，其余→`<multi>` |
| 数组下标 | 数组下标 | `attributes.track_index` | `main` 内段顺序 / `multi` 内段顺序 |
| `flag`（恒 0） | **不落盘** | `attributes.flag`（派生） | — |
| `attribute`（恒 0） | **不落盘** | — | — |
| `name` | 缺省不落盘 | — | — |
| `is_default_name` | 同 | — | — |
| `segments[].id`（有序） | 同 | `attributes.segments[]` | 子节点文档顺序 |
| — | — | `attributes.hide/lock/mute` | — |

**段级（video）**

| V1 `tracks[0].segments[k]` | V2 | V3 `video` 节点 | V4 `<video>` |
|---|---|---|---|
| `id` | 同 | `id` | `id` |
| `material_id` | 同 | **无**（已展平为 `attributes`） | `ref`（blueprint_ref，非 uuid） |
| `source_timerange.start` | 同 | **无**（投影丢弃） | `time.material_start` |
| `source_timerange.duration` | 同 | **无** | 由 `time.duration × speed` 反算 |
| `target_timerange.start` | 首段缺省 | `timeline.start.ms`（÷1000） | `time.start`（主轨不写） |
| `target_timerange.duration` | 同 | `timeline.duration.ms`（÷1000） | `time.duration` |
| — | — | `attributes.duration.ms`（= µs 原值） | — |
| `speed` | 缺省不落盘（在 `speeds` 表里） | `attributes.speed` | `time.speed`（可省） |
| `volume`（0–1 浮点） | 缺省不落盘 | `attributes.volume`（0–1 浮点） | `volume`（**0–1000，100=原始**） |
| `clip.alpha` | 同 | — | `<alpha value>` |
| `clip.scale.{x,y}` | 同 | `layout.scale_x / scale_y` | `transform.scale` |
| `clip.transform.{x,y}` | 同 | `layout.position_x / position_y` | `transform.x / y`（配 `layout="absolute"`） |
| `clip.rotation` | 同 | `layout.rotation` | `transform.rotation`（逆时针为负） |
| `clip.flip.horizontal/vertical` | 同 | — | — |
| `visible` | 缺省不落盘 | — | — （删段代替隐藏） |
| `reverse` | 缺省不落盘 | — | — |
| `render_index` | 派生、不落盘 | `layout.layer`（文字轨；video 段无此键） | — |
| `track_render_index` | 同 | — | — |
| `extra_material_refs[]` | 满槽 6 项 | 无（但 `effect` 子节点是投影端合成的） | 各属性子标签 |
| `keyframe_refs[]` | 同 | — | `<animation>` 系列 |
| `uniform_scale` | 同（稀疏时 `{}`） | — | — |
| `common_keyframes[]` | 缺省不落盘 | — | — |
| `enable_*` 8 个开关 | 缺省不落盘 | — | — |
| — | `render_timerange`（稀疏时 `{}`） | — | — |
| — | `responsive_layout`、`source:"segmentsourcenormal"` | `attributes.background.*`、`blend_intensity`、`crop`、`meta_type` | `<canvas>` / `<mix_mode>` / `<transform crop>` |
| — | — | `attributes.width/height`（= 素材原始像素） | — |
| — | — | 子节点 `type:"effect"`, `attributes.source:"7687561012337495358"` | `<effect ref>`（资源场景） |

**段级（text）**

| V1 `tracks[1].segments[k]` | V2 | V3 `text` 节点 | V4 `<text>` / `<subtitle>` |
|---|---|---|---|
| `material_id` | 同 | 无 | `ref` |
| `target_timerange.start/duration` | 同 | `timeline.start.ms / duration.ms` | `time.start / duration` |
| `source_timerange` = **`null`** | 不落盘 | 无 | **`time` 不写 `material_start`** |
| `render_timerange` `{0,0}` | 稀疏 `{}` | — | — |
| `speed` = 1 | 不落盘 | — | **禁止 `time.speed`**（值为 1 也不写） |
| `render_index` = 14000 | 不落盘 | `layout.layer` = 14000+k | — |
| `clip.transform.y` = −0.8 | 同 | `layout.position_y` | `transform` 相对布局 |
| `source:"segmentsourcenormal"` | 同 | `attributes.meta_type:"text"` | — |
| `template_scene:"default"` | 落盘与否取决于是否非默认 | `attributes.caption_template` / `lyrics_template` | `<template ref>` |
| `state` / `is_loop` / `is_placeholder` / `responsive_layout` | 稀疏不落盘 | `attributes.is_lyric_effect` / `type_setting` | — |
| `material_id` → `materials.texts[i].content`（JSON 字符串） | 同 | `attributes.content`（**同一串**） | `<content><sub text="…">` |
| `materials.texts[i].font_size` = 5 | 同 | `attributes.font_size` = 5.0 | `<sub size>` |
| `materials.texts[i].letter_spacing` = 0 | 同 | `attributes.letter_spacing` = 0.0 | `<text letter_spacing>`（**面板量纲**） |
| `materials.texts[i].line_spacing` = 0.02 | 同 | `attributes.line_spacing` = 0.02 | `<text line_spacing>`（**面板量纲**） |
| `materials.texts[i].text_color` = `#FFFFFF` | 同 | `attributes.font_color` = `#ffffff` | `<sub color>` |
| `materials.texts[i].alignment` = 1 | 同 | `attributes.alignment` = 1 | `text_alignment`（`left/center/right`） |
| `materials.texts[i].typesetting` = 0 | 同 | `attributes.type_setting` = 0 | `text_typesetting`（`horizontal/vertical`） |
| `materials.texts[i].font_path` | 同 | `attributes.font` | `font_ref`（资源 id） |
| `materials.texts[i].background_*` / `border_*` | 同 | `attributes.background_color` / `border_color` / `border_width` | — |

`content` 的真实结构【实测，`[DI].materials.texts[0]`】：

```json
{"styles":[{"fill":{"alpha":1,"content":{"render_type":"solid",
            "solid":{"alpha":1,"color":[1,1,1]}}},
            "font":{"id":"","path":"…\\Resources\\Font\\SystemFont\\zh-hans.ttf"},
            "range":[0,12],"size":5}],
 "text":"你他妈哪学的这东西啊你？"}
```

→ **文案在 `content.text`**（JSON 字符串里的 `text` 字段），样式在 `content.styles[0]`，`range` 是半开字符区间。XML 侧落成 `<content><sub text="…" size="…" color="…"/>` 【文档原文，`references/segment-text-sticker.md`】：

> 文案内容只能写入 `content` 下的 `sub.text` …… 禁止把 `content` 当作 `<text>` 或 `<subtitle>` 宿主属性输出或修改。

### 5.3 往返会丢什么（只在某一两个视图里有的信息）

**只 V1 有（L45 独有）**：`videos` 的按 id 折叠结果、`config` 的全量默认值、`keyframe_refs` 的空数组、`enable_*` 8 个开关、`visible/reverse/is_tone_modify`、`common_keyframes`、`draft_info` 独有的 29 顶层键集合。
→ 拿 V2 覆盖 V1 会**丢掉全部"显式默认值"**；拿 V1 覆盖 V2 会**丢掉 11 张新表与满槽 refs**。

**只 V2 有（E56 独有）**：`placeholder_infos` / `canvases` / `material_colors` / `sound_channel_mappings` / `vocal_separations` 这 5 张表（V1 里是空数组，`placeholder_infos` 连表都没有）、`draft_type` / `function_assistant_info` / `uneven_animation_template_info` / `smart_ads_info` / `lyrics_effects` / `mixed_track_mode_on` / `is_drop_frame_timecode`（7 个顶层键）、`render_timerange` / `responsive_layout` / `source` 三个段级键。
→ **V1 → V2 是单向的**：`draft_info.json` 转回去当 `draft_content.json` 用，会缺 5 张附属材料表，每段的 6 槽 refs 只剩 1 槽。

**只 V3 有（投影独有）**：
- `layout.layer`（14000+k，从 `render_index` 派生）
- `attributes.background.*` / `blend_intensity` / `crop`（从 `canvases` / `material_colors` 等附属表**展平合成**）
- `effect` 子节点（`attributes.source` = 平台素材数字 id）—— **这些 id 在 `materials` 里一个都找不到**【实测，`p08` 的"effect source 共 3 个，能在引擎体材料表找到的: 0"】
- `attributes.width/height`（素材原始像素，从 `videos[]` 带上来）

**只 V4 有（XML 独有）**：`loudness_normalize`、`background_color`、`ratio` 的显式 `16:9` / `9:16` 写法、`z_order`、`text_shadow_*` 面板量纲值、`<keyword>` 字幕重点词、`align_start_to` / `align_end_to` 这类**相对对齐语法**（JSON 里没有对应字段，落盘时被展开成绝对 `start`）。
【文档原文，`references/transform.md`】：

> 相对布局的 `justify-self`、`align-self`、`padding-*`、`max_width`、`max_height` 和 `overflow` 是 authoring-only（仅创作阶段生效）布局指令。apply 后，sync 按最终可观察状态归一化，只回写等价的中心对齐、`offset_*`、最终 `width`/`height` 或 `scale`，**不保证保留原字段**。

→ **XML 的相对布局是"一次性燃料"，落盘即被规范化成绝对值。往返读回来看不到 `justify-self`。**

**投影的 scope 完整性**【实测】：

| scope | 节点数 | 结果 |
|---|---:|---|
| `summary` | 54 | OK，但**丢掉所有 `attributes`（除 draft/track）与所有 `layout`，以及全部 `effect` 子节点** |
| `full` | 63 | OK，完整 |
| `timeline` | 54 | 与 summary 输出**逐字节相同** |
| `attribute` | — | `-100154 extract failed` |
| `layout` | — | `-100154 extract failed` |
| `identify` | — | `-100154 extract failed` |

→ **只有 `full` 一个 scope 能拿到属性与布局。** 另外三个 scope 在本机 11.6.0.14552 上直接报错，别用。

### 5.4 量纲换算表

| 量 | JSON | 投影 | XML | 换算 |
|---|---|---|---|---|
| 时间 | µs（整数） | ms | ms | `ms = µs / 1000`，`XML = 投影` |
| `volume` | **0–1 浮点** | 0–1 浮点 | **0–1000 整数，100 = 原始** | `XML = JSON × 100` |
| `speed` | 浮点倍率 | 浮点 | 浮点倍率 | 直传 |
| `alpha` | `clip.alpha` 0–1 | — | `<alpha value>` 0–1 | 直传 |
| `rotation` | 度 | 度 | 度，逆时针为负 | 直传 |
| `letter_spacing` / `line_spacing` | 归一化比例（实测 `0` / `0.02`） | 与 JSON 同 | **面板滑杆整数**（样例 `0` / `10`） | 面板量与归一化量的换算公式未取到；**不要按 ×100 之类硬套** |
| `text_shadow_smoothing` | — | `attributes.shadow_smoothing` | 百分制滑杆 | 【文档原文】明确不使用引擎的 0–0.1667 区间 |
| `mask.feather` | — | — | 0–1 裸数 | 与 `matting.feather`（0–100）不同量纲，禁止互抄 |
| `crop` | `clip.crop_*` 归一化 | `attributes.crop` = `[0,0,1,1]` | `crop` 比例串（`1:1` / `16:9`） | 语义不同，不是同一字段 |

`volume` 这条最容易错：`[SN]` 的 `draft_info` 视频段是 `volume: 0`（4 段）和 `1`（21 段）；同一快照的引擎体是 `0.0`（4 段）和缺省（21 段）。XML 里 `volume="0"` 是静音、`volume="100"` 才是原始音量。**JSON 的 `1` ↔ XML 的 `100`。写成 `volume="1"` 等于把音量压到 1%。**

### 5.5 一句话总结三视图的因果关系

```
V2 引擎体（真身，µs，稀疏）
   ├─(保存钩子，折叠+写全默认值)→ V1 draft_info.json（µs，L45，45 表）
   ├─(lyra extract，投影展平)→ V3 扁平节点树（ms，属性/布局/layer）
   └─(xmldraft/v1 序列化)→ V4 XML（ms，authoring-only 语法）
V4 →(DraftEditing/apply)→ V2      ← 只有这条是写入路径，且不保证保留相对布局写法
```

---

## 6. 不变量清单（19 条硬约束）

`_tools/check_invariants.py` 逐条实现，`PASS/FAIL/SKIP` 直出。11 份真实草稿全跑过：10 份 19/19 PASS，`2.陪玩乱玩梗直接飞升` 命中 INV-11（482 处悬空引用，见 1.7）。

| ID | 硬约束 | 违反的连锁 | 来源 |
|---|---|---|---|
| **INV-01** | `canvas_config.width` / `height` 必须成对出现、都是整数、**同为 0 或同为正**（`0×0` 只用于空草稿与子草稿容器） | 单边为 0 或一正一零 → 画布比例解析失败；只写 `ratio` 不写宽高 → XML 侧 `draft_auto_canvas_mismatch` | 【文档原文 `timeline.md`「根节点显式保留或设置成对的整数 width/height；不得只写 ratio」】+【实测：`[DI]` 1920×1080、`template.tmp` 0×0、subdraft 外层 0×0 内层 1920×1080】 |
| **INV-02** | `draft.duration == max(所有轨道所有段的 target.end)`，容差 `1e6/fps` µs | 尾部超长副轨会顶长总时长；按主轨求和算 `duration` 会算少（实测差 220,000 µs） | 【实测，2.5 节四份草稿对照表】 |
| **INV-03** | `tracks[0].type == "video"`，且主轨段只能是 `video` / `image` | 主轨混入 audio/text → 落轨失败；`<main>` 只接受 `segment:image` / `segment:video` | 【文档原文 `timeline.md`「main 子标签：segment:image, segment:video」】+【实测 11/11 份】 |
| **INV-04** | 主轨段 `target.start` 首尾相接：`start[i] == start[i-1] + duration[i-1]` | 出现空隙 = 黑帧；出现重叠 = 后段覆盖前段；引擎会在下次落盘时归一化掉 | 【实测：`[DI]` 432 处间隙全 0】 |
| **INV-05** | 主轨首段 `target.start == 0` | 不为 0 → 片头黑场，且 `align_start_to="main.left"` 的副轨全部错位 | 【实测 11/11 份首段 = 0】 |
| **INV-06** | `video`/`audio` 段必须有 `source_timerange`；`text` 段必须为 `null` | 文字段带 source 窗口 → 引擎按"要读源素材"处理而文字没有源；视频段缺 source 窗口 → 整段解不出 | 【实测：`[DI]` 615/615 文字段为 `null`、433/433 视频段有值】 |
| **INV-07** | `source.start + source.duration ≤ material.duration` | 越界 → 解出黑帧/静音；XML 层直接返回 `source_range_clamped` 警告并截断 | 【文档原文 `timeline.md`「源区间结束点必须小于等于当前 ref 的真实素材时长」】+【实测：`[DI]` 最大 end 1,666,000,000 ≤ 1,911,240,000】 |
| **INV-08** | `source.duration == target.duration × speed`（误差 ≤1 µs） | 不成立 → 时间轴长度与素材消耗对不上，成片尾部被吃掉或补黑 | 【文档原文 `timeline.md`「duration 不随 speed 改写；恒定 speed=2 时消耗 6 秒源素材」】+【实测 433/433、35/35 成立】 |
| **INV-09** | `segment.speed` 与 `extra_material_refs[0] → materials.speeds[].speed` 一致 | 两处不一致 → 引擎以 speeds 表为准，UI 显示的倍率是假的 | 【实测：`[DI]` speeds 表 433 条全等价、`[SN]` 35 条全等价】 |
| **INV-10** | 每个 `segment.material_id` 必须能解析到 `materials.*` 的某一行 | 悬空 → 段渲染为空 | 【实测 11/11 份 0 悬空】 |
| **INV-11** | 每个 `extra_material_refs[]` id 必须能解析；**但引擎容忍悬空**，所以消费方必须先判存在性 | 悬空 → 引擎不崩、消费方 `KeyError` | 【实测：`2.陪玩` 482 处悬空，草稿仍可用（1.7 节）】 |
| **INV-12** | 同一张 materials 表内 `id` 唯一；**允许同 id 的多行副本，但副本内容必须全等** | 同 id 不同内容 → 落盘时被折叠，后写的那份赢，静默丢配置 | 【实测：`[EB]` 的 `videos` 25 行同 id 且全等；`materials.videos` 25 → L45 折叠成 1】 |
| **INV-13** | 每个 text 段的 `material_id` 必须命中 `materials.texts[]`，且 `content` 是**可解析的 JSON 字符串**、含 `text` 字段 | `content` 写成裸字符串或对象 → 引号/转义全崩；缺少 `text` → 文字空白 | 【实测：`[DI]` 615/615 条 `content` 均可 `json.loads`，`text` 字段齐全】+【文档原文「文案只能写入 content.sub.text」】 |
| **INV-14** | `text` 段 `speed` 恒为 1（XML 层**禁止**写 `time.speed`，值为 1 也不写） | 写了 → 协议判非法 | 【文档原文 `timeline.md`「text/subtitle/sticker 不得设置 time.speed，即使值为 1」】+【实测 615/615 = 1】 |
| **INV-15** | `render_index` == 该轨在 `tracks[]` 的下标；**唯一例外**：字幕轨固定 `14000` 且该轨 `track_render_index == 1`。引擎不校验取值，主轨写 14000 也能落盘，但会与字幕同层 | 值错 → 图层顺序错，字幕被画面盖住；删轨不重排 → 后续轨全部错位 | 【实测：`2.陪玩` 5 轨 0/1/2/3/4 递增；`[DI]` 字幕轨 14000 + tri=1；`[SN]` 1/2 与 14000 并存；`试剪02` 主轨 14000 也落盘了；E56 不落该派生值】 |
| **INV-16** | `track.type ∈ {video, text, audio, effect, filter, sticker}`，且 `video` 类型轨**最多 1 条** | 两条 video 轨 → 主轨归属歧义 | 【文档原文 `<main>` 最多 1 个】+【实测 11 份各 1 条 video 轨】 |
| **INV-17** | `segment.id` 全局唯一（跨轨） | 冲突 → `attachment_id_mapping` 与 Selection 的 `#id` 选择器命中错误节点 | 【实测：`[DI]` 1048 个 id 全唯一】+【文档原文 `selection.md`「`draft.select()` 必须恰好命中一个节点，入口契约为 exactly_one」】 |
| **INV-18** | `volume ∈ [0, 10]`（浮点），且 `volume == 0` 时 `last_nonzero_volume != 0` | 后者为 0 → 取消静音时音量恢复成 0，永久静音 | 【实测：`[SN]` volume=0 的 4 段 `last_nonzero_volume` 非 0】 |
| **INV-19** | materials 表集合必须是 45（L45）或 56（E56）之一，**不得混写**；`extra_material_refs` 长度必须匹配 schema（L45 恒 1 槽 / E56 video 6、audio 4、text 1） | 混写 → 槽位错位（1.4 节），第 2 槽塞进 `placeholder_infos` 而 L45 无此表 | 【实测：`[DI]` 45 表 1 槽；`[EB]` 56 表 6/4/1 槽；`template.tmp` 56 表】 |

### 附：文档原文里另外几条"改了会被规范化掉"的

| 约束 | 原文 |
|---|---|
| `duration` 与 `align_end_to` 不得共存 | 「align_end_to 和 duration 都是时长来源，同一 time 中不得同时输出」 |
| `fit` 与 `scale` 互斥 | 「`fit` 与 `scale` 不得同时输出」 |
| `absolute` 必须同时给 `x` 和 `y` | 「使用 `layout="absolute"` 时必须同时提供数值型 `x` 和 `y`」 |
| `width` 与 `max_width` 不得共存 | 「width, max_width 不得同时出现」 |
| `keyword` 只属于 subtitle | 「父角色：`segment:subtitle`」 |
| `mix_mode` 主轨禁用 | 「只能用于 multi 中的副轨 video 或 image，主轨禁止使用」 |
| `transition` 末段禁用 | 「最后一个或唯一一个 main-track 片段后面没有相邻片段，禁止包含 `<transition>`」 |
| `deform` 不支持 text/subtitle | 「text 和 subtitle 必须阻断」 |
| `speed_curve` 自定义曲线至少 2 点、首点 x=0 末点 x=1 | 「控制点按 x 严格递增排列，首点 x=0、末点 x=1」 |
| `letter_spacing` / `line_spacing` 只能作宿主属性 | 「禁止写成 `<letter_spacing="60"/>` 这种独立标签」 |
| 表达式与选择器上限 | `expression_bytes=1048576`、`selector_bytes=8192`、`statement=1000`、`mutations_per_statement=100`、`fragment_depth=256` |

---

## 附录 A 复跑

```powershell
$T = "C:\AI Video Studio工程参考\jianying_rea2\draft\_tools"
$S = "C:\AI Video Studio工程参考\jianying_rea2\draft\_scratch"

# 1) 引用模型 + 时间模型统计（只读）
python "$T\draft_stats.py" "$S\draft_info.json" --json "$S\out\stats.json"

# 2) 跑 lyra extract 六 scope 并与明文 JSON 对照（只读，只跑 extract）
python "$T\lyra_compare.py" --ref "local://snaptest" --info "$S\engine\snaptest_draft_info.json"

# 3) 19 条不变量
python "$T\check_invariants.py" "$S\draft_info.json" `
    "$S\engine\B4903C74.load.json" "$S\engine\snaptest_draft_info.json"

# 3b) 删段回收计划（只出计划，不写盘）
python "$T\gc_plan.py" "$S\draft_info.json" --drop-index video:432

# 4) 取证脚本（按发现顺序编号，都是只读，输出落 _scratch\out\*.txt）
$T\p00_schema.py … $T\p14_multitrack.py
```

`_scratch\` 里是**真实草稿的副本**。真实草稿目录一次都没写过；lyra 只跑过 `draft extract`（`draft project list` 也只用来看环境），`edit` / `text add` / `apply` 一次没调。

## 附录 B 推翻/修正上一轮的结论

| 上一轮说法 | 本机实测 | 处置 |
|---|---|---|
| 「433 视频段对应 `materials.videos` 里 1 条长素材，说明素材表按**源文件**去重」 | `2.陪玩` 用 294 行材料服务 **2** 个源文件 | 去重键是 **`material.id`**，不是源文件（1.5 节） |
| 「`draft_content.json` 是明文引擎体（2.37 MB）」 | 根目录的 `draft_content.json` **全部是密文**；2.37 MB 那份是 `subdraft\697D288B…`（复合片段内层） | 明文引擎体走 `.backup\*.load.bak` 与 `subdraft\`（0.2 / 0.4 节） |
| 「`tracks=2` 是"另一套旧全量格式"，与 `draft_content.json` 非同快照」 | 半对：`draft_info.json` 是 **L45**、`draft_content.json` 是 **E56**，是两代 schema，同一份草稿的两个落盘产物 | 补齐为三代 schema 表（0.3 节），并拿到**同快照**的并排证据（0.4 节） |
| 「主轨累计 = `draft.duration`」 | 8/11 份成立；`2.陪玩` 差 220,000 µs，因为字幕轨比主轨长 | `duration = 全轨最大 end`（2.5 节） |
| 「`track.flag` 有位含义，可用 lyra 的 `attributes.flag` 对照」 | 31/31 条真实轨道全 0；lyra 的 `flag` 是派生值；E56 根本不落这个键 | 降级为【推断】，并标注"不要赋非 0 值"（3.5 节） |
| 「`attribute` / `layout` / `identify` scope 可用于只读提取」 | 三个 scope 全部 `-100154 extract failed` | 只用 `--scope full`（5.3 节） |