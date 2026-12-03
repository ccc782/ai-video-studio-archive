---
name: Studio 代码成片接入说明
skillId: jianying.studio.code2video
version: 0.0.21
description: 制作以准确文字、数据、图形和可控时序为核心的 MG 动效、动态图表、流程或原理图解视频，明确要求 HTML/scene.mjs/本地代码制作，或修改已交付代码视频时加载。在原 mg-sdk 制作规范之上说明 Studio 素材输入、脚本执行与视频卡片交付；普通剪辑、视觉包装和云模型生视频沿用原路线。
---

# Studio 代码成片接入说明

加载本 Skill 时，Host 自动同时返回同源的原 `mg-sdk/SKILL.md`。制作标准、风格提示词、示例、逐帧合同、离线约束和模板均以原资料为准，不另写 Studio 版制作规则。以下内容替换原资料中的 Hub 宿主操作及交付流程。

无需另加载 mg-sdk ID。原资料中的相对资源路径，在本 Skill 下加 `mg-sdk/` 前缀读取。选风格时用现有 Skill 工具读取 `skillId=jianying.studio.code2video, resource=mg-sdk/references/style-catalog.json`，按返回的 resource 读取所选一种风格的当前说明。该索引及单项说明由 Host 直接从 Custom 当前原风格目录生成，不在 Studio 维护另一份风格提示词；原 `mg-sdk/references/styles.md` 与 upstream 示例仅作补充参考。不一次读取全部风格。

## Studio 输入与流程

- 当前 Studio 主 Agent 按用户需求写代码，不启动第二个创作 Agent。根据原风格说明选择 HTML 或 `scene.mjs`；用户明确指定入口时保留其要求。原风格所需能力与指定入口冲突时先说明缺口，不能静默换入口或降级画面。
- Studio 没有 Hub 画布：不创建、查询、更新 MG 节点，不等待画布预览确认，不调用 hubcli/canvas-cli。不执行原资料中的节点 checkout、节点事务、ZIP 登记或添加视频节点。原 scene 专属 export-video 脚本由 Host 绑定调用，模型仍只使用下述 Studio 命令。
- 本流程直接交付 MP4 和对话视频卡。代码中的 Canvas 2D 绘图仍可使用，与 Hub 的画布节点无关。制作、字体和确定性逐帧规则继续遵守原资料。HTML 和 scene.mjs 在正式打包后自动复用原看图函数检查本次 CEF 关键帧，回执的 visualReview 提供画面建议；不猜路径或仅凭打包成功宣称已经看过画面。用户从成片卡播放后可继续要求修改。
- 原资料中的宿主路径、环境变量和命令，由下述 `studio-code-video` 命令统一接入。Host 调用随包原模板、素材准备主体与打包脚本，再通过 SDK 导出，不由模型另拼 SDK、浏览器或 ffmpeg 命令。
- 新的 mg-sdk 工程统一连接客户端内置 CEF 渲染：HTML 由原打包脚本预检，再通过 SDK/videoeditor 导出；scene 由原 export-video.mjs 完成打包预检、CEF 逐帧绘制和 ffmpeg 编码，不在外层重复打包。已有音轨声明按 SDK 合同接入，成片按实际帧数、时长和媒体规格验收。CEF 不可用时保留源码并报告宿主连接问题，不改用 Playwright、外部 Chromium 或 Bun Canvas。旧 browser-v1 工程保留原接口；源码类型以 prepare 回执为准，不由模型切换导出器或猜测命令。

## 原创作说明如何在 Studio 使用

`source_contract=mg-sdk` 的 prepare 回执包含 `authoring_guide`，由 Host 直接调用 Custom 原 `motionGraphicAuthoringGuide` 返回，按真实入口及新建/修改状态选择原文。写码前读取并遵循其中的入口约定、首次生成或局部修改规则、确定性绘制及风格使用要求。以下仅替换原文中的宿主流程：

- 原文的 `sourceDirectory/authoringEntry/preparedFiles` 已由回执提供，分别与 `workspace_uri/entry_file` 及根目录清单对应。Read/Write/Edit 使用该资源地址和包内路径，不将它当作 Shell 的本机目录；preparedFiles 不是递归清单，不先扫描依赖目录。
- 原文要求调用 `PackAndCheckMotionGraphic` 时，执行本文的 `studio-code-video check`，只完成制作期打包预检、关键帧和看图建议。改稿时使用 Edit → check，最终确定交付版本后才执行 `studio-code-video render`。原文的候选选择、`SelectMotionGraphicCandidate`、`deliverable=true` 在 Studio 由最终成功导出、登记及 `status=asset_ready` 回执承接，不查找这些 Hub 工具，也不增加候选选择或用户确认步骤。
- 原文提及关键帧反馈时，由 Host 在本次打包中取得实际 PNG 并调用原看图函数。check 阶段结合真实 report 和用户要求判断是否需要改稿，不把每条优化建议当作用户新增要求，也不追求“没有任何建议”而反复修改。看图建议不是交付门槛；图片、模型不可用或超时时说明检查缺口，继续最终导出及内容审核，用户取消仍停止。render 成功后，无论 visualReview 为 passed=true、passed=false 或 unavailable，都直接交付，不再因报告建议自动修改源码、重新 check 或 render。相同任务、相同源码和需求复用已有看图结果；看图不替代内容审核，不引入 Hub 画布确认或独立候选评审流程。
- 原文的 `availableFonts/fontCatalog/fontStylesheet/typographyModule/typographyGuide/styleReference` 由 Host 原函数准备并完整返回，首个字体路径兼容 `font_path`。按原指南读取排版短示例和所选风格的 guide，使用工程内真实 family、字重、模块与路径；不猜系统字体或从 Skill 安装路径直接引用字体。原 `CheckMotionGraphicText` 用下述 check-text 命令承接，不查找同名 Hub 工具。素材和转写/cues 以本次 assets 及现有工具真实取得的信息为准，缺失内容不推测。`styleSnapshot/styleChanged` 由 Host 按原风格解析及模型投影函数返回；不自行伪造字段。持续约束仍依赖实际用户上下文，没有另接 Hub 的约束持久化流程。
- mg-sdk 的 scene.mjs 素材接口直接使用本次回执的包内路径：`api.registerFont` 使用 `font_path/fontCatalog[].path`，`api.loadImage` 使用图片素材的 `assets[].path`。例如实际回执为 `assets/host-font-0.ttf`，就传这个原字符串，不额外加 `./`、`../` 或前导 `/`，不转换成资源 URI、绝对路径或 `new URL(...).href`。该约束针对这两个素材接口；静态模块 `import './module.mjs'` 和 HTML 资源地址仍遵循各自原指南。
- 选择原等轴 2.5D 或 3D 渲染风格时，Host 调用原 Three.js 工程准备函数，提供离线依赖并返回对应原创作说明；遵循该说明实现画面，不读取或重写大型库源码，不下载 CDN。普通旧工程修改保留接口；明确切换到这类风格时，Host 可将 scene 工作副本迁到 HTML，并以 `previousEntry` 返回旧源码的只读参考。先读取它并迁移原内容及参数，不能直接交付新模板。旧视频和固定源码不变。
- 历史 `source_contract=browser-v1` 工程在普通修改时不注入新原生入口说明，按下文旧接口恢复规则处理。上述明确的 3D 风格准备会为新工作副本返回 mg-sdk 合同；以实际回执为准。

## 开始前补齐需求

先结合本轮要求、已确认的上下文和授权引用判断下列信息是否齐全。已明确或能够从引用、原工程中确定的信息直接复用，不要求用户重复说明；修改旧视频时保留用户未要求改变的规格、风格、内容和声音。

| 信息 | 缺失时需要补齐的内容 |
| --- | --- |
| 产出目标 | 完整成片，还是供后续剪辑使用的动画片段。 |
| 内容 | 主题、主要画面、要表达的信息，以及必须出现的文字或元素。 |
| 尺寸／比例 | 横屏或竖屏、目标比例或指定分辨率；已给定一项且足以确定画幅时不重复问另一项。 |
| 时长 | 目标秒数、沿用原视频／指定素材时长，或明确授权按实际内容智能安排。 |
| 画风 | 未指定时先读取共用风格索引，给出推荐和可选风格名称；用户选定后按需读取对应资料，不要求用户理解内部风格 ID。 |
| 声音 | 完整成片未说明时，询问静音、配音、配乐或音效；片段不主动询问配乐，用户已要求声音时按其要求处理，没有声音要求时不主动生成音频。 |

只询问缺项，将需要补齐的信息集中在开头的一条简短问题中，并给出推荐选项。指定素材含义不清、要求冲突或现有能力无法满足时，先用现有只读能力核实能够核实的部分，再问仍影响制作的缺口。需要用户回答的缺项未补齐前，等待答复，不开始写码、生成素材或导出。

未指定的帧率、编码等执行参数沿用共用规范，不把底层技术参数增加为用户必须回答的问题。

用户明确授权“你决定”“按推荐／默认值制作”时，按授权范围和原制作规范自行补齐，不再追问。原模板默认值只作用户授权使用默认值后的执行兜底，不能替代必要的需求补齐。信息齐全后直接制作，不额外询问是否确定开始、是否使用代码成片或是否确认导出；开场可简短说明制作方式，不强制增加告知句。以上通过现有对话完成，不新增问询工具或独立确认流程。

## 素材从哪里来

只消费用户本轮引用或明确指定草稿中的已授权信息。先通过 Studio 已有引用、草稿查询和素材工具取得实际素材引用、原素材范围、文字及必要参数；保留授权和素材身份，不扫描其他任务。草稿的效果、字幕和混音不预先合成为一段视频输入。

准备请求 `assets` 必须是引用字符串数组（`string[]`），直接填入真实工具回执的 `asset_ref` 或 `artifactRef`，两种 `artifact://`、`asset-library://` 图片及音频引用都支持。JSON 形状为 `{"assets":["<本轮真实引用>"]}`，尖括号内容必须替换为回执中的完整引用；不要传 `{"assets":[{"ref":"…"}]}`、整个资产对象或单独的 UUID。最多 32 个引用，不重复。Host 获取读取租约后转成工程内相对路径，再交给原素材准备主体处理音频与字体。当前不导入普通视频；不能把宿主路径、远端 URL 或未导出的草稿当文件交给源码。

用户需要声音且音频已经生成成功时，将该引用加入首次 prepare 请求。遇到 `studio_code_video_input_invalid` 时按具体字段修正原请求后再执行，保留已成功的音频资产；对象数组错误只改为字符串数组，不靠更换引用前缀、移除音频或先创建无声工程排查，不重复生成音频。真正的素材租约或授权失败以 Host 对应错误处理，不能把输入形状错误解释为素材未授权。

指定原音频片段时，另传 `source_ranges:[{"ref":"<assets 中的实际引用>","start_sec":1,"end_sec":3}]`；范围使用真实素材时间，省略时使用完整原音频。文字和参数由当前 Agent 据已查询结果写入工程；不能因入口不同重做素材理解或伪造分析结果。需要的素材无法通过现有工具取得时，报告具体缺口。

SDK 不生成声音。优先使用已有音频；用户明确要求且没有可复用结果时，调用已有 `generate_audio`，沿用其音色、鉴权与失败合同，设置 `auto_insert_to_timeline=false`，然后将成功音频引用放入 `assets`。不因音轨缺失主动付费生成。

“不用云端生成视频／画面”限定的是画面来源：HTML 或 scene.mjs 在本地渲染，不调用云端生视频；用户同时需要声音时，可以单独使用已有音频生成能力。用户明确禁止所有云端生成时，声音也只复用已有本地素材，无法取得时说明缺口。不要将对视频的限制自行扩大到音频，也不要忽略对全部云端调用的明确限制。

调用音频工具只传其当前 schema 声明的字段，不附带视频规格 `aspect_ratio/width/height/fps`。模式、模型和合法时长按音频工具的当前 schema 选择；最终提示词已准备好时用 `use_llm=false` 直接提交。参数校验指出多余字段时，修正参数后再调用；不能把组参错误解释为环境不支持音频或建议原样稍后重试。

## 准备、写码、导出

需求齐全后，新建和修改都从 Write 准备请求 → `prepare` 开始定位工程；修改通过真实 `video_ref` 恢复。prepare 返回前，不运行 `ls`、`find`、`Get-ChildItem` 或递归扫描寻找 scene.mjs、index.html、模板或旧工程目录；准备成功后，只按回执的 `workspace_uri/entry_file` 用 Read 读取必要源码。

1. 需求已补齐或用户已授权自行选择后，用 Write 将准备请求写入当前任务，例如 `script-workspace:///code-video/prepare-input.json`。新建可传 `source_type: "html" | "scene"`、`style_id/title/width/height/fps/duration_sec/assets/source_ranges`，将已确认规格写入请求，不用省略字段绕过前述补齐规则；仅用户授权采用默认值时才使用原模板默认规格。`duration_sec` 的数字表示固定时长；用户授权按内容安排时传 `"auto"`，按原制作说明在 1～30 秒内决定最终时长，不用省略字段或模板秒数代替智能时长。修改旧视频时省略该字段沿用已有模式和时长，明确切换智能时长才传 `"auto"`。style_id 使用所选原目录 ID，自定义但无目录对应项的画风保留用户描述，不编造 ID。修改已交付视频传真实 `video_ref`，省略 source_type；未要求换风格时省略 style_id 继承原风格，明确换风格才传新 ID，明确取消风格约束传 null。保留用户未要求改变的内容。

`prepare.title` 会写入 `request.json` 的 `params.title`，传入的参数可能覆盖作者源码中的标题默认值。画面使用该参数时，按用户原文填写，例如 `prepare` 的 `title: "HTML验收"`；素材卡需要说明性长名时，另在 `render` 传 `title: "HTML验收-动态柱状图"`，它只改变素材卡名称，不改变画面文案。其他请求字段仍按本流程填写。

`duration_inherited=true` 表示本次修改沿用已交付作品的时长。即使作品原来通过智能时长制作，本轮仍按 `options.duration` 的实际数值保留时长和原音轨裁切；只有用户明确授权重新安排时长并重新 prepare `duration_sec:"auto"` 后才重新规划。省略 `assets` 的智能时长修改保留原 mg-audio.json，按其中实际起止与裁切安排，不按完整源音频长度覆盖旧编排。

2. 使用现有 Bash / PowerShell 执行：

```sh
studio-code-video prepare --input code-video/prepare-input.json
```

3. 只在准备成功后消费真实 `project_id/source_version/workspace_uri/entry_file/source_contract`、规格和素材映射。mg-sdk 工程先读取本次 `authoring_guide`，再用 Read 读取生成的入口与必要文件，用 Write/Edit 编写工程。回执的 `options.duration` 对应原说明的时长选项：数字须按固定时长执行，改变固定时长、画幅或帧率时重新 prepare；`"auto"` 则由当前 Agent 据最终文案、动作和真实音频安排时长，将最终 `request.frame_count = Math.ceil(总秒数 * request.fps)` 与动画同步写入后再 check/render，不为决定帧数反复 prepare。`duration_pending=true` 表示尚待创作确定帧数，不能宣称已有成片规格。标题不符时，先 Read 本工程实际的 `request.json`，核对 `params.title` 与作者入口如何消费传入参数，再修正文案来源；不全盘 find 或读取排版模块内部实现来猜原因。排版缓存按本次 `typographyGuide` 处理，不把标题修正改成每帧重新测量和排版。一个作者工程只保留一个 HTML 或 scene 入口，不手写 SDK 注入的播放文件。
4. 新工程 `source_contract=mg-sdk`，绘制与字体接口遵循本次原 `authoring_guide` 和原模板，不维护另一套接口说明。字体及素材只用回执返回的路径。
5. 旧视频恢复后可能返回 `source_contract=browser-v1`。保留其既有代码；旧 scene 接口见 [旧版 Studio 浏览器场景](references/scene.md)，仅用于恢复这类视频。不要把原生 registerFont 与旧浏览器 GlobalFonts 接口混用，不强制转换旧工程。
6. mg-sdk 工程新增或修改文案、或更换字体时，确定本次实际文案后，用 Write 写入含真实 `project_id/source_version/text/font_ids` 的请求；`font_ids` 按主字体、备用字体顺序取自本次 `fontCatalog`，最多四个。在后续 check/render 前执行原字形覆盖检查；后续又改了文案或字体时，按最终内容重新检查。没有文字的工程不增加此步骤；旧 browser-v1 工程仍沿用原接口：

```sh
studio-code-video check-text --input code-video/text-input.json
```

`status=text_checked` 只表示检查执行完成；本次实际文案须取得 `passed=true` 且 `missing=[]`。缺字时更换已准备的字体或明确处理文案，不能忽略缺字继续。它不替代原指南要求的实际排版、换行和遮挡检查。

Host 只使用准备时确认的字体目录，修改工程内的 host-font-catalog.json 不会新增可用字体。宿主字体、许可、字体目录、CSS 和排版模块仍受原保护清单约束；收到 `studio_code_video_protected_asset_changed` 时保留动画源码，恢复错误指出的宿主素材，不改清单、伪造字体路径或绕过检查。旧工作副本收到 `studio_code_video_asset_protection_missing` 时，用新一次 prepare 准备工作副本，并读取、恢复当前动画源码后继续；不要直接交付新模板。

7. 对 `source_contract=mg-sdk` 的新建或改稿，需要查看真实画面、定位疑点或评估修改效果时，Write 一个含 `project_id/source_version` 的请求，用 check 执行原 CEF 打包预检和关键帧输出，不用 render 试看画面：

```sh
studio-code-video check --input code-video/check-input.json
```

需要检查短暂动作或转场时，check 请求可额外传 `review_moments:[{"timeSeconds":0.7,"kind":"hold","label":"标题落定"},{"timeSeconds":1.2,"kind":"transition","label":"转场"}]`，最多三个，时间须落在实际片段内。原打包器始终保留首、中、末帧；hold 检查该时刻，transition 检查相邻前后帧，不自行实现截图算法。明确了画风关键时刻时按其安排检查；没有具体疑点或关键时刻时不机械增加截图。

`status=checked` 返回的 `reviewFrames` 含实际帧号、时间、标签和 `artifactRef`，visualReview 返回同一源码及检查计划的自动看图结果；`parameterEffects/preflight` 沿用原参数检查结果，`noChangeObserved/untested` 表示采样未观察到变化或未覆盖，按出现时刻和真实绘制核对，不把它们自动变成交付硬门槛。check 不编码 MP4、不登记视频产物；需要调整时继续在当前工作副本 Edit → check，明确达到用户要求后结束改稿。需要自行查看某个疑点时，用现有 Read 的 artifactRef 参数读取实际图片；当前模型不支持图片、Read 返回未送达时，可用既有 AnalyzeAsset 分析同一批真实帧引用，不为此重新打包。未取得画面证据时说明缺口，不宣称已看过。只在明确需要验证源码修改或新的检查时刻时再 check，不对相同源码和检查计划重复检查，也不新增用户预览确认。checked 不表示成片、内容审核通过或可以落轨。

打包失败时先读真实 `code/issues`：`invalid_editor_contract` 应按原 `at/parameter/actual/hint` 修正工程的 editor.json、parameter-schema.json 或对应参数，不解释为宿主没有就绪；进程、权限或 CEF 部署错误则保留源码，按具体宿主错误处理，不删字体等待、改动画或缩短时长掩盖故障。

8. 完成上述适用步骤、确定本轮最终交付版本后，Write 一个含最近准备回执的 `project_id/source_version` 和可选素材卡 `title` 的导出请求，再执行正式导出：

```sh
studio-code-video render --input code-video/render-input.json
```

render 保留原链路的正式打包校验，并自动检查本次关键帧；此前 check 已取得同一源码、需求的看图结果时直接复用。不以看图或此前检查替代内容审核或放宽原导出验收。成功返回 asset_ready 后立即进入交付，不把 render 当作下一轮预览入口。

每次只执行一个前台命令，不加管道、重定向、联网或后台参数，不用 `cd / &&`、`2>&1` 或 `head` 包装命令；不调用不支持的 `--help`，参数形状见本文。也可使用 `--input -`，在 Shell 工具的 `stdin` 字段传完整请求 JSON。命令由 Host 启动随包脚本，无需安装命令或寻找宿主目录。

`script-workspace:///` 是 Read/Write/Edit 的资源地址，不能用 Shell 的 cd、ls、cp、sed 转换。只能在 prepare 返回的工程中改码，不扫描或猜其他工作区。`studio-code-video` 是 Host 接管的固定命令，不通过 PATH 部署独立程序；不能用 which、command -v 或把它放进管道来判断是否可用。prepare 成功后按回执读取仍出现 ENOENT 时，报告具体文件和回执，不遍历宿主目录、重造模板或改走其他渲染器。

## 音轨与修改

Host 用原素材准备主体转成 48 kHz PCM16 双声道 WAV，真实采样数写入 `mg-audio.json`。SDK 使用同一音轨声明合成，不靠页面 `audio.play()`、媒体时钟或录屏冒充有声视频。

- `assets` 省略：保留原工程素材和音轨；重新传音频引用：替换音频。无需重复生成已成功的音频。
- 去掉全部声音：重新 prepare 原 `video_ref`，传 `assets:[]` 或仅保留图片引用；Host 清理旧音轨。不要创建空 `tracks`。
- 按需求可以 Edit 调整音轨 gain（0 为静音）、时间安排和循环；素材路径、真实采样数不得编造，不自行创建素材或音轨声明。
- 用户要求延长视频时，可以在实际音频长度内调整既有音轨范围；超出部分按明确需求循环或留静音，不声称额外生成了声音。

## 交付、失败和版本

prepare 成功仅表示工作区就绪。只有 render 回执 `status=asset_ready` 且含真实 `asset_id/asset_ref` 才表示视频可交付；由对话展示对应视频卡，不回显源码、内部路径或调试日志。

每个用户明确要求的成片目标只交付一个成功版本。取得 asset_ready 后结束该目标的制作并直接交付；即使 visualReview 仍有建议、passed=false 或检查不可用，也不为这些建议继续读取截图、分析素材、Edit、重新 prepare/check/render、再生成音频或追加第二个成片。建议可以随成片简短告知，等待用户明确要求修改后再制作新版。用户明确要求多份成片时按各个目标分别交付，不为同一目标自行生成多版；用户已明确要求的落轨或后续编排仍使用该成功产物继续，不因此重做视频。

HTML 和 scene.mjs 成片都必须经过 Host 内容审核：画面在本地渲染，导出后会上传视频进行审核，通过后才交付视频卡或落轨。审核由 render 自动执行，不另调用 Hub 命令或新增工具。审核期间继续等待；收到 `c2v_review_rejected`、`c2v_review_timeout` 或 `c2v_review_unavailable` 时，说明真实错误及返回的审核原因，不交付未通过的视频，不自动重提相同内容，不修改源码或换导出命令绕过审核。保留原工程；审核失败不能解释成用户动画代码有错，不能把“本地生成”说成全程无需联网。

交付后简短告知完成内容及可继续修改，不强制反问用户是否满意，不要求用户回复确认才展示已经成功导出的视频。

正常交付统一使用“已用本地代码导出视频”等表达，规格和声音状态以成功回执为准，不主动解释底层编码器。不根据源码扩展名、`source_type` 或 Skill 中的默认路线，断言本次实际使用了 ffmpeg、videoeditor 或其他编码器。用户专门询问时，只陈述真实回执或宿主证据已确认的链路；本次证据未明确提供编码器时说明尚未确认，不猜测工具名称。

准备回执的 `source_version` 是当前工作副本标识；成功导出回执是固定源码版本。用户明确要求后续修改时，从其选中的视频卡重新 prepare，在 mg-sdk 工作副本 Edit → check 完成改稿，最终 render 一次并交付；旧 browser-v1 工程保留前述既有接口，成功后同样直接交付。原视频和原源码保留，新结果作为新版本。

运行中等待本次调用；取消后尊重取消结果。导出失败先处理明确错误，不换 ID 重跑已成功阶段；已导出而资产登记失败时，按 Host 恢复回执继续登记。没有真实导出或音轨证据，不宣称已成片或已配音。不能用网页预览或录屏代替正式导出。

区分作者代码错误和底层导出错误。明确的 HTML/scene 语法、入口或资源错误，才按报错修改相应源码。收到 `studio_code_video_export_validation_failed`、`MG resource video dimensions or timing mismatch` 或 `MG native video receipt invalid` 时，保留原源码、工程和规格，报告底层编码/成片校验失败；不能据此删除字体等待、修改绘制 API/动画、缩短时长、补空白帧或重建工程。HTML 继续遵守原创作说明，在 `async initialize` 中等待 `document.fonts.ready`。只有存在明确的源码错误、输入变化、运行环境已修复或 Host 明确要求重试的证据时再执行；不对相同失败盲目重试。一次重试成功不等于此前猜测的原因已被证实，交付只陈述有证据的结果。

收到 `Canvas assets require package-relative paths` 时，按堆栈定位 `api.registerFont/api.loadImage` 的实参，并与本次准备回执核对；这是作者资源路径错误，不能解释成 SDK 不支持字体或宿主未就绪。只修正已确认错误的路径后重试 check，保留其他源码、字体选择和输出规格，继续执行原 SDK 校验。

用户需要声音而音频仍失败时，可以说明画面已完成，但有声成片尚未完成；没有成功的音频资产回执，不声称已准备好声音，不把静音版作为完整交付。
