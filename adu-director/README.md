# 导演台 · Director Workbench

把一个剧本拆成能拍的镜头，再变成成片。本地跑，无账号，无邀请码，不联网校验。

核心不是「用 AI 剪视频」，是**约束系统**：画面是纯函数、时间是引用、写入必须过闸门、评分是适应度。

```
剧本 / 一句话创意
   ↓ 拆镜引擎        景别 · 机位 · 运镜 · 焦段 · 时长 · 转场 · 音效
分镜表（可改）
   ↓ 闸门            lint 机器校验 · 原子写入 · 修订 · 可撤回
   ↓ 提示词编译器     Seedance / Kling / 即梦 / Wan / 图像模型
   ↓ 配音             Windows 系统语音，按语音长度回填镜头时长
   ↓ 出片             火山方舟 / 通义万相 / MiniMax / 可灵 / 本地 mock
   ↓ 评分与打磨      五维评分 → 改最弱维 → 重评 → 只收涨分
   ↓ 合成             xfade 转场 · Ken Burns · ASS 字幕 · BGM 混音
mp4
```

## 授权 · 邀请码

结构照 ADu 那套做：**两个 Ed25519 签名的令牌**，客户端只认嵌在代码里的公钥。

```
policy   全局开关 + 公测日期 + 对所有人开放的功能组
grant    每台机器的资格（device 字段绑机器）
              ↓ 存在 data/beta-access.json
本机只验签，改 json 等于没改
```

### 四条不变量

| 不变量 | 实现 |
|---|---|
| 没签名 → 门关 | `evaluate()`：无有效 policy 时 `gate = enforce` |
| 令牌短命 | `iat`/`exp` 默认 14 天，撤销最多活到 exp |
| 防拨钟 | `clock = max(现在, 见过的最大, 令牌 iat)` |
| 副本不算本机 | 设备号 = `sha256("adud-director:" + MachineGuid)[:32]`，取不到才落随机值 |

### 三级放行

```
eligible      有 grant → 全开
openFeatures  policy 里开放的功能组 → 只开那组
都没有        只剩 editing（拆镜 / 分镜表 / 体检 / 评分）
```

功能组按前缀匹配：`open_features: ["editing"]` 同时放行 `editing-media`。

### 签发（你的机器）

```bash
python lic.py keygen                                   # 生成签名密钥对
python lic.py device                                   # 拿本机设备号
python lic.py policy --days 14 --gate on --open editing # 签全局策略
python lic.py grant --bind self --days 30               # 给本机签授权
python lic.py grant --bind open --days 7 --n 5          # 签 5 个通用邀请码
```

### 安装（用户机器）

```bash
python lic.py install-policy '<policy 令牌>'
python lic.py redeem '<通用邀请码>'     # 首次激活时绑本机
python lic.py install '<绑定授权令牌>'
python lic.py state
python lic.py gate on                   # 本地开启强制校验
python lic.py revoke                    # 撤销本机
```

### 被挡的是什么

闸门在**路由入口**，不在后台任务里——放后台会先返回 200 再失败，等于没挡。

| 能力 | 未授权 |
|---|---|
| `read` 拆镜/体检/评分/cue | 放行 |
| `edit` 分镜表/命令/cue 写入 | 放行 |
| `voice` 配音 | 402 |
| `generate` 出片 | 402 |
| `render` 合成/导出 | 402 |
| `auto` 全自动 | 402 |

### 发布注意

`data/keys/signing.key` 是签发私钥。打安装包前把它挪到你自己的服务器，客户端只留 `data/keys/public.json`（公钥表）。
私钥跟着安装包走，等于谁拿到包谁都能签。

## 全自动

一个按钮：剧本进，成片出，中途不等人。`core/autorun.py`

```
1 拆镜 → 2 质量闸门 → 3 提示词 → 4 配音 → 5 出片 → 6 确定性 → 7 合成 → 8 验收
```

全自动 ≠ 一键。一键只是把按钮摆出来；全自动是**每一步都有判定信号**：

| 机制 | 做法 |
|---|---|
| 判定按结果，不按异常 | 出片 0/7 就是失败，哪怕没抛错 |
| 不过就自己改 | 评分不达标/lint 有错 → 自动打磨，最多 2 轮 |
| 改不动就降级 | 出片挂 → 占位帧顶上；合成挂 → 去字幕降码率重试；配音挂 → 无配音继续 |
| 降级不许弄坏片 | 任何降级都在报告里记一条，成片照出 |
| 预算封顶 | 40 分钟 / 200 条付费生成，超了停在那一步并说明 |
| 草稿不许冒充成片 | 素材没齐或配音没齐 → 标 `draft` 并给出 blockers |

实测（mock 通道，720p，7 镜 3 句台词）：

```
breakdown  OK     21ms  7 镜
gate       OK      2ms  评分 94.5 直接过
prompts    OK      2ms  缺 0
tts        OK   1461ms  3/3
assets     OK   2654ms  7/7
purity     OK   2257ms  0 不稳定
render     OK   1561ms  1280x720
audit      OK      2ms  pass
结束 · 8.0s · 出片 7 条 · 达标
```

全流程 **8 秒**。

## 四条约束

### 1. 画面是 t 的函数（`core/purity.py`）

同一时刻两次取帧必须一致。这是其他三条的地基——不能复现就不能并行、不能只重渲一镜、不能比对。

```bash
# 用两种取帧方式（入口 seek / 精确解码）取同一时刻，比平均绝对差
POST /api/projects/:id/purity        # 逐镜抽检，报不稳定项
```

### 2. 时间是引用，不是数字（`core/cues.py`）

写死「第 12.4 秒切」，改一句台词全表全废。所以只存引用：

| 类型 | 含义 | 例子 |
|---|---|---|
| `word` | 台词里第 n 次说某个词 | `{"kind":"word","clip":"sh03","word":"三年"}` |
| `bar` | 音乐第几小节第几拍 | `{"kind":"bar","bar":76,"beat":3}` |
| `clip` | 某镜的起点/终点 | `{"kind":"clip","clip":"sh01","edge":"start"}` |
| `at` | 手输秒数（唯一绝对时间，随 shift 平移） | `{"kind":"at","at":101.2}` |

解析发生在每次取用时，所以镜头一挪，cue 自动跟。三种状态：

- `ok` — 定位成功
- `doubt` — 词还在，但位置变了（台词被改写）
- `lost` — 词没了，**退回上次已知位置**，不丢

实测：把第 1 镜从 3s 拉到 5s，词 cue 从 8.509s 自动变 10.509s；台词改长后同一个 cue 进 `doubt`；把词删掉后进 `lost` 并退回 8.509s。

### 3. 写入必须过闸门（`core/edit.py`）

按语义改，不按文本改。提交 op 列表，**整批校验，一条不合法就一条都不写**。

```
set  text  insert  remove  move  split  merge  ripple
cue  cue_drop  cue_confirm
```

闸门顺序：结构校验 → 语义校验（枚举/范围） → 应用 → lint 比对 → 提交修订

- lint error 数变多 = **拒绝**，不是警告
- 每次写入必须带 `why`，进 `revisions` 表
- `base_revision` 乐观并发：别人改过就拒，不覆盖
- `undo` 按快照整条撤回

实测拒绝样例：

```
景别 '超远景' 不在枚举里：大远景, 远景, ...        → 400
闸门拦下：lint error 从 1 增到 2（S04 既无画面也无台词） → 400
版本冲突：期望 rev 0，当前 4（别人改过了）              → 400
每次写入必须带 why（会显示在历史里）                    → 400
remove: 镜下标 99 越界（共 6 镜）                      → 400
```

原子性验证：一批里第一条合法、第二条非法 → 第一条也不写。

### 4. 评分是适应度（`core/score.py` + `core/autopolish.py`）

五个质量维度（节奏/变化/语法/连续/密度），加一个独立的 `readiness`（素材·配音完备度）。

**质量和原料分开算**——混在一起会出现「一个镜头都没素材反而拿 83 分」。

打磨是爬山搜索：

```
score → 选最弱维 → 规则变异（最小改动） → 重评
      → 只收涨分 → lint 闸门 → 有界取最优
```

实测：

```
评分 94.5（最弱：景别变化 74）
第1轮 景别变化 94.5 → 100.0（1 处改动）✓ 接受
第3轮 镜头语法 100.0 → 100.0  分数没涨   ✗ 丢弃
完成 94.5 → 100.0 达标
```

算子可外挂：传 `planner(dim, shots, card) -> [change]` 就能把 LLM 接进来，默认全规则、离线可跑。

## 启动

双击 `start.bat`，或：

```bash
python server.py 8770
```

打开 http://127.0.0.1:8770

依赖：Python 3.9+（标准库 + Pillow 做占位帧）、ffmpeg、Windows 自带 SAPI（配音）。

```powershell
winget install Gyan.FFmpeg
```

零 Key 也能跑：出片通道选「本地占位」，整条流水线跑通，先在占位片上把节奏、字幕、配音剪好，再换成真模型。

## 两种用法

**一键成片** —— 剧本页右下角「⚡ 一键成片」。拆镜 → 编译提示词 → 配音 → 出片 → 合成，一条命令跑完，日志实时刷。

**分步精修** —— 每步都能单独重跑，改完再往下走：

1. **剧本** 粘贴。认三种写法：
   - 场景标记 `【内景 老式茶馆 清晨】`
   - 台词 `林晚：你还是来了。` / `陈默说：“茶凉了。”`
   - 动作描写：其余行按句切节拍
2. **分镜表** 自动出的表可改。景别/机位/运镜/时长/转场全可调；拖卡片排序；缩略图能直接拖文件进去绑素材；批量改景别；导出纸质分镜脚本（Markdown）。
3. **提示词** 按目标模型重编译，一键复制。角色设定做跨镜一致性注入。
4. **素材库** 上传、预览、绑定到任意镜头，音频可一键设为 BGM。
5. **成片** ① 生成配音 → ② 生成镜头视频 → ③ 合成。无素材的镜头自动出占位帧，先把节奏剪出来。

## 拆镜引擎怎么定镜头

- 场景首镜给建立镜头（远景/全景）
- 台词走正反打：中景 → 中近景 → 特写，每三镜推一格
- 情绪词（哭/喊/颤抖/崩溃）把景别往特写挤
- 动作词（跑/追/打/摔）走跟拍或手持
- 台词时长按 4.6 字/秒算，夹在 1.2–12s
- 场景之间自动换转场（叠化/黑场/白闪轮转）
- 音效按关键词自动打标（雨/脚步/门/车/玻璃/枪）

四种节奏预设：叙事标准 / 广告快剪 / 文艺长镜 / 短视频口播。

台词识别是强式优先、弱式带引号：`角色：台词` 直接命中；`角色说：“…”` 需要引号。所以「陈默没有回答，只是把茶杯推过去」不会被执行成台词。

## 提示词编译

一条 prompt 拆五槽，换模型只动 tech 槽：

| 槽 | 内容 |
|---|---|
| subject | 主体动作；台词镜转成表演描述 |
| camera | 景别 + 机位 + 运镜 + 镜头焦段 |
| light | 按风格映射的光位影调 |
| style | 质感与调色 |
| tech | 画幅 + 模型尾巴 |

七种画面风格：电影感写实 / 广告硬光 / 赛博夜色 / 日系清透 / 胶片复古 / 暗黑悬疑 / 国风写意。

## 出片通道

设置里填 Key，默认通道在 `data/config.json`。

| 通道 | 需要 | 说明 |
|---|---|---|
| mock | 无 | 本地 ffmpeg 生成占位片段，跑通全链路 |
| ark | `ARK_API_KEY` + 模型 ID | 火山方舟 Seedance |
| dashscope | `DASHSCOPE_API_KEY` + 模型 ID | 通义万相 Wan |
| minimax | API Key + GroupId + 模型 | MiniMax video-01 |
| kling | AccessKey + SecretKey | 可灵，HS256 JWT 鉴权 |

鉴权头、异步任务、轮询、下载全部在 `core/generate.py` 里，一条任务一条日志。提交阶段并发 3 条（可改 `concurrency`），失败重试 8 次。

## 配音

走 Windows `System.Speech`，不装包、不联网。中文音色取决于系统装了哪些语音包（默认 `Microsoft Huihui Desktop`）。

关键行为：**按语音长度回填镜头时长**，所以配音改一句，时间线自己跟着变，不用手调。

## 合成细节

- 每个镜头先归一到统一尺寸/帧率/像素格式，再做 xfade 链，素材规格不打架
- 每段多留 1s 素材尾巴（`tpad`），给转场当手柄；不留的话帧不够会直接报错
- `fps` 过滤器必须排在 `setpts` 之后，否则 xfade 拿不到帧率，报 `rate of 1/0`
- 字幕时间轴扣掉转场重叠，和合成用同一套算法，不然越往后漂越多
- 字幕用 ASS + libass 烧录，跑 ffmpeg 时 cwd 切到输出目录，绕开 Windows 路径转义
- 静帧用 `zoompan` 补运镜（推/拉/移/升降各有曲线），所以图生视频之前就能出片
- 配音按镜头起始时刻 `adelay`，BGM 循环 + 淡入淡出 + `amix normalize=0`
- 输出统一加 0.6s 淡出

## 结构

```
server.py            HTTP + 路由，stdlib，无框架
core/db.py           SQLite：projects/shots/assets/renders/revisions
core/storyboard.py   拆镜引擎（规则驱动）
core/lint.py         机器校验层（10 类规则，模型分档）
core/edit.py         受检写入：原子 op 批 + 闸门
core/cues.py         时间引用：word / bar / clip / at
core/score.py        五维评分 + readiness
core/autopolish.py   爬山闭环
core/purity.py       确定性校验：同 t 同图
core/prompts.py      提示词编译器：subject/camera/light/style/tech 五槽
core/tts.py          Windows SAPI 配音
core/generate.py     四家出片通道 + 本地 mock
core/subtitles.py    SRT + ASS + 转场感知时间轴
core/render.py       ffmpeg filter_complex 编译器
core/config.py       data/config.json 读写与打码
web/                 原生 JS 前端，无构建
```

## 接口

```
GET    /api/ffmpeg                         ffmpeg 探测（含 libass）
GET    /api/voices                         系统语音列表
GET    /api/config                         配置（Key 打码）
POST   /api/config                         保存配置
POST   /api/config/test                    通道字段检查

GET    /api/projects
POST   /api/projects                       {name,style,aspect,fps}
GET    /api/projects/:id                   项目 + 分镜 + 素材 + 渲染记录
POST   /api/projects/:id                   {name,style,aspect,fps,meta}
DELETE /api/projects/:id

POST   /api/projects/:id/breakdown         {script,profile,model,cast,keep_ids}
POST   /api/projects/:id/compile           {model,force,cast}
POST   /api/projects/:id/tts               {voice,rate,fit_duration}
POST   /api/projects/:id/generate          {provider,force,height,fps,shot_ids}
POST   /api/projects/:id/render            {height,fps,crf,burn_subtitles,bgm_path,font}
POST   /api/projects/:id/pipeline          {script,steps:[...],provider,...}
POST   /api/projects/:id/cancel            {job_id}
POST   /api/projects/:id/reorder           {ids:[]}
POST   /api/projects/:id/shots             插入镜头
POST   /api/projects/:id/save_shot_media   {shot_id,field,path}
POST   /api/projects/:id/assets            multipart 上传

PATCH  /api/shots/:id                      任意字段
DELETE /api/shots/:id
DELETE /api/assets/:id

GET    /api/projects/:id/srt|ass|txt|md|diag
GET    /api/job/:id                        长任务进度 + 日志
GET    /media?p=<绝对路径>                  带 Range 的媒体预览
```

长任务（配音/出片/合成/一键）全部丢后台，返回 `job_id`，前端轮询 `/api/job/:id`。

### 约束系统相关接口

```
POST /api/projects/:id/edit        {ops:[], why, base_revision}   受检写入
POST /api/projects/:id/undo                                       撤回最近一次
GET  /api/projects/:id/revisions                                  修订历史
GET  /api/projects/:id/cues                                       解析后的 cue + 时间轴
POST /api/projects/:id/purity                                     确定性校验
GET  /api/projects/:id/score                                      评分卡
GET  /api/projects/:id/lint?model=&strict=                        机器校验
POST /api/projects/:id/autopolish {rounds,target,model,apply}      自动打磨
```

## 接别家模型

`core/generate.py` 里一个通道就是两个函数：

```python
def my_submit(cfg, model, prompt, negative, aspect, duration, image_url=None, **kw):
    d = _http("https://api.example.com/v1/video", "POST",
              {"Authorization": "Bearer " + cfg["keys"]["mine"]},
              {"model": model, "prompt": prompt, "ratio": aspect, "sec": duration})
    return d["id"]

def my_poll(cfg, task_id):
    d = _http(f"https://api.example.com/v1/video/{task_id}", "GET",
              {"Authorization": "Bearer " + cfg["keys"]["mine"]})
    if d["state"] == "ok":
        return {"status": "done", "url": d["video_url"]}
    if d["state"] == "err":
        return {"status": "failed", "error": d.get("msg", "")}
    return {"status": "running"}
```

再登记进 `PROVIDERS` 和 `REQUIRED`，界面下拉里加一项就行。

## 数据在哪

```
data/config.json      配置与 Key
data/director.db      项目库
data/media/<pid>/     上传素材、生成的片段、配音 wav
data/export/<pid>/    成片
```

自测脚本：`python test_e2e.py`（需先起服务在 8771 端口）、`python test_round2.py`。