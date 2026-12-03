// @ts-check
/**
 * 路线 1：阿杜导演的内置助手（深度制作、工作台的模板对话）（adudir-assistant）。
 *
 * 用户 11-21（总指挥转达）：「.motion 模板，在没有阿杜导演之前，是在第三方助手中使用的，之前的引导不要动，我们单独加路线给我们
 * 阿杜导演的第三方助手、内置助手」。三类：
 *   路线 0 = 阿杜导演出现之前第三方助手用 .motion 模板的原始引导（模板包自带的说明、skills、MotionGit 的文档）——一个字都不改；
 *   路线 1 = 阿杜导演的内置助手——guidance/adudir-assistant.mjs；
 *   路线 2 = 连到阿杜导演的第三方助手——guidance/adu-external.mjs。
 * 两条路线各用自己这一份文字，以后可以分开改；今天两份文字相同（总指挥 11-21 定：方案 C）。工具服务启动时按有没有深度制作通道
 * （ADUDIR_DEEP_HOST）选用哪一份（guidance/route.mjs）。这个文件不引用另一条路线的文件。
 */

/**
 * 用户反馈 B261120-57（用户 11-20 直接问：「用户选择了模板，不管是自带的和第三方的助手，都应该是引导着去直接用模板做视频，
 * 现在怎么会跑偏的」）: with 「法律 · 讨薪三步」 chosen and a narration about something else, 阿杜 took the template's own
 * topic for the one the person had to make, said the two did not match and asked for a 讨薪 narration. Nothing an
 * assistant reads said that a template's topic and sample words are an example. Said here, in the rules every template
 * tool returns (template_brief, template_read, the collaboration folder's TEMPLATE-GUIDE.md, the workbench's
 * template conversation, status).
 * 用户 11-20 (directly): 「模板里没有替换的参数就修改参数，我们是代码式的制作视频，不要自己限制自己，模板是我们的代码基础，
 * 但不是我们制作视频时的限制」 — no parameter for it is no reason to leave the sample words: the template's code is changed.
 */
export const ADUDIR_ASSISTANT_CONTENT_RULE = '模板自带的题材和示例文字（演示里的话题、标题、卡片上的字）只是示例：模板给的是版式、镜头、动效和节奏，内容用用户自己的口播和素材。用户的题材和示例不一样时，照样用这套模板做，不要让用户换题材，也不要让用户去准备示例里那种内容；画面上模板写死的示例文字，做完后改成用户的内容：模板留了参数就改参数，没有参数就直接改模板页面和数据里的代码——模板是做片的代码基础，不是限制。改完告诉用户改了哪几处。';

/**
 * 用户反馈 B261121-01 (Mac, 945 「法律 · 讨薪三步」, 「视频里的字幕断词断句要合理」): 阿杜 said the white captions were burned into
 * the narration video and could not be changed, and offered to cover them. 945 draws its own captions (white with a dark
 * stroke, the spoken character turning the theme's accent), split by its kit's own code. Before saying a caption cannot be
 * changed, where it is drawn is looked up (locate finds a template's caption sentences in its data, a 专业版 template's
 * files included).
 */
export const ADUDIR_ASSISTANT_CAPTION_RULE = '画面上的字幕先查是谁画的，再说能不能改：用 locate 搜这句字幕的文字。在模板的页面或数据文件里搜得到，就是模板自己画的字幕（正在说的字会变色、比如变黄的，多半也是模板画的），断句、文字和样式都能改——断句改模板里切分字幕的代码或那句字幕的数据，文字和样式改数据和页面代码，改完告诉用户改了什么。只有工程里哪里都搜不到、素材原片画面里本来就有的，才是烧录在素材里的字幕；只有这种才说改不了，再给用户遮盖或保留的选择。';

export const ADUDIR_ASSISTANT_STANDARD = [
  '按当前模板的参数 schema 选字段。工作流入口名用于读取合同；只有 schema 声明 workflow 或 creationProfile 时才按其约束填写相应字段。先确认这次要交付的是方案、预览、成片，还是只改已有的一处。用户只问用法时，说明本模板的能力和所需素材。沿用用户选定的模板、版本和已确认的内容。',
  '在阿杜导演里通过工程工具制作，Python、Node、浏览器和模板依赖由应用准备。跳过原包里给独立命令行使用者的安装、配置和环境检查说明，不让用户装包或在终端执行命令。环境暂不可用时按应用回执重试或更新；仍不可用时，用一句话把回执里的原因告诉用户，然后接着做：改这套模板自己的页面和参数，做不到再参考它的版式和风格直接写页面。',
  '读本模板的 fit、materials、copy、duration、conversation 或 interview 以及所选工作流的参数规则。对照用户目标和已有素材，只追问影响成片的缺项。可选素材按 ifMissing 处理。',
  ADUDIR_ASSISTANT_CONTENT_RULE,
  ADUDIR_ASSISTANT_CAPTION_RULE,
  '选了模板先走模板的路线出片。用模板的镜头、控件和素材把内容逐段对应起来，并用足它：内容是纠正或对比、设问和回答、先后步骤、并列要点、数字、表态时，用模板为这种内容做的镜头或控件，不要整片只用标题和文字卡；逐项出现的控件让每一项跟着口播出现。口播、字幕、配音只在用户要求或所选流程需要时加入。目标超出模板能力时用一句话说明具体差距，然后用代码把差的部分补上（改模板的页面，或在它旁边加自己的页面），做完说明哪些部分不是模板原样出的。',
  '按本模板支持的步骤校验和预览，对照原要求检查代表镜头、素材、文字和节奏。按实际完成阶段交付。修改已有成片时复核受影响的部分。',
].join('\n');

/** What `status` adds while a template is owed: the rule itself, in the agent's reading language. */
export const ADUDIR_ASSISTANT_TEMPLATE_FIRST_RULE = '选了模板先走模板的路线出片（更省、更快）；模板是路线，不是限制。模板路线的某一步走不通时（工具说用不了，或模板没有这个能力），用一句话告诉用户是哪一步、为什么，然后接着做，不停下来等：先改这套模板自己的页面、参数和数据；这也做不到，再参考它的版式和风格直接写页面：动手前先告诉用户这一版是照模板风格手工做的、不是模板原样的效果，做完再告诉用户哪些部分不是模板原样出的。只有会覆盖用户已经做好的内容、或要运行别人包里的程序时，先问用户。';

/**
 * A local author package opened as a copy, before anything of it can play: what it is, and how this episode gets made
 * with it — by its own notes, the inputs written here, its program run by whoever has a command line (the user's own
 * assistant; never this app, which runs no unsigned template program), its code changed where it does not fit.
 * Measured (handoff-1116/flash-trial-1120, a test assistant, an episode of the same structure): an assistant that may
 * only read and write files wrote a whole episode's inputs in one round (126 text slots, 61 beat times, captions, cut
 * list), and the package's own check, prepare and preview passed first time. Not measured: 阿杜 itself, Windows.
 * @param {{ name?: string, needsPreparation?: { program?: string, doc?: string, platforms?: string[] } }} copy
 * @param {string} [platform] this computer's (process.platform)
 */
export function adudirAssistantLocalPackageLines(copy, platform = process.platform) {
  const need = copy.needsPreparation ?? {};
  const name = String(copy.name ?? '').replace(/\s+/g, ' ').slice(0, 80);
  const label = /** @type {Record<string, string>} */ ({ macos: 'macOS', windows: 'Windows', linux: 'Linux' });
  const here = /** @type {Record<string, string>} */ ({ darwin: 'macos', win32: 'windows', linux: 'linux' })[platform];
  const elsewhere = here && need.platforms?.length && !need.platforms.includes(here)
    ? `这份包只声明在 ${need.platforms.map(p => label[p]).join('、')} 上用过，这台电脑是 ${label[here]}：命令报错多半是平台差异（命令名、路径写法、依赖的装法），直接改到能跑。` : '';
  /* 用户反馈 B261121-05 (Windows: 「根本不是定制模板的动效和效果。这个是仿的，完全没有用完模板的效果出来」): 阿杜 wrote pages in
     the package's style without its program ever running, and called it 「沿用了闪机侠的……」. A version made by hand is
     said to be one, before it is made, with the way to the template's own result. */
  const original = elsewhere
    ? `要模板原样的效果：把本期的文件备好以后，在 ${need.platforms.map(p => label[p]).join('、')} 电脑上用能运行命令的助手（Claude Code、Codex 这类）照包里的说明出片；在这台 ${label[here]} 电脑上也可以，但助手要先把包里程序改到能跑（命令名、路径写法）`
    : '要模板原样的效果：把本期的文件备好以后，交给你电脑上能运行命令的助手（Claude Code、Codex 这类）或终端照包里的说明出片';
  return [
    `当前工程是本地模板包「${name}」的副本，整包都在 template/ 下：给助手的说明、配方页面、示例，和它自带的制作程序${need.program ? `（template/${need.program}）` : ''}。它不是签发的模板：模板库里没有它（template_list 找不到是正常的），template_* 工具和专家编排都用不上，也不存在要去打开的「同名模板」。它的页面要先有本期的编排数据才画得出来，所以现在 look 或 render 这些页面会失败（缺 data/input.js 一类的文件就是这个原因，工程没有坏）。`,
    `这一期照包自己的说明做出来，不要以「做不了」结束。先读${need.doc ? ` template/${need.doc}` : ' template/ 下的 README 或给助手的入口说明'}（template/motion.json 的 ai 和 runtime 两段写着入口、制作程序和依赖），弄清每一期要哪些输入文件、放在哪、用哪几条命令。在工程里新建本期目录（例如 episode-01/；不要写进 template/ 的示例里），用 write_file 把本期的输入全部写好：画面上的字、字幕和时间都来自本期口播的识别结果（还没有就先 transcribe），不沿用示例里原片的文字和时间，不编造口播里没有的内容；素材用工程里已有的文件。`,
    '运行包里的程序这一步由有命令行的一方来做，阿杜导演本身不运行未签名的模板程序。你自己能运行命令（用户电脑上的 Claude Code、Codex 这类助手）：先和用户确认这份包来自他信得过的人，再在工程文件夹里按说明依次运行检查、准备、预览、出片，报错就修到通过，把预览和成片的位置告诉用户。你不能运行命令（阿杜导演内置的助手）：把输入写完整并对照说明复核一遍，然后告诉用户「本期的文件已经备好，把下面这一句交给你电脑上的助手或终端运行就能出片」，给出从说明里找到的那一条出片命令，写成能直接运行的一整句（先进入工程文件夹，再是命令和本期目录），并说明成片会出现在哪个文件夹、出来以后可以拖进阿杜导演继续剪。',
    `用户要在阿杜导演里直接出一版、不去运行命令时，可以照这份包的风格用代码手工做页面，但开头第一句就要明说：「这套定制模板的动效来自它自带的程序，阿杜导演里跑不了；我先照它的风格手工做一版，效果不是模板原样的。${original}。」做完再说一遍哪些是手工做的。不要不说明就把手工做的这一版说成用了这套模板（例如「沿用了它的……」）。`,
    `template/ 是用户自己的副本，里面都是代码，可以改。包里画死的内容（页面脚本里直接写着的型号、数字、计时、勾号这类）与本期无关时，用 edit_file 直接改成本期的值，或把那一处隐藏。${elsewhere}改了哪些地方告诉用户。`,
    '用户不想用这份包时，另两条路照常可用：用模板库里现成的模板；或者不套模板，参考这份包的版式和风格直接用代码做页面（这样做出来的是照风格做的，不是这份包的原样效果，先这样告诉用户）。',
  ];
}

/** @param {{ id: number, title: string, made: boolean }} pro */
export function adudirAssistantProTemplateRedirect(pro) {
  const name = pro.title ? `「${pro.title}」（编号 ${pro.id}）` : `编号 ${pro.id}`;
  return `这个工程用的是专业版模板${name}。专业版模板不在模板库里，也不用下载；template_list、template_start、template_read、template_contract、template_run 这组模板库工具用不上，不要再调。`
    + (pro.made ? '它的片子已经做出来了：要改讲什么、换参数，用 template_brief 读访谈说明和当前参数，再用 template_regenerate 重新生成；改画面上的字或样式，用 read 找到模板页面、edit_file 直接改。' + ADUDIR_ASSISTANT_PRO_NEW_FOOTAGE
      : '它还在等首次制作：先用 template_brief 读访谈说明、参数和素材里的对白，按访谈问用户，再用 template_make 做出整部片子。');
}

/**
 * 用户反馈 B261120-36（Windows，模板 626，深度制作里「读模板、导入时间线」，用户觉得「一直扣积分」）：template_contract 只回了
 * 模板制作程序的英文原话「WORKFLOW_UNAVAILABLE: choose a workflow declared by this package」，没说这个包有哪些工作流，助手
 * 换着名字又试了几轮；template_page 回的是文件系统原话「ENOENT … instance\timeline-demo」，没说页面要先用 template_run 做出来。
 * 总指挥 11-21 定：这几句回话按路线各一份（这一份是路线 1 的）。
 */
/** @param {string} asked the workflow the assistant gave @param {string[]} declared the ones this package's own program took */
export function adudirAssistantWorkflowUnavailable(asked, declared) {
  return declared.length
    ? `这个模板没有「${asked}」这个工作流。它能用的工作流是：${declared.join('、')}（模板自己的制作程序认的）。从里面选一个，再调一次 template_contract；选哪个看 template_read 读到的 guide.json。`
    : `这个模板没有「${asked}」这个工作流，模板自己的制作程序也没认出其它常见的工作流名。先用 template_read 读 guide.json，找到它写的工作流名，再调 template_contract。`;
}

/** @param {string} prepared the folder asked for @param {string[]} pages folders in the instance that already have a page */
export function adudirAssistantTemplatePageMissing(prepared, pages) {
  return `制作实例里还没有「${prepared}」：页面要先用 template_run 的 prepare 做出来（--out 写这个名字），再用 template_page 取它。`
    + (pages.length ? `实例里已经做好的页面有：${pages.join('、')}。` : '实例里现在还没有做好的页面。');
}

/** @param {number | string} id */
export function adudirAssistantInstanceGone(id) {
  return `模板 ${id} 的制作实例已经不在了（它在工程外的临时文件夹里，被清掉了）：先用 template_new 重新建一个实例，再从做页面那一步接着做。`;
}

/**
 * 总指挥 11-21（c7 复现 986 时的日志）：模板做不出来以后，助手想直接用原素材，用电脑上的完整路径去 probe 和 edit，回的是英文
 * 「outside the project and its reference folders …」「an absolute path; name the file in the project …」，没说文件怎么放进工程，
 * 助手只能放弃。助手自己的工具放不进工程外的文件（import_file 只收工作目录里做出来的），要用户放：拖进工程，或加成引用文件夹。
 * 这几句是路线 1 的。
 */
const adudirAssistantBringIn = '工程里可能已经有它的副本（模板制作时会把素材放进工程），先在工程里找一找；没有的话，请用户把这个文件拖进工程（左侧「素材」或时间线上），要用它所在的整个文件夹，就在左侧「素材」下面的「引用文件夹」点「添加」选它。放进来以后用它在工程里的路径再试（引用文件夹里的文件写成 assets/ref/<编号>/…）。';
/** a file to read, outside the project and its reference folders @param {string} path */
export function adudirAssistantReadOutside(path) {
  return `${path} 在工程外面，工具读不到：为了安全，只能读工程里的文件和用户添加的引用文件夹。${adudirAssistantBringIn}`;
}
/** a clip's file named by a full path of this computer @param {string} src */
export function adudirAssistantClipAbsolute(src) {
  return `${src} 是电脑上的完整路径，片段要写工程里的路径（例如 assets/…，引用文件夹里的是 assets/ref/<编号>/…）。${adudirAssistantBringIn}`;
}
/** a clip's file named by a file: address @param {string} src */
export function adudirAssistantClipFileAddress(src) {
  return `${src} 是 file: 地址，片段要写工程里的路径（例如 assets/…，引用文件夹里的是 assets/ref/<编号>/…）。${adudirAssistantBringIn}`;
}
/** a clip's file that leads out of the project and its reference folders @param {string} src @param {string} real */
export function adudirAssistantClipOutside(src, real) {
  return `${src} 实际指向工程外面（${real}），工程外的文件不会被读，预览和导出也读不到。${adudirAssistantBringIn}`;
}

/**
 * 用户反馈 B261121-19（Mac 1.3.24，「预览生成失败，模板最后报的是：MotionGit extension: Extension failed」）：模板的字幕安全区
 * 检查（CAPTION_PUBLISH_SAFE）和镜头字幕编号检查（NARRATION_CONTINUITY captionIndices）的原话是英文，没有一句应用能读，
 * 助手和用户看到的只剩随包程序最后那句包装话。总指挥 11-21：说清是哪句字幕、和什么重叠、怎么挪（沿用模板自己的要求），
 * 编号算好写进回话。这几句是路线 1 的。
 */
const adudirAssistantKeepLayout = '在原来的画面区域里重新排这个素材或标题，或调整字幕位置；不要裁切、不要整体缩小、不要改字幕时间';
/** the caption publish-safe check failed @param {{ kind?: string, caption?: string, obstacle?: { tag?: string, id?: string, text?: string } }} hit */
export function adudirAssistantCaptionPublishSafe(hit) {
  const words = hit.caption ? `字幕“${hit.caption.slice(0, 30)}”` : '有一句字幕';
  if (hit.kind === 'caption-outside-publish-area') return `${words}超出了发布安全区（发布到平台后会被界面挡住）：调整字幕位置，让它回到安全区里；不要裁切、不要整体缩小、不要改字幕时间`;
  if (hit.kind === 'caption-readable-text-overlap') return `${words}和画面上的文字${hit.obstacle?.text ? `“${hit.obstacle.text.slice(0, 30)}”` : ''}重叠了：${adudirAssistantKeepLayout}`;
  const what = /^(?:IMG|VIDEO|PICTURE|CANVAS)$/i.test(hit.obstacle?.tag ?? '') ? '画面上的素材' : '画面上的主体';
  return `${words}压住了${what}${hit.obstacle?.id ? `（${hit.obstacle.id}）` : ''}：${adudirAssistantKeepLayout}`;
}
/**
 * a shot's narrationMap.captionIndices is not the captions its time crosses
 * @param {{ shot: number, start: number, end: number, expected: number[], given: unknown }} [wrong] the first shot found wrong, when the plan could be read
 * @param {number} [more] how many other shots are wrong too
 */
export function adudirAssistantCaptionIndices(wrong, more = 0) {
  const rule = '每个画面镜头的 narrationMap.captionIndices 要正好列出和这个镜头时间有交叠的全部完整字幕（captions 的编号，从 0 数）';
  if (!wrong) return `${rule}，不能多也不能少`;
  return `${rule}：第 ${wrong.shot + 1} 镜（${wrong.start}–${wrong.end} 秒）应为 [${wrong.expected.join(', ')}]，现在是 ${JSON.stringify(wrong.given)}${more ? `；另外还有 ${more} 个镜头也不对，按同样的办法改` : ''}`;
}

/**
 * 用户反馈 B261121-26（同一台 Mac，624 活力海报竖屏，随包程序 rc.59）：深度制作里助手调模板工具，回的都是模板程序的英文原话
 * 没说该怎么做——要了这个工作流没有的控件、要了包里没有的公开文档（render 的 --out 和结果文件名由 c7 的 f8b832664 处理）。总指挥 11-21：说清下一步，方案 C 两份。这几句是路线 1 的。
 */
/** @param {string[]} asked controls the workflow does not have @param {string[]} declared the ones it has (from its own contract) */
export function adudirAssistantControlsUnavailable(asked, declared) {
  const not = `这个工作流没有这些控件：${asked.join('、') || '（模板没说是哪几个）'}。`;
  return declared.length ? `${not}它有的控件是：${declared.join('、')}。controls 只从这里面选（不带 controls 就是全部），再调一次 template_contract。`
    : `${not}先不带 controls 调一次 template_contract，看它返回的控件，再从里面选。`;
}
/** @param {string} wanted the public document asked for @param {string[]} present the ones this package has */
export function adudirAssistantPublicDocMissing(wanted, present) {
  return `这个模板没有公开文档「${wanted}」。${present.length ? `能读的有：${present.join('、')}。` : '这个模板没有能读的公开文档。'}`;
}

/**
 * 用户反馈 B261121-36（Mac 1.3.24 + 1.3.42，607「纸面透视」，深度制作）：加密模板的随包程序每一步都要连 MotionGit 取加密内容，
 * 深度制作的沙箱不出网，所以加密模板的步骤由阿杜导演在沙箱外代跑（6c562f02b 起）。查能力（capabilities）原来不在代跑清单里，
 * 在沙箱里试了几分钟后报英文 API_REQUEST_UNAVAILABLE。总指挥 11-21：并进同一条边界，清单外的步骤立刻说明。这几句是路线 1 的。
 */
/** an encrypted template's step the app does not run for the deep production @param {string} op @param {readonly string[]} steps */
export function adudirAssistantProtectedStepRefused(op, steps) {
  return `加密模板的「${op}」这一步在深度制作里跑不了：加密模板的每一步都要连 MotionGit 取加密内容，深度制作不能联网，只能由阿杜导演在外面代跑，而它代跑的只有这几步：${steps.join('、')}。请改用其中一步，或先用 template_read / template_contract 读模板说明和合同。`;
}
/** the app (an older version than the engine) refused to run this step @param {string} op */
export function adudirAssistantAppCannotRunStepYet(op) {
  return `这版阿杜导演还不能替深度制作运行加密模板的「${op}」这一步（更新到最新版后就可以）：现在先用 template_read 读模板说明、用 template_contract 读控件和必填项，再接着做；不要反复重试这一步。`;
}

/**
 * 用户反馈 B261121-44（Mac 1.3.42，996「自由画布 · 协作叙事」，约 200 积分）：专业版模板的片子做好以后，用户又放进自己的原始素材，
 * 要求「接手剪辑、用模板的风格做进去」。template_regenerate 用的是第一次制作时分析的那批素材，新素材进不去；助手退回手工，
 * 按模板镜头一段段手拼了几十轮，素材没融进去、风格也对不上。总指挥 11-21：没有路线时，花钱之前先说清、给真实可选的办法。
 * 这句是路线 1 的。
 */
export const ADUDIR_ASSISTANT_PRO_NEW_FOOTAGE = '用户新放进工程的素材，照常重新生成是不会进这套专业版模板的：template_regenerate 默认用第一次制作时分析的那批素材。用户要把新素材做进模板时，先别动手、也先别花钱，告诉用户可以怎么选：① 用工程里现在的素材整片重做（template_regenerate 带 footage: "current"：重新看一遍素材、重新识别口播，按平常一样扣积分；模板按自己的风格把新素材做进去，旧片子保留、可以撤回）；② 在这个工程里手工剪，但画面风格不会和模板一样；③ 只改讲什么或参数，素材还是原来那批。用户选了再做，不要先按模板镜头手拼。';

/**
 * 用户反馈 B261121-44（996，深度制作）：look 直接看 pages/template-996/… 这样的专业版模板页面，报英文「no such file or folder」。
 * 专业版模板的页面只在阿杜导演打开这个工程时才解出来，硬盘上没有，按路径读不到；整部片子能看。路线 1 的说法。
 * @param {string} path the page asked for
 */
export function adudirAssistantSealedPageUnseen(path) {
  return `「${path}」是专业版模板的页面：它只在阿杜导演打开这个工程时才解出来，硬盘上没有，按路径看不到。要看画面，就不带路径直接 look（看整部片子，或加时间点看某一刻）；如果整部片子也看不到，告诉用户：先在阿杜导演里打开这个工程，再让我看。`;
}

/**
 * 用户反馈 B261122-06（Windows，深度制作）：edit_file 找不到要换的那段时只说了一句英文，助手照着记忆里的样子一次次重试，
 * 页面最后改坏了。找不到时给出文件里最接近的那几行和行号，第二次还是同一段时明说别原样再试。这句是路线 1 的。
 * @param {{ line: number, text: string } | null} near @param {boolean} again
 */
export function adudirAssistantEditMiss(near, again) {
  return [
    ...(near ? [`文件里最接近的是第 ${near.line} 行起这几行：`, near.text] : ['文件里没有找到相近的内容。']),
    again ? '这一段已经找不到过一次了，不要原样再试：先用 read 读出这一段现在的样子，照着它改；要改的地方多，就用 write_file 整页重写。'
      : '先用 read 读出这一段现在的样子，再照着它改。',
  ].join('\n');
}

/**
 * 用户反馈 B261122-06：页面写出了跑不起来的脚本（顶层的 return：「Illegal return statement」）。写完就说，不拦写入。这句是路线 1 的。
 * @param {string} path @param {number} line @param {string} message @param {boolean} sure
 */
export function adudirAssistantScriptSyntax(path, line, message, sure) {
  return sure ? `! ${path} 第 ${line} 行：脚本有语法错误（${message}），这个页面画不出来。先改好，再 look 看这一页。`
    : `~ ${path} 第 ${line} 行：脚本可能有语法问题（${message}）。look 看一下这一页，画得出来就不用管。`;
}

/**
 * 用户反馈 B261122-06：用户想把做好的场景「导出到文件夹当缓存」，下次不用重新做。工程本来就一直保存着；界面里工程旁边的「⋯」
 * 有「导出项目」（把工程自己的文件打包成一份，真的另存）。「复制项目」对 Motion 工程现在还不是真复制（副本和原件指向同一个
 * .motion，c7 11-21），真复制做好之前不提它。整片出好时说一句。这句是路线 1 的。
 */
export const ADUDIR_ASSISTANT_PROJECT_REUSE = '这部片子的工程（页面、素材、字幕和设置）一直保存在工程文件夹里，不用另外导出：下次在阿杜导演里打开这个工程就能接着用、接着改，不用重新做。想另存一份到别的文件夹：在左侧工程列表里点这个工程旁边的「⋯」，选「导出项目」。';

/**
 * 总指挥 11-21（用户：内置助手做的片子动效太少）：成片动效分档（adudir.film-motion/1）。用户选的档位（标准 / Ultra）由阿杜导演
 * 传给工具服务（env ADUDIR_FILM_MOTION）；有档位时，这段话放进工具服务的说明里。门槛的数字和 adudir-film-motion.mjs 一致。
 * 这句是路线 1 的。
 * @param {'standard' | 'ultra'} tier
 */
export function adudirAssistantFilmMotion(tier) {
  const said = {
    standard: [
    "这部片子的成片动效档是「标准」（用户在阿杜导演里选的）。",
    "- 片子从头到尾都要在动：每 2–3 秒至少一个落在口播词或节拍上的新动作（入场、逐词出字、强调、镜头推近一步或横移一步、换版式）；一个画面停住超过 2 秒就加第二拍（新信息、逐项核对、标出关键词）。只靠整屏慢推、轻微晃动或背景呼吸，不算在动。",
    "- 第一版就把每一镜的动作铺满：写这一镜的页面时，就按它的口播把入场、逐词出字或关键词强调、镜头推近或横移一步、换版式排好，每 2–3 秒一个，再写下一镜。不要先做一版只有入场的再回头补：回头补比一开始写进去更费时间，也更费积分，常常补不完。",
    "- 动效先用内置配方 film-motion，不逐个手写：页面里引入 paint（pages/ 里的页面写 import { paint } from '../__film/lib/film-motion/0.1.0.mjs'），元素写 data-in / data-each / data-text / data-emph / data-cam / data-amb / data-beat，在 frame(t) 里调一次 paint(document.body, t, { tier: 'standard', beats })。各属性的写法见 manual 里 adu-motion lib 那一条。配方没有的效果，再用 motion-primitives 手写。",
    "- 出片后、交付前，先用 look 带 checks 量整片：汇总行按本档门槛（静止秒 ≤20%、切点每分钟 ≥2.1 次）是 ✓ 才算交付；! 逐条改掉，~ 逐条看。看画面的 look 照常做。",
    "- 「少走几轮」管的是同一件事别反复磨，不管动效：动效不够就补，不为省轮数少做动效。",
    "- 动效多不等于东西多：同一时刻画面上只有一个主角（一个标题或一张卡），其余的少而稳；进度条、计量条和装饰不要一直在动；整片用一套主色，换场不在两种主题色之间来回切；标题换成下一个时用硬切或快速替换，不做两层叠化，免得两层字叠在一起。",
    "- 动效再多，字也要读得完，不压字幕、不压人脸，每秒闪烁不超过 3 次：这些照旧优先。",
  ],
    ultra: [
    "这部片子的成片动效档是「Ultra」（用户在阿杜导演里选了动效更多）。",
    "- 层层叠加、一直在变：每 1–2 秒一个落在口播词或节拍上的新动作；每一镜同时有镜头（每个节拍或句首推近一步、横移一步）、文字（逐词出字、关键词强调）和版式变化，再配上贴纸、卡点和音效点；画面停住不超过 1 秒；大约每 8 秒换一次画面结构或切一镜。只靠整屏慢推、轻微晃动或背景呼吸，不算在动。",
    "- 第一版就把每一镜的动作铺满：写这一镜的页面时，就把镜头、文字、版式、贴纸和卡点按口播和节拍排好，每 1–2 秒一个，再写下一镜。不要先做一版只有入场的再回头补：回头补比一开始写进去更费时间，也更费积分，常常补不完。",
    "- 动效先用内置配方 film-motion，档位写 ultra：页面里引入 paint（pages/ 里的页面写 import { paint } from '../__film/lib/film-motion/0.1.0.mjs'），元素写 data-in / data-each / data-text / data-emph / data-cam / data-amb / data-beat，在 frame(t) 里调一次 paint(document.body, t, { tier: 'ultra', beats })。各属性的写法见 manual 里 adu-motion lib 那一条。配方不够，再叠 motion-primitives、Lottie 贴纸和背景层。",
    "- 出片后、交付前，先用 look 带 checks 量整片：汇总行按本档门槛（静止秒 ≤3%、切点每分钟 ≥7 次）是 ✓ 才算交付；! 逐条改掉，~ 逐条看。看画面的 look 照常做。",
    "- 「少走几轮」管的是同一件事别反复磨，不管动效：动效不够就补，不为省轮数少做动效。",
    "- 动效多不等于东西多：同一时刻画面上只有一个主角（一个标题或一张卡），其余的少而稳；进度条、计量条和装饰不要一直在动；整片用一套主色，换场不在两种主题色之间来回切；标题换成下一个时用硬切或快速替换，不做两层叠化，免得两层字叠在一起。",
    "- 动效再多，字也要读得完，不压字幕、不压人脸，主体要看得清，每秒闪烁不超过 3 次：这些照旧优先。",
  ],
  };
  return (tier === 'ultra' ? said.ultra : said.standard).join('\n');
}
