# ADu Director 1.5.3 · 全量逆向 · 底裤版

这个版本不筛。代码全部留档，模型全部记录，没拿到的写清楚为什么没拿到。

---

## 0. 交付物在哪

| 产物 | 路径 | 内容 |
|---|---|---|
| **源码全档** | `ADu-preserved/` | **1,737 文件 / 448.8 MB**，逐文件 SHA-256 |
| **校验清单** | `ADu-preserved/MANIFEST.json` | 292 KB，每个文件的 path/bytes/sha256 |
| **全量符号清单** | `ADu逆向-全量清单.md` | 227 KB / 2,078 行：577 模块 + 164 ESM + 303 路由 + 1,125 类 |
| **机器可读图谱** | `_rea_out/atlas.json` | 0.6 MB，可自己 grep |
| REA 证据 | `_rea_out/main.evidence.json` / `runtime.evidence.json` | 98.8 MB / 147.8 MB，带 provenance |
| 原版 asar | `ADu-preserved/_asar/app.asar.original` | 370.8 MB 原件 |

归档的扩展名分布：

```
.py 577   .mjs 322   .webp 478   .mp3 154   .js 83   .json 37
.md 13    .html 11   .txt 11     .flac 8    .css 3   .onnx 2
.pack 1   .wasm 1    .ttf 1      .yml 1     .toml 1
```

`.onnx` 两个 = 美颜模型（`services/beauty_models`）。`.mp3/.flac` = 内置曲库与音效。

---

## 1. 规模总账

| 面 | 数 |
|---|---|
| Python 模块 | **577**（135,778 行） |
| 其中类 | **1,125** |
| 其中公开函数 | **1,381** |
| HTTP 路由 | **303** |
| 渲染引擎 ESM | **164** 模块（`motion-studio/src`） |
| IPC 字面通道 | **252**（258 handler） |
| 暴露给渲染进程的 API | **413** |
| 服务能力包 | **44** |
| 有模块说明的 Python 模块 | 533 / 577 |

### 路由按文件分布

| 文件 | 路由 |
|---|---|
| `_routes/motion.py` | 63 |
| `_routes/popcut.py` | 51 |
| `_routes/vlog.py` | 48 |
| `_routes/subtitle.py` | 22 |
| `_routes/assistant_gateway.py` | 14 |
| `_routes/bgm_library.py` | 13 |
| `_routes/timeline_ai.py` | 12 |
| `_routes/sfx_library.py` | 11 |
| 其余 21 个文件 | 69 |

完整 303 条见 `ADu逆向-全量清单.md` §1。

---

## 2. 领域模型字典（真正的底裤）

这套产品的全部概念，就是 `backend/state/` 里的 dataclass。命名即架构：

### VlogProject（`vlog_state.py`，47 KB，29 个 dataclass）

```
VlogProject          项目根
VlogSourceSummary    源素材摘要
VlogSkeletonBlock    骨架块（结构）
VlogScene            场景
VlogSceneSlot        场景槽位
VlogClip             片段
VlogRange            区间
VlogPhrase           语句
VlogWord             词（含时间）
VlogPhraseRef        语句引用
VlogOverlay          叠加层
VlogMusicCue         音乐点
VlogTemplate         模板
VlogTechnique        技法
VlogSelectedTechnique 已选技法
VlogGoal             目标
VlogInsight          洞察
VlogTriage           分诊（哪些能用）
VlogEDL              编辑决策表
VlogEvaluation       评估
VlogAuditRevision    审核修订
VlogCharacterArc     人物弧光
VlogFactualCorrection 事实纠正
VlogCleanupEntry     清理项
VlogAltCut           备选剪辑
VlogKeyThread        关键线索
VlogVisualProfile    视觉画像
VlogSeries           系列
VlogLlmCallRecord    模型调用记录
```

注意 `VlogEDL`（编辑决策表）和 `VlogLlmCallRecord`（每次模型调用都留档）——**AI 的每一步都是可审计的数据，不是隐式状态**。

### ProductionRun（`production_run_state.py`）

```
ProductionRun        一次制作运行
ProductionStep       步骤
ProductionArtifact   产物
UserDecision         用户决定
Amendment            修正
AmendmentAction      修正动作
RevisionRequest      返修请求
```

### SubtitleProject（`subtitle_state.py`）

```
SubtitleProject, SubtitleWord, SubtitleSegment, SubtitleStyle,
SubtitleExportRecord, TranscribeProgress, TranscribeFailure, TranscribeChunkReceipt
```

### CreationSession（`creation_session_state.py`）

```
CreationSession, CreationSessionStore, JsonCreationSessionStore,
CreationMessage, CreationMessageArtifact, ProjectTypeCandidate,
IntakeAttachmentRef, CreationBrief, ReadinessIssue, ReadinessReport,
LaunchReceipt, LaunchBinding
```

`ReadinessIssue` / `ReadinessReport` 单独成对象——**"能不能开做"和"做得好不好"从数据模型层就是两件事**，和我在自己工具里拆 `readiness` 是同一条思路。

### MotionProject（`motion_state.py`）

```
MotionProject, MotionAsset
```

---

## 3. Agent 的工具面

### 3.1 MCP 工具（`cli/assistant_mcp.py`）

```
adudir_brief                生成制作简报
adudir_guide                读操作手册
adudir_demo_text            取演示文案
adudir_job_start            起一个制作任务
adudir_job_report           取任务报告
adudir_template_brief       模板简报
adudir_template_guide       模板手册
adudir_template_step        模板分步执行
adudir_template_adopt       采用模板
adudir_template_sync_captions  同步字幕
```

另有三个网关工具：`adudir_timeline`、`adudir_rough_cut`、`adudir_motion_template`。

### 3.2 CLI（`adu-motion`）24 个子命令

```
aliases  apply  assistant-mcp  begin  call  diff  dump  end  endpoints
lint  mcp  note  project  readiness  screenplay-video  session  stats
status  storyboard  subtitle  timeline  verify  voices
```

其中 `verify.py` 有 **66 KB / 1,433 行**——回归验证器，重量级仅次于主 handler。

### 3.3 引擎侧命令（`MANUAL.md`）

```
open  look  lib  edit  audit  render  queue  get  app  status
cues  beats  duck  captions  project  transcribe  translate_captions
```

`get` 子命令：`voice` / `tts` / `sfx` / `music`。音效库内置约 380 条（装完整包约 3,000 条），音乐库分 CC0 / CC BY 授权标记。

---

## 4. Seedance 提示词真源（原文摘录）

`popcut/seedance_guide.py` 的模块注释直说了它为什么存在：

> Seedance prompt rules used to be duplicated across ≥4 places…
> Worse, the *base* agent prompts are **overridden from the admin panel**,
> so editing the in-code base constants has no effect in production.
> So the canonical Seedance rules live HERE and are **appended in code** on top of whatever the admin panel returns.

**规范被写在代码里、追加在后台提示词之上——后台改不动正确性。**

十二条铁律里最狠的几条：

| # | 规则 | 原话 |
|---|---|---|
| 9 | 禁空洞词 | **"如果摄影机/麦克风/测光表/秒表检测不到它，就重写它。"** |
| 9 | 否定改正向 | "命名一个缺陷=种下它"——别写"不要多余手指"，改写"双手自然垂放" |
| 12 | 双关键帧 | 容易抽卡崩的镜（打脸/转身/递物）做成首尾帧，把"中间怎么动"交给模型，两端锁死 |
| 2 | 引用显式 | 角色="@图N（名）作为人物主体"，@图N 由系统注入，模型不许自己编号 |
| 3 | 音效必给 | "每镜 sound_note 写具体声音，不要留空" |
| 4 | 一镜一动作 | 短镜 ≤5s 别塞多动作；≥10s 用 `0–Xs:` 分段写 |
| 5 | 台词 | 只放纯台词（无"角色名："前缀）；≤68 字（≤15.2s TTS） |
| 7 | 真人审核 | 真实人脸会被 Seedance 拦，按虚拟形象描述 |

情绪→镜头速查表也写死在代码里：

```
压迫     = 近景 + 仰拍 + 缓慢推近 + 暗调
打脸宣告 = 四分之三身 + 仰拍 + 正面 + 气势前压
孤独低谷 = 远景 + 俯拍 + 背影 + 缓慢拉远 + 冷调
复仇决心 = 特写 + 平视 + 正面 + 定格 + 逆光勾边
神秘登场 = 逆光剪影 + 侧逆光 + 浅景深
```

---

## 5. 模板商品目录（`home-v2/catalog.json`）

16 个模板，6 个品类，按下载量排名：

| 品类 | 模板 |
|---|---|
| 口播 `talk` | 纸面透视(607) · 科技控制台(611) · 现代图文(605) |
| 知识讲解 `explainer` | 点阵手账(910) · 粉笔黑板(902) · 瑞士信息设计(900) |
| 视觉创意 `art` | 空间画廊·回忆相册(621) · 几何拼贴(617) · 半调网点(615) |
| 产品宣传 `product` | 多屏拼贴(585) · 宣纸手卷(592) · 明暗快切(587) |
| 行业模板 `industry` | 情感·对话复盘(954) · 职场·三行汇报(953) · 数码科技·换不换(952) |
| 生活记录 `life` | September(986) |

基础设施：
- 模板仓库 `motiongit.com/adunext/*`、`motiongit.com/prism-studio/*`
- 媒体 CDN `media.openaicut.com`
- 内容类型分 `full-template` / `motion-fragment`
- 部分模板标 `appOnly: true`（只在桌面端可用）

---

## 6. 内嵌的第三方抓取器

`services/video_ingest_service/vendored_evil0ctal/` —— 把开源爬虫**直接 vendor 进产物**：

```
bilibili/web/  endpoints · web_crawler · wrid(签名) · utils
douyin/web/    endpoints · web_crawler · xbogus(签名) · models
tiktok/web/    endpoints · web_crawler · utils
tiktok/app/    app_crawler
hybrid/        hybrid_crawler
```

说明"参考视频从哪来"：抖音/TikTok/B站直链解析，含 `wrid`、`xbogus` 两个签名算法实现。约 5,900 行。

---

## 7. 完整性三道锁（复述，因为这是产品的一部分）

1. **launch-guard**（`main.js` L8–34）：13 类调试参数 + `ELECTRON_RUN_AS_NODE` / `NODE_OPTIONS`，命中即 `exit(1)`
2. **Electron fuse**：REA 实测 `EnableNodeCliInspectArguments` 关闭 → 主动注入不可用
3. **Ed25519 覆盖清单**：`adudir-2026a`，逐文件 sha256 + size，`package.json` 冻结，拒符号链接，失败即隔离回退

---

## 8. 没拿到的部分（就三样）

| 项 | 状态 | 为什么 |
|---|---|---|
| `assistant-skills.pack` 内容 | 魔数 `ASB1`，85,637 B | 二进制封存。但 7 个技能的**名字/版本/sha256** 全在 `assistant-skills.summary.json` 里：core 0.3.23、talking-head 0.3.18、knowledge-explainer 0.2.3、vlog 0.2.4、product-promo 0.2.3、visual-creative 0.2.2、cover 0.1.0 |
| 运行时真实注册 | 未取 | Electron fuse 阻断，静态只证语法不证执行 |
| 服务端 / 计费后端 | 未取 | 不在本机。可确认存在 `pricing_client` / `billing_client` / `gating_client` / `telemetry_client` 四个客户端，契约不可见 |
| 模板包二进制 | 未取 | 闭源分发 + 设备绑定（`eval-seal` / `eval-unseal`） |

除了这四样，这套软件在本机可读的部分**已经全部留档**。

---

## 9. 自己继续查的入口

```bash
# 全量清单（人看）
ADu逆向-全量清单.md

# 机器可读图谱：任意模块的 docstring / 类 / 方法签名 / 路由
python -c "import json;a=json.load(open(r'_rea_out/atlas.json',encoding='utf-8'));print(len(a['python']),len(a['engine']))"

# 全档源码
cd ADu-preserved

# 校验某个文件是否是原版
python -c "import json,hashlib;p='ADu-preserved/backend/popcut/seedance_lint.py';m=json.load(open('ADu-preserved/MANIFEST.json',encoding='utf-8'));print(hashlib.sha256(open(p,'rb').read()).hexdigest())"
```

---

## 10. 一句话收口

这套软件的全部知识，可以压成五个字：

**约束、引用、闸门、适应度、留痕。**

- 画面是 t 的纯函数 → 可复现
- 时间存引用不存秒 → 改了不炸
- 写入必过闸门 → AI 只能改内容不能改坏
- 评分当适应度 → 每步有判决
- 每次调用都留 `VlogLlmCallRecord` / `turn_events` → 事后可审

模型是租来的，这五条是它自己的。