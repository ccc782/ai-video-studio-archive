---
skillId: mg-sdk
name: mg-sdk
description: MG 动画和 MG 节点任务使用此 Skill，默认交付可播放、可调参的 MG 节点与标准 ZIP；用户明确要求视频时从同一 Canvas 工程导出 MP4 并添加视频节点。普通视频剪辑、花字叠加和 Python 图像处理按任务需要选择工具。
---

# mg-sdk

开始前，若当前任务此前尚未调用 `FindSkills`，必须先调用它，结合用户目标、素材用途和风格偏好检索相关的 MG 风格 Skills；已调用则复用本任务已有的匹配结果，不为加载本 Skill 重复检索。按返回的安装状态和工具契约加载适用的风格 Skill，再开始创作。当 FindSkills 搜索结果包含「C2V 代码成片与动效」时，必须使用结果返回的 skillId 完成安装并加载，读取其完整入口说明后再继续执行。若已安装，则直接加载。

当前任务一旦命中 `mg-sdk`，后续剪辑由主脑直接完成：在本 Skill 的 MG 工程与标准工具链中编排镜头、素材时序、字幕动效、音频剪辑、混音和合成，不再调用 `editing_agent`，也不将已生成的图片、视频或音频交给 Editing Agent 组装。风格 Skill 提供创作规则，制作与交付仍遵循本 Skill；生成素材后继续完成同一 MG 工程，遇到问题按本 Skill 处理，不切换到 Editing Agent 兜底。

交付可播放、可调参的画布 MG 节点和可搬运的标准 ZIP，保留动画作者源码。使用宿主已部署的标准 MG SDK，新建默认选择 HTML，纯 Canvas 2D 可使用 scene.mjs 作者接口；两种入口的制作期预检、关键帧和播放统一使用客户端 CEF。

PC 渲染宿主固定为 CEF。`native-canvas` 只兼容 scene.mjs 作者接口，不代表独立渲染器；不得改用 Bun Canvas、Playwright 或外部 Chromium 绕过失败。CEF 连接或部署失败时报告具体错误，不改写原工程来掩盖宿主问题。打包和导出各占一次 Shell 调用，命令直接使用宿主注入的 Bun 和脚本路径。打包可后台等待，视频导出必须前台执行。

本 Skill 的渲染、离线和打包约束仅适用于 MG 动画子任务。普通花字、歌词字幕、图表、抠图或视频合成可按需要使用 Python、Pillow、NumPy、OpenCV 或 ffmpeg；需要制作为 MG 节点时再使用本 Skill。Python 也可用于准备 MG 包内的图片等素材。

## 选择风格与创作

已根据用户需求、上下文或已加载 Skill 决定询问内置 MG 风格时，使用 `questions` 的 `single_choice`，保留 1～4 个与本次内容相关的候选文案，并把推荐项排第一。仅当当前 `questions` 工具 schema 声明支持 `presentation` 且其 `kind` 支持 `motion_graphic_style` 时，附加 `presentation: {"kind":"motion_graphic_style","style_ids":[...]}`；每个 ID 与 `options` 同位置候选一一对应，使用下方风格索引链接的文件名（不含 `.md`），例如 `01-flat-vector`、`04-3d-render`。此时宿主为候选显示标题、封面和样片，并允许从全部内置画风中另选；否则省略 `presentation`，沿用普通文字单选问卷，不向用户提示封面、预览或“全部画风”等能力。允许用户自定义时继续设置 `allow_custom_input:true`；预设和自定义输入互斥，最终仍返回所选文案。按回答继续读取对应风格资料和制作，不改用画布的生成提示词或生成接口。这只是已决定提问时的展示格式，不增加必问或重复确认；非内置风格仍用普通问卷。

1. 先沿用已检索并加载的 MG 风格 Skill；需要包内风格参考时，再读取 [风格索引](references/styles.md)，按目标选择风格，只读取对应的 `references/upstream/prompts/*.md`，不把 15 份提示词全部灌入上下文。用户已指定的风格、时长、比例、内容和音乐优先；其他情况下按目标选择合适风格。
2. 上游提示词是创作参考。保留其 `Signature features`，将 `Creative seed` 换为当前内容；其中固定 10 秒、30 fps、品牌名、安装命令、示例工具链和另开 AI 会话均不是本任务要求。按所选路线接入 MG SDK 逐帧合同。3D、材质和物理效果以实际运行环境的能力为准；使用视觉近似时说明边界，不将近似表述为已复现 PBR/物理模拟。
3. 保存 `mg-source/` 下的作者工程（如 `scene.mjs` 或 `index.html`）、`request.json`、节拍表 `mg/cues.json` 和素材来源 `mg/CREDITS.md`。第一帧有明确画面，安排起势、发展、高潮和收束；先确定镜头承接和主要视觉元素，不靠大字轮播代替 MG 编排。
4. 默认 24 fps，尺寸按用户要求；未指定时 1920×1080。节拍和歌词必须来自已有内容或真实音频证据，必要时用 hub-cli 转写已授权素材。随机数必须有种子，动画按 `time` 直接求值，禁止依赖当前时钟或上一帧状态。

## 准备与结果复用

- 先加载本路线所需 Skill。媒体没有真实本地路径时，按 hub-cli 导出并使用成功回执中的路径；`artifact://` 不能直接交给 ffmpeg。读取 Skill 与依赖其规则的首次执行不能并行。
- 输入路径确定后，把必要的元数据读取、转写及本地确定性分析按依赖组织成一批；转写保持 hub-cli 的前台执行域，先检查实际状态再处理结果。只有画面编排需要时才分析音乐强弱、起音或节拍，同一媒体和参数不重复计算。能量与起音不能直接当作已核验节拍，转写不能代替音乐判断。
- 长片或多阶段任务可把源引用、成功导出路径、必要元数据、转写结果路径、实际分析参数和结果保存在 `mg/analysis.json`，镜头与歌词时间写入 `mg/cues.json`；已有等效记录直接复用，不为凑文件补造事实。输入或参数变化时只重做受影响分析，模型按需读取明细。
- 按所选路线加载已授权中文字体：原生 Canvas 在 setup(api) 中使用 await api.registerFont(包内相对路径, 字体名)，浏览器工程使用包内字体和 @font-face/FontFace 并等待 document.fonts.ready。用真实中文关键帧核验；没有缺字或注册错误时，不另做字体遍历、字体测试图或模块导入测试，真实错误出现后再定向排查。
- 以下命令相对任务 workspace 根目录执行，或显式指定一致的 `workdir`。不要先切入 mg-source 再传 --source mg-source；工程素材使用包内相对路径。批次逐项检查关键退出码与业务回执，前置失败即停止依赖步骤；直接消费渲染输出，不用 `head` / `tail` 或追加成功命令掩盖失败。

## 默认交付：标准 MG ZIP → MG 节点

Host 在普通 Shell 注入 `CUSTOM_AGENT_MG_PACKAGER`、`CUSTOM_AGENT_MG_VIDEO_EXPORTER` 和 `CUSTOM_AGENT_BUN_EXECUTABLE`，SDK、浏览器或原生 Canvas 依赖来自已部署运行环境。以下合同已覆盖当前任务时直接使用，仅在参数不明确、版本变化或实际错误时定向查看帮助；不猜客户端目录，不安装替代依赖：

### 已有 MG 的二次修改

用户引用已有 MG 并要求修改时，目标是原节点。先通过 `find_nodes` 或 canvas document get-node 确认真实 nodeId，再执行：

```sh
hubcli canvas motion-graphic checkout --node-id "<原 MG nodeId>"
```

回执给出 `revision`、`targetStateToken`、`originalSourceHash`、`sourceOrigin`、`sourceDirectory`、当前 `parameters/range`。`sourceDirectory` 是本次任务内的作者工程副本绝对路径；Host 已把节点当前参数合入 request.json.params。Host 始终从当前节点托管 ZIP 的独立 authoring/project 快照恢复（sourceOrigin=archive），不依赖节点的本机源码目录。不支持缺少独立作者快照或 request.json 的旧包。originalSourceHash 是合入当前参数前的作者工程摘要，仅供识别；更新使用 checkout 返回的 revision 和 targetStateToken 防止覆盖新版本。`sourceRecorded=false` 只表示没有外部绑定，仍应调用 checkout。只修改返回的副本，不把旧工作目录当作已保存的源码基线，不自行从播放产物猜测源码，不创建替代节点。checkout 明确返回作者快照不可恢复、授权失败时如实报告，保留原节点并停止源码修改；不要扫描其他任务目录猜绑定。“重新生成内容”仍通过原节点 update 交付，只有用户明确要求新增节点或另建版本时才使用 import。

从包内恢复的工程还返回 `authoringFile`，位于工程目录旁的 `<sourceDirectory>.authoring.json`。编辑前读取该文件，遵守其中的持续约束、风格快照和静音选择，用户未要求时保持不变。保留它与工程的相邻位置；打包器保留默认读取能力；Agent 仍显式传 `--authoring "<checkout.authoringFile>"`。已有 `audioChoice=silent` 会继续静音，用户明确要求启用音轨时才更新该文件中的选择及工程音轨声明。工程内已有音轨按原声明保留，不因修改字幕而移除。

修改源码后执行下方 pack，使用未占用输出文件名。pack 回执的 `sourceDirectory/sourceHash` 标识本次作者工程；携带作者元数据的 HTML/Canvas 工程保留作者归档与音轨，下一轮 checkout 继续传递元数据。登记 ZIP 后，Write 一个请求文件（路径填写真实绝对路径，不能保留占位符）：

```json
{
  "request_id": "<本次交付的稳定 request_id>",
  "preconditions": {"targetStateToken": "<checkout.targetStateToken>"},
  "input": {
    "nodeId": "<原 MG nodeId>",
    "expectedRevision": 1,
    "assetId": "<新 ZIP 登记回执的真实资产 UUID>",
    "sourceDirectory": "<pack.sourceDirectory>",
    "sourceHash": "<pack.sourceHash>",
    "parameters": {"title": "<按资源 schema 填写完整最终参数>"},
    "range": {"startUs": 0, "durationUs": 3000000}
  }
}
```

```sh
hubcli canvas motion-graphic update --file mg-update.json
```

expectedRevision 和 targetStateToken 使用 checkout 回执，不自行刷新后强制覆盖。parameters/range 保留用户未要求修改的当前值；range 不是动画总帧数，新包不足以承载原范围时先处理明确的时长要求。仅修改已声明参数可跳过源码打包，读取当前节点 revision 和 stateToken 后，update 带 nodeId、expectedRevision、完整 parameters/range 以及 preconditions.targetStateToken，保留 ZIP 资源。两条路径都保持 nodeId，不追加 generationHistory，不显示多个版本，不默认导出 MP4。pending 按原 requestId 查询 operation get；冲突重新读取并判断，不重发成功阶段。

### 新建 MG

MG 打包器使用已部署的离线 SDK，不安装渲染依赖。只有用户明确要求配音、对白或配乐时，才按授权范围生成对应语音或音乐；不因音轨缺失主动调用付费生成。

先按风格索引确定作者接口，再准备工程。默认 template 创建 HTML/CEF 工程：

```sh
"$CUSTOM_AGENT_BUN_EXECUTABLE" "$CUSTOM_AGENT_MG_PACKAGER" template --out mg-source
```

只有明确为纯 Canvas 2D、无需 DOM/CSS/SVG、WebGL/3D 或复杂后处理时，才使用 `template --renderer native-canvas --out mg-source`。既有工程沿用原入口，pack 不接受 renderer 参数，不通过模板重建来切换已有工程。旧部署不支持所选入口或参数时报告版本/能力缺口，不静默改走另一条路线。

HTML/CEF 以 `index.html` 为入口，可按需求使用 DOM、CSS、SVG、Canvas、WebGL 或已部署的框架适配器。页面实现 window.__LYRA_MG_SOURCE__ version 1，提供 initialize、renderFrame、所需的 updateParameters 和 dispose；按 SDK 传入的 time_ms/index 直接求值。capture:'viewport' 捕获整个页面，capture:'canvas' 捕获指定 Canvas，按内容选择。全部依赖离线随包提供，并通过客户端 CEF 做适配与校验；其他框架使用其受控 seek/render 接口接入同一协议。

选择 Canvas 模块接口时，使用 `scene.mjs` 与 `request.json`。scene.mjs 导出可选 config（设计 width/height）、可选 async setup(api)、必需 render(frame) 和可选 dispose(state)。setup 返回的 state 传给每次 render；api 提供 createCanvas、await loadImage(包内相对路径)、await registerFont(包内相对路径, 字体名)、params、random。render 接收 ctx、time（秒）、frame/index、fps、width/height（设计尺寸）、frameCount、progress、params、state、random；按传入时间直接计算画面。源码通过浏览器适配页在 CEF 中执行，使用浏览器 Canvas 2D API，不支持 Node/Bun 模块、process 或文件系统接口。本地模块使用包内相对 import，图片和字体通过 api 加载。设计尺寸与输出尺寸不同时自动缩放，参数变化会重新 setup。

各路线都须保持离线、确定性的逐帧控制：动画不能依赖墙钟、未受控的 RAF/定时器或无种子的随机数，同一时间和参数下跳转、暂停、重新初始化应得到一致画面。缓存不可因帧序变化影响画面，参数更新必须实际生效。素材使用包内相对路径，不把宿主绝对路径写入 ZIP。

作者工程保留一个明确入口，不能同时放 scene.mjs 与 index.html。已有工程沿用其可用路线；需要迁移时先保留原源码，再完成入口与绘图逻辑适配。原生 Canvas 生成的播放包含自动添加的 index.html 与浏览器适配器，不能将播放包当作者工程修改。

已有节点的源码修改将下面的 `--source mg-source` 替换为 checkout 回执的真实 `sourceDirectory` 绝对路径；不能误用新工作区中继承的同名旧工程。

`request.json` 使用 lyra.mg-render.v1，包含偶数 width/height（2–4096）、fps（整数 1–60）、frame_count（正整数且不超过 2147483647）、params、inputs:{}、seed。时长等于 frame_count/fps，默认 24 fps；按用户要求设置总帧数，不额外限制单包秒数，不因长片拆分。作者入口单文件不能当作标准 MG 播放包。标题、颜色等可编辑项定义在 parameter-schema.json 和 editor.json，字段必须与 params 及代码一致；节点是整体 MG，不是每个图形分别拆成可编辑节点。

只在 editor.json 暴露作品真正使用的参数。参数类型 `boolean` 的控件写 `toggle`。数值上下界写在 parameter-schema.json 的 `minimum/maximum`，滑块可用 `uiMinimum/uiMaximum` 缩窄范围；单位写到 label。按打包错误的 `issues[].at/parameter/actual/hint` 一次修正所有字段，不查安装目录猜合同。

新建和修改后打包均由 Agent 显式传 `--authoring`。checkout 返回 authoringFile 时使用该真实路径，保留已有持续约束、风格与静音选择；未返回时先用 Write 在任务 workspace 创建 `mg-authoring.json`，无额外元数据时内容为 `{}`。元数据文件放在作者工程目录外；打包器不强制补作者快照。

```sh
"$CUSTOM_AGENT_BUN_EXECUTABLE" "$CUSTOM_AGENT_MG_PACKAGER" pack --source mg-source --out "$CUSTOM_AGENT_OUTPUT_DIR/animation-v1.zip" --frames "$CUSTOM_AGENT_OUTPUT_DIR/keyframes-v1" --authoring mg-authoring.json
```

Windows PowerShell 的同一调用为

```powershell
& "$env:CUSTOM_AGENT_BUN_EXECUTABLE" "$env:CUSTOM_AGENT_MG_PACKAGER" pack --source mg-source --out "$env:CUSTOM_AGENT_OUTPUT_DIR/animation-v1.zip" --frames "$env:CUSTOM_AGENT_OUTPUT_DIR/keyframes-v1" --authoring mg-authoring.json
```

二次编辑使用 checkout 的 sourceDirectory 和 authoringFile。先用独立工具调用准备素材和 JSON。打包或导出时用 Shell 的 `workdir` 指定工程所在目录，直接运行一条官方命令。读取回执、列目录或处理截图放在后续调用中。遇到 `MG Shell command was not granted CEF access` 时，按回执原因拆开调用，仅重试被拒的 MG 步骤。已有输出使用新文件名。打包只执行上述单条命令，不追加 echo、管道或文件命令。以官方 pack 回执的 status 为准：failed 时读取 error/issues，不进入导入，即使 Shell 的 exitCode 为 0。若稳定复检仍失败，先查看 check、frame 和 comparison 的两张 PNG、像素差，只改变一个绘制因素对照，不反复重写整个工程。

需要查看特定时间点时，先用 Write 在作者工程外保存 `mg/moments.json`，例如 `[{"timeSeconds":6,"kind":"hold","label":"标题定格"}]`。在上方同一条 pack 命令追加 `--review-moments mg/moments.json`，同时传 `--frames`。一次最多指定 6 个片内时间点，秒数从 0 起且小于总时长。`hold` 取该时刻所在帧，`transition` 取其前后相邻帧。首、中、尾保留，重复帧合并。按回执 `reviewFrames[].index` 从 `frames` 目录读取 `frame-<index>.png`。直接使用原时长工程，无需截短 request.json 或编写 CEF 抽帧脚本。

按所选作者接口执行打包与预检，生成标准 manifest、文件哈希与 ZIP。Canvas 模块在 CEF 中执行所有帧，并验证首中末帧倒放 seek、暂停稳定、新实例一致性和参数合同；HTML/框架通过 SDK 与同一 CEF 验证离线加载及受控逐帧能力。以实际回执的 host、checks 和 scope 说明验证范围，host/renderer 必须为 cef；抽样预检不代表完整动画已验收。缺少 SDK、CEF 宿主、协议或本地资源时必须报错，不能退化为录屏、其他渲染器或 MP4。Read 输出的 CEF PNG，检查文字、构图、层级与所选风格，客户端交互播放仍需另行验证。输出拒绝覆盖，新版本使用新文件名。长时间打包沿用 Shell background:true 的等待、取消和恢复机制。

打包回执里的 `preflight.parameterEffects` 区分 changedAtFrame、noChangeObserved 和 untested。对已暴露但采样无变化的控件，核对作者代码与出现时刻，在 --review-moments 中加入它生效的片段；确实未使用的控件应接入绘制或移除。只有参数变体可执行不能说明画面变化。

视觉验收按关键事件（例如爆炸、躲避、交会）选帧，读取 video-workspace-tools 的预览批次协议，把采样图注册成批后 Read。只有 `previewBatch.delivery=sent_to_model` 且 `deliveredCount=expectedCount` 才能据图评价，并给出对应帧号的观察。委派需要验画的制作或审图任务前，主 Agent 用 `hubcli agent models` 核对能力，按用户的模型选择约束为审图步骤分配 images=true 的模型。若制作模型不能收图，把关键帧按宿主支持的产物交接给能收图的主 Agent 或审查子任务；子任务不能自行再委派。没有可用视觉模型时，明确报告“技术预检通过，画面未审”，保留包与采样帧；PNG 尺寸、哈希和模型文字描述都不能作为已看图回执。

加载 hub-cli 和 canvas-cli，先登记 ZIP，再使用回执中的真实 `data.asset_ids`（不是路径，也不编造 ID）；已知且仍适用的帮助与成功回执直接复用，仅在实际缺口时查询具体命令帮助。

按当前 asset import 帮助登记 `host-file://task-output/animation-v1.zip`；成功后执行：

```sh
hubcli canvas motion-graphic import --request-id "<本次交付的稳定 request_id>" --input '{"assetId":"<真实 ZIP 资产 UUID>","title":"MG 动画","sourceDirectory":"<pack 回执中的真实绝对路径>","sourceHash":"<pack 回执中的源码 hash>"}'
```

新命令只消费当前任务可用的托管 ZIP，复用工具栏导入的标准化、资源登记和 motionGraphic.add 事务。本地生成必须同时提交 pack 的 sourceDirectory/sourceHash，Host 校验工程和播放包的关联，节点只保存托管 ZIP 资源，不持久化本机源码目录；无作者快照的包不支持源码 checkout。只有 status=applied 才能说已添加 MG 节点，返回 result.single.nodeId。pending 或未知先按原 request_id 恢复/查询 operation get，不换 ID 重建；相同请求重试复用资产与节点。check 只做包及节点校验，不登记资产或写入画布。MG 导入与更新单独执行，不放入 batch。

保留 mg-source、节拍表及 CREDITS。未明确要求视频时，交付标准 ZIP 和 MG 节点即结束；“MG 动画”“MV”“长片”本身不触发 MP4 导出。配音/音乐按用户授权处理，不主动调用付费生成；浏览器包带音频时需满足标准 SDK 音频声明，不用隐藏媒体时钟代替帧协议。

## 用户明确要求视频：Agent 导出 MP4 → 添加视频节点

用户明确说“导出视频”“MP4”或“合成为视频并添加画布”时，完成默认 MG 节点后继续本节。新建且要求 Agent 直接导出视频的工程选择本脚本支持的 scene.mjs Canvas 路线。已有 MG 先用上述 checkout 取得真实 `sourceDirectory`，其中 request.json.params 已合入节点当前参数；直接复用该工程，不重新生成动画、不更新或替换原 MG 节点。

```sh
"$CUSTOM_AGENT_BUN_EXECUTABLE" "$CUSTOM_AGENT_MG_VIDEO_EXPORTER" --source "$CUSTOM_AGENT_OUTPUT_DIR/animation-v1.zip" --out "$CUSTOM_AGENT_OUTPUT_DIR/animation-v1.mp4"
```

Windows PowerShell 的同一导出为

```powershell
& "$env:CUSTOM_AGENT_BUN_EXECUTABLE" "$env:CUSTOM_AGENT_MG_VIDEO_EXPORTER" --source "$env:CUSTOM_AGENT_OUTPUT_DIR/animation-v1.zip" --out "$env:CUSTOM_AGENT_OUTPUT_DIR/animation-v1.mp4"
```

新建工程使用上一步导入画布的同一个 ZIP；回退 seek 或新实例一致性失败时，打包器只自动复检一次，最终 ZIP 内含实际通过预检的适配器。已有节点调整过参数时，使用 checkout 的 sourceDirectory。脚本通过同一 CEF 渲染 Canvas 场景，使用相同字体、参数和 request.json 的尺寸、帧率、总帧数，再交给部署的编码器生成视频；默认黑色不透明背景，按需传 `--background '#FFFFFF'`。已有且获授权的配乐可传真实本地路径 `--audio mg/music.wav`，音轨补静音或截取到视频时长；不得为导出主动生成音乐。支持 scene.mjs 作者工程及其生成的 ZIP；已有 HTML 工程使用客户端导出，不为了导出改写动画。

此导出命令必须使用前台 Shell：工具参数省略 `background` 或显式传 `background: false`，禁止传 `background: true`；设置 `timeoutMs: 2400000`（40 分钟），覆盖渲染、编码及审核，并保持本次 Host 审核授权有效。命令超过前台等待窗口后会由 Host 以 `shell:` 会话托管等待并继续保持授权，不要因此改用原生后台执行。脚本在编码完成后通过 Host 上传视频并等待内容审核；上传、提交、排队及审核共用 20 分钟总预算，通过后才生成最终文件，不操作画布。成功回执包含 `status=succeeded`、`path`、`width/height`、`fps`、`frameCount`、`durationSec`；审核拒绝、超时或异常均不交付视频，不继续入库。向用户说明审核错误及返回的原因，不自动重复提交相同内容，不用临时自写渲染器或其他命令绕过审核。输出不覆盖已有文件，新版本使用新名称。

随后按 hub-cli 合同登记生成文件：

```sh
hubcli asset import --request-id mg-video-asset-1 --source '{"type":"local_resource","local_handle":"host-file://task-output/animation-v1.mp4"}'
```

从成功回执读取实际素材引用，再按 canvas-cli 的素材引用合同添加视频节点。保留原 MG 节点 ID：新建时取 MG 导入成功回执的 result.single.nodeId；已有 MG 使用本次 checkout 的 nodeId。添加视频时通过可选 motionGraphicSourceNodeId 传入该 ID，Host 在同一事务添加视频节点和“合成视频”来源连线，不需要额外状态凭证：

```sh
hubcli canvas add video --request-id mg-video-node-1 --input '{"title":"MG 合成视频","content":{"kind":"material","material":{"sourceRef":{"assetId":"<导入成功回执中的真实素材引用>"}}},"motionGraphicSourceNodeId":"<原 MG 节点 ID>"}'
```

拿不到可靠的原 MG 节点 ID 时，省略 motionGraphicSourceNodeId，仍可正常添加视频但不创建来源连线；不按名称、文件名或位置猜测 ID。提供的 ID 已不存在或不是有效 MG 时，先处理明确的失败回执，再决定是否省略来源重新添加；结果未知时不得换请求重建。

只有节点回执 `status=applied` 才能说视频已添加画布。保留原 MG 节点；复用成功的导出、导入回执，pending 按原请求查询，不重复渲染、导入或创建节点。此链路不调用 `canvas motion-graphic compose-video`，也不依赖客户端合成面板。

本地代码绘图不新增远端模型计费。若使用生成素材或付费素材，沿用其来源与权益规则，不能通过本地渲染抹掉已有付费义务。
