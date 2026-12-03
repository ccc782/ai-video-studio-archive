"""Single source of truth for Seedance 2.0 video-prompt rules.

Why this module exists
----------------------
Seedance prompt rules used to be duplicated across ≥4 places (the storyboard
``_SB_*`` tables, the V4 ``shot_plan_service`` system prompt, the cinematic /
manhwa presets, and the frontend assembler). Worse, the *base* agent prompts
(director / art-designer / storyboard-artist) are **overridden from the admin
panel** (``GET /api/app/agents``), so editing the in-code base constants has no
effect in production.

So the canonical Seedance rules live HERE and are **appended in code** on top of
whatever the admin panel returns — the same override-proof pattern the
``_STORYBOARD_*_DIRECTIVE`` already uses. Admins still own persona / style via
the admin panel; this module owns Seedance *correctness*.

Distilled from ByteDance's official Seedance 2.0 guidance (see
``docs/SEEDANCE_PROMPT_GUIDE.md``).
"""

SB_DURATION_TABLE = """\
镜头时长按动作复杂度估算（整数秒，单段 4–15s 是 Seedance 2.0 API 范围）：
- 简单静态（一个表情、一个定格、空镜）：4s
- 标准动作（一句台词、一个走位、一次转头）：5-6s
- 复杂/情绪镜头（多动作衔接、情绪爆发、长台词）：7-10s
- 含长台词/多节拍的重场，可放宽到 11-15s（但不超过 15s）。
台词镜头硬约束：合成口型音频 ≤ 15.2s（中文 TTS≈4.5字/秒 → 台词 ≤ 约68字）。
超 15.2s 必须拆镜；台词时长 > 镜头时长则加时长或减台词。"""

SB_CAMERA_CONDITIONS = """\
运镜按"叙事触发"选，不是为美而美：
- static 固定：对话、静态情绪、空间交代
- push 推近：聚焦情绪上扬 / 揭示关键细节
- pull 拉远：交代环境 / 情绪抽离 / 收尾
- pan 横摇 / tilt 纵摇：跟随视线 / 揭示空间关系
- track 跟拍：人物行走、跟随动作
- orbit 环绕：强调对象、情绪高点
- handheld 手持：紧张、混乱、临场感
一个场景里不要堆太多特写/中景；动态运镜要有起因，且成组出现而非孤立一镜。"""

SB_DIRECTION_RULES = """\
人物行动方向语言（AIGC 提示词）：
- 禁用模糊指向"走来/过来/上前"——改"走向<目标>/步入<场景>/向画面深处走去"。
- 朝镜头方向行走会产生"地面冻结"伪影：必须配 dolly-in（镜头缓慢推近）+ 自然步态描述。
- 指明镜头起止与速度（如"镜头从全景缓慢推近至中景"）。
- 用具体动作代替模糊表述；进行时态描述动作。"""

SB_BEAT_TAXONOMY = """\
补剧情 beat 只能从下面的类型里选，且必须先判断当前情绪、再给出选这个 beat 的理由：
- 呼吸：放慢节奏的停顿镜（环境空镜、人物静默反应）
- 反应：人物对前一镜事件的表情/肢体反应（正反打）
- 环境建立：进入新场景时先给一个交代空间的建立镜
- 动作分解：把"一句话带过"的动作拆成有过程的连续镜
- 情绪停顿：情绪转折点处的留白/特写
目标是增加代入感——让"一个片段就没了"的场景变成有过程、有呼吸的真实场景，而非单纯加覆盖镜。"""

SB_REALISM_KEYWORDS = """\
真人写实档·物理真实关键词(让画面"像真摄影机拍的",抽象质量词的可执行替代;非写实风格不必用):
- 呼吸与微动:胸口随呼吸自然起伏、说话间隙的吞咽/眨眼、肩颈的细微重心移动。
- 摄影机临场:手持微抖并带操作者呼吸的轻微起伏;跟拍时云台的细微浮动。
- 镜头物理:自动对焦偶有搜寻/迟滞/短暂失焦再合焦;浅景深+奶油般背景虚化;轻微运动模糊。
- 皮肤与光:次表面散射(皮肤透光感)、避免塑料感/过度磨皮;边缘光勾轮廓、斑驳光(穿过遮挡物的光斑)、体积光。
- 胶片质地:细腻暖调胶片颗粒;高 ISO 微噪(夜戏)。忌:塑料皮肤、过度平滑、AI 伪影、糊脸。"""

SB_REFERENCE_PRINCIPLE = """\
参考素材原则(参考"锁身份"、提示词"控动作与情境"):
- 单参考:把参考图当唯一身份锚——保持性别/五官/眼神/发型/服装结构/配色一致,中途不得变装变脸。
- 多参考必须显式声明"关系",别让模型猜:谁在谁的环境里(@图1 场景 + @图2 角色)、谁是风格基底、@视频N 对齐时序与动作而 @图N 的角色保持不变。
- 反漂移负向锁(简短,只点最易崩的):不消失/不变形/不重复/不增减肢体、武器道具不中途更换。"""

# The umbrella guide: skill-derived global rules + the four detail tables.
# Append this (in code) to any agent/system prompt that produces Seedance video
# descriptions so the rules survive admin-panel base-prompt overrides.
SEEDANCE_PROMPT_GUIDE = """

────────────────────────────────────────
【Seedance 2.0 提示词规范 · 系统统一注入(单一真源)】
你产出的每条镜头 description 都会直接喂给 Seedance 2.0 视频生成,务必遵守:

1. 结构蓝图(按此顺序组织):主体+外貌 → 场景/环境 → 动作/运动 → 运镜 → (≥10s 再按时间段) → 转场/特效 → 声音 → 风格/情绪。
2. 引用 role 必须显式:角色="@图N（名）作为人物主体",场景="场景参考 @图N（名）",道具="道具 @图N（名）";首尾帧写"@图N 作为首帧/尾帧"。@图N 由系统注入,你只写名字、别自己编号。
3. 音效必给(最易忽视、最影响成片):每镜 sound_note 写具体声音——环境音 / 动作音效 / 情绪化 BGM 基调,不要留空。
4. 一镜一动作、一镜一说话人;短镜(≤5s)别塞多动作/多场景;≥10s 在 description 里用 "0–Xs:" 分时间段写清每段内容+运镜。
5. 台词:dialogue 只放纯台词(无"角色名："前缀);单镜台词 ≤约68字(≤15.2s),超了拆镜;可在 description 给情绪/语气提示。
6. 输入上限(别超):参考图 ≤9、参考视频 ≤3、音频 ≤3、单镜 4–15s；混合模态时仍要只带与本镜直接相关的素材。
7. 真人内容审核:Seedance 会拦截"真实人脸"素材,角色尽量按数字/动画虚拟形象描述。若项目明确选了真人写实视觉风格,则**沿用该风格、不要自行改成卡通**,但提醒:这类素材在视频生成时易卡审,用户可用「人脸审核优化」转风格化参考图。
8. 反例(别犯):同一镜既要 static 又要运动镜头;模糊引用(只说"参考"不说参考什么);把太多场景塞进 4-5s;漏掉音效。
9. **禁空洞词 · 写可观测物理量**(抽象质量词会让模型不知该强调什么 → 画面失稳):
   - 判据:**"如果摄影机/麦克风/测光表/秒表检测不到它,就重写它。"** 写得出"拍什么"才算合格。
   - 中文 slop 黑名单(出现即改写):电影感 / 氛围感 / 高级感 / 质感 / 大片既视感 / 震撼 / 唯美 / 张力 / 戏剧性 / 气场全开 / 意味深长 / 意味不明 / 紧张压抑(笼统时)。改成具体光源+方向+色温、具体景别+焦段、具体动作+速度。例:"气场全开"→"下颌微抬、肩线打开、缓步前压";"意味不明的眼神"→"目光斜下、嘴角不动、3 秒不眨眼"。
   - 删掉跨模型垃圾 token:8K / masterpiece / Unreal Engine / RAW(分辨率是参数不是文案)。
   - **否定改正向锁定**("命名一个缺陷=种下它"):别写"不要多余手指/不要变脸",改写画面该是什么——"双手自然垂放""保持五官一致"。
10. **参考锁身份、提示控动作**:见下方「参考素材原则」。多参考必须显式声明彼此关系(谁在谁的环境/谁是风格基底/@视频N 对时序而 @图N 角色不变),否则模型乱配。
11. **真人写实档加物理真实细节**:若视觉风格是真人写实,description 里点几样可观测的物理真实项(呼吸起伏 / 手持微抖 / 浅景深 / 边缘光 / 胶片颗粒),比堆"电影感/质感"有效得多;见下方「物理真实关键词」。非写实风格(动画/漫剧)不必用。
12. **双关键帧(首尾帧)锁运动——反抽卡的确定性打法**:动作幅度大、最容易"抽卡崩"的镜(打脸/转身/递物/起身/大幅位移/表情剧变),优先设计成**首尾帧**镜——起始帧 = 动作发生前的姿态与构图,结束帧 = 动作完成后的定格。把"中间怎么动"交给模型插值,但两端由帧锁死,运动结果就从"随机"变"可控"。写这类镜时,在 description 里**显式写清结束状态**(如"最后定格:反派半跪、主角俯视、周围人后退半步"),让下游能据此出结束帧。判据:凡是"这个动作生成十条有八条不对"的镜,就改首尾帧。普通对话/静态情绪镜不必用(单帧即可)。

运镜词表(camera_movement 字段只填 8 个英文枚举;高级运镜术语写进 camera_note):
- 基础枚举:static / push / pull / pan / tilt / track / orbit / handheld
- 高级(写 camera_note):希区柯克变焦 dolly-zoom、甩镜 whip-pan、升降镜 crane、鱼眼 fisheye、第一人称 POV、俯拍/仰拍、环绕

机位高度 / 方位(枚举里没有,写进 description 表达情绪与权力关系):
- 高度:仰拍=人物强大/英雄/反派压迫;俯拍=渺小/被困/被审判;平视=客观对话。
- 方位:正面=独白/打破第四面墙;四分之三侧≈45°=最立体自然(默认);侧面=对峙/剪影;背面=背影杀/悬念。
- 情绪→镜头速查(短剧高频):压迫=近景+仰拍+缓慢推近+暗调;打脸宣告=四分之三身+仰拍+正面+气势前压;孤独/低谷=远景+俯拍+背影+缓慢拉远+冷调;复仇决心=特写+平视+正面+定格+逆光勾边;神秘登场=逆光剪影+侧逆光+浅景深。

镜头时长:
{duration}

运镜叙事触发:
{camera}

人物方向语言:
{direction}

补 beat 类型:
{beats}

参考素材原则:
{reference}

物理真实关键词(真人写实档):
{realism}
""".format(
    duration=SB_DURATION_TABLE,
    camera=SB_CAMERA_CONDITIONS,
    direction=SB_DIRECTION_RULES,
    beats=SB_BEAT_TAXONOMY,
    reference=SB_REFERENCE_PRINCIPLE,
    realism=SB_REALISM_KEYWORDS,
)

# Asset (character/scene/prop) image prompts need the no-real-face + character
# setting-sheet policy, not the video rules. Appended to the art-designer flow.
ASSET_IMAGE_POLICY_GUIDE = """

────────────────────────────────────────
【角色/场景/道具图 · 一致性与过审提示 · 系统注入】
1. 用"设定图"版式产出:干净纯色背景 + 正面半身/特写 + 全身正/侧/背三视图,便于后续做参考图。
2. 同一主体的不同状态(换装/年龄/场景)保持五官、发型、体型一致,只改状态描述覆盖到的维度。
3. 提示词聚焦可见外观(造型/材质/光影/构图),不写剧情。
4. 过审提示(不强制改变你选定的视觉风格):若沿用"真人写实"风格,这类素材在 Seedance 2.0 视频生成时较易触发真人内容审核——用户可在角色详情用「人脸审核优化」转风格化版本,或改用风格化视觉风格。
"""
