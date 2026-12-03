export const BETA_GET_URL = 'https://www.adudir.com/beta/';
/** 用户 11-20「打赏页面不再维护，都直接跳走这个网页」: the site's 核心支持者 page (邀请码 and 打赏 alike), in the site's language
 *  paths (adudir.com src/site.ts pathFor: zh unprefixed, the others /<lang>/beta/) */
export const BETA_SITE_LANGS = ['zh', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'pt', 'ru'];
/** @param {string | null | undefined} [lang] */
export const betaPageUrl = (lang) => {
  const code = String(lang ?? '').toLowerCase().split(/[-_]/)[0];
  return !code || code === 'zh' || !BETA_SITE_LANGS.includes(code) ? BETA_GET_URL : `https://www.adudir.com/${code}/beta/`;
};

/* 用户 11-20 最终文案（用户亲手写；理由那句用户又改过两次，最后一小句是用户原话「需要提升承载能力后逐步开放」，以这句为准）。用户说「所有区域都这样改」：
   右下角提示、旧的居中弹窗、首页专业版卡片的说明、命令行 / 网页 / 别家助手收到的拒绝信息，都是这一套。不要改写或润色。 */
export const BETA_NOTICE_TITLE = '本功能暂未开放';
export const BETA_NOTICE_LEAD = '为什么？';
export const BETA_NOTICE_REASON = '阿杜导演是免费软件，但模板、音乐、素材匹配等数十万次请求，都由阿杜个人在支撑，需要提升承载能力后逐步开放';
/** 用户 11-20 又给的行动语（逐字）：理由下面、按钮上面一行；拒绝信息里接在理由后面 */
export const BETA_CALL_TO_ACTION = '立即开始？获取邀请码即可优先使用';
/** 「为什么？」和理由连成一句（首页专业版卡片的说明等处） */
export const BETA_WHY = `${BETA_NOTICE_LEAD}${BETA_NOTICE_REASON}。`;

/** 命令行、网页、别家助手收到的拒绝信息 */
export const BETA_ACCESS_MESSAGE = `${BETA_NOTICE_TITLE}。${BETA_WHY}${BETA_CALL_TO_ACTION}：${BETA_GET_URL}；已有邀请码可在阿杜导演里输入开通。`;

/** 拒绝信息的开头：新的，和 11-20 之前的（旧应用、旧引擎、旧测试仍会说它）。识别拒绝时两种都认 */
export const BETA_REFUSAL_OPENINGS = ['本功能暂未开放', '这是内测功能'];
/** @param {unknown} text */
export const isBetaRefusalText = (text) => BETA_REFUSAL_OPENINGS.some((opening) => String(text ?? '').includes(opening));

/* 右下角提示（BetaAccessHost）：标题、「为什么？」、一句理由；只有两个按钮「获取邀请码」「输入邀请码」，关掉（×、Esc）
   就是暂不开通。 */
export const BETA_CORNER_NOTICE = true;
export const BETA_GET_LABEL = '获取邀请码';
export const BETA_CODE_LABEL = '输入邀请码';
