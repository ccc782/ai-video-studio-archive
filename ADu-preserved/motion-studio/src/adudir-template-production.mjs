// The host guides production. The package declares its fields, interview and workflows.
// The words each route's assistant is given live in guidance/ (路线 1 adudir-assistant.mjs, 路线 2 adu-external.mjs).
import { guidanceRoute, guidanceText } from './guidance/route.mjs';
export const NATIVE_TEMPLATE_HINT = '这个版本可以按模板自带的方案制作。选「交给阿杜制作」，阿杜会沿用已有素材填写方案，生成预览。';
export const NATIVE_TEMPLATE_PROMPT = '按当前模板的原生方案制作。请读取模板说明和已有素材，按它声明的镜头、素材位或文案字段填写参数，再生成预览。';

export const NATIVE_SENTENCE_HINT = '制作指南包含 nativeCatalog 时，用它核对段落时长、必填文案和字数上限。本模板使用成片时间的句级字幕。用 role:captions 将 SRT/VTT 或已选同源口播的 clipId 绑定到 /captions，省略字幕数组即可由阿杜填写 t0、t1、zh。';

/** Match the declared native caption format. Other native workflows can have different row fields.
 * @param {any} schema */
export function usesNativeSentenceCaptions(schema) {
  const props = schema?.properties;
  if (props?.workflow?.const !== 'native-source' || props?.captions?.type !== 'array') return false;
  const item = props.captions.items;
  const definition = typeof item?.$ref === 'string' && item.$ref.startsWith('#/$defs/') ? schema.$defs?.[item.$ref.slice(8)] : item;
  return ['t0', 't1', 'zh'].every(key => Array.isArray(definition?.required) && definition.required.includes(key));
}

/** List the names and source times first. For a chosen unit send just its own copy and value slots.
 * @param {any} catalog @param {unknown} unitId */
export function nativeUnitGuide(catalog, unitId) {
  if (!Array.isArray(catalog?.units)) return null;
  if (unitId === undefined) return { units: catalog.units.map(({ id, name, sourceStart, sourceEnd }) => ({ id, name, sourceStart, sourceEnd })) };
  const unit = catalog.units.find(item => item.id === unitId);
  if (!unit) return null;
  const select = (keys, slots) => Object.fromEntries(keys.filter(key => Object.hasOwn(slots, key)).map(key => [key, slots[key]]));
  return { unit, copySlots: select(unit.requiredCopySlots, catalog.copySlots), valueSlots: select(unit.requiredValueSlots, catalog.valueSlots) };
}




/** Top-level authoring hints. Conditions, unions and nested fields stay in the selected schema.
 * @param {any} schema */
export function templateParameterSummary(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return undefined;
  const properties = schema.properties;
  const names = properties && typeof properties === 'object' && !Array.isArray(properties) ? Object.keys(properties) : [];
  const selectors = {};
  for (const key of ['workflow', 'creationProfile']) {
    const rule = properties?.[key];
    if (!rule || typeof rule !== 'object') continue;
    if (typeof rule.const === 'string') selectors[key] = [rule.const];
    else if (Array.isArray(rule.enum)) selectors[key] = rule.enum.filter(value => typeof value === 'string');
  }
  return { fields: names.slice(0, 64), fieldCount: names.length,
    required: Array.isArray(schema.required) ? schema.required.filter(value => typeof value === 'string') : [], selectors };
}

// fit.genres, in the package's order of preference (Motion guide vocabulary).
const directions = new Map([
  ['talking-head', '口播按真实语句及停顿安排强调和画面，核对人声与字幕同步。'],
  ['knowledge', '知识讲解先明确观众要理解的问题，每段用相应的例子、图示或证据解释一个要点。'],
  ['product', '产品片按使用场景、实际卖点、展示证据组织画面，核对产品与素材一致。'],
  ['tutorial', '教程按实际操作顺序展示动作和结果，检查关键控件与步骤可辨认。'],
  ['story', '叙事或 VLOG 从已有事件、动作和对白组织起承转合，保留现场顺序或明确的叙事线索。'],
  ['news', '资讯片先交代事件和时间，逐项核对来源、数字与对应画面。'],
  ['showcase', '相册或作品集先确定作品顺序、主图和题注，检查每件作品的裁切与停留时间。'],
  ['opener', '片头、片尾或转场只制作指定片段，检查标识、时长和与前后镜头的衔接。'],
]);

// Only the desktop owns dependency setup. Keep production commands, including "prepare",
// and all template-specific content (a video can itself be about installing software).
const environmentStep = /^(?:setup|doctor|install|bootstrap|environment|dependencies)$/i;
const installInstruction = /^(?:(?:请先|请|先|在终端中?|在命令行中?|运行|执行|输入|please\s+|run\s+)\s*)*[：:]?\s*[\x60$]*(?:(?:npm|pnpm)\s+(?:i|install|ci)|(?:python[\d.]*\s+-m\s+)?pip[\d.]*\s+install|npx\s+playwright\s+install)\b/i;
function productionStep(item) {
  const stage = item?.stage ?? item?.step ?? item?.op;
  const text = typeof item === 'string' ? item : item?.say ?? item?.ask ?? item?.question;
  return !(typeof stage === 'string' && environmentStep.test(stage)) && !(typeof text === 'string' && installInstruction.test(text.trim()));
}

/** The desktop view of a signed guide. The original document stays in the package. @param {any} guide */
export function desktopProductionGuide(guide) {
  if (!guide || typeof guide !== 'object' || Array.isArray(guide)) return guide;
  const { hostWithoutTools, noToolsHost, ...view } = guide;
  for (const key of ['commands', 'commandsWindows']) {
    const commands = view[key];
    if (commands && typeof commands === 'object' && !Array.isArray(commands))
      view[key] = Object.fromEntries(Object.entries(commands).filter(([op]) => !environmentStep.test(op)));
  }
  if (Array.isArray(view.conversation)) view.conversation = view.conversation.filter(productionStep);
  if (Array.isArray(view.interview?.questions)) view.interview = { ...view.interview, questions: view.interview.questions.filter(productionStep) };
  return view;
}

// These fields describe how to make this template's video. Other package documents stay on the host.
/** @param {any} guide */
export function publicProductionGuide(guide) {
  if (!guide || typeof guide !== 'object' || Array.isArray(guide)) return null;
  const view = desktopProductionGuide(guide);
  return Object.fromEntries(['fit', 'duration', 'materials', 'copy', 'conversation', 'interview', 'notes']
    .filter(key => Object.hasOwn(guide, key)).map(key => [key, view[key]]));
}

/**
 * @param {any} guide the public guide itself, without its desktop or helper envelope
 * @param {import('./guidance/route.mjs').GuidanceRoute} [route] whose words (guidance/README.md): this process's route when not said
 */
export function templateProductionGuidance(guide, route = guidanceRoute()) {
  const genres = Array.isArray(guide?.fit?.genres) ? [...new Set(guide.fit.genres.filter(value => typeof value === 'string' && value.length <= 80))] : [];
  const focus = genres.flatMap(genre => directions.has(genre) ? [directions.get(genre)] : []);
  const inputs = Array.isArray(guide?.materials) ? guide.materials.filter(item =>
    typeof item?.role === 'string' && /^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(item.role)).slice(0, 24)
    .map(({ role, required, ask, ifMissing, maps }) => ({ role, ...(typeof required === 'boolean' ? { required } : {}),
      ...(typeof ask === 'string' && ask.trim() && productionStep(ask) ? { ask: ask.trim().slice(0, 240) } : {}),
      ...(typeof ifMissing === 'string' && ifMissing.trim() && productionStep(ifMissing) ? { ifMissing: ifMissing.trim().slice(0, 360) } : {}),
      ...(Array.isArray(maps) ? { maps: maps.filter(key => typeof key === 'string' && /^[a-zA-Z0-9_.[\]/-]{1,80}$/.test(key)).slice(0, 16) } : {}) })) : [];
  const duration = ['fixed', 'range', 'fit-voiceover', 'fit-content'].includes(guide?.duration?.policy)
    ? guide.duration.policy : undefined;
  const durationLimits = Object.fromEntries(['min', 'max', 'default'].filter(key => Number.isFinite(guide?.duration?.[key])).map(key => [key, guide.duration[key]]));
  return { standard: guidanceText(route).standard, genres, focus, inputs, duration, ...(Object.keys(durationLimits).length ? { durationLimits } : {}) };
}

/** The external expert accepts Motion Kit. A template's own narrated-story director runs its local workflow.
 * @param {any} contract */
export function hasExpertComposeWorkflow(contract) {
  return contract?.workflow === 'motion-kit' || Boolean(contract?.alternatives?.some(item => item?.workflow === 'motion-kit'));
}

/** manualOnly is computed by the host from the loaded contract, as on the template lane.
 * @param {any} snapshot */
export function templateProductionRoute(snapshot) {
  if (snapshot?.requiresTemplateRelink) return 'relink';
  if (!snapshot?.contract) return snapshot?.editCopy ? 'edit-copy' : 'no-contract';
  if (snapshot.manualOnly) return 'parameters';
  if (hasExpertComposeWorkflow(snapshot.contract)) return 'compose-or-parameters';
  return snapshot.templateNarration ? 'template-narration' : 'parameters';
}

/** @param {any} snapshot */
export function snapshotGuide(snapshot) {
  if (snapshot?.requiresTemplateRelink) return undefined;
  return snapshot?.contract?.guide?.guide ?? snapshot?.contract?.guide ?? snapshot?.editCopy?.guide;
}

/** Compact text-only view for expert chat. Keep local media, full schemas and package documents in the host.
 * @param {any} snapshot */
export function expertProductionBrief(snapshot) {
  const guide = desktopProductionGuide(snapshotGuide(snapshot));
  const { genres, focus, inputs, duration, durationLimits } = templateProductionGuidance(guide);
  const route = templateProductionRoute(snapshot);
  const conversation = Array.isArray(guide?.conversation) ? guide.conversation : [];
  const questions = Array.isArray(guide?.interview?.questions) ? guide.interview.questions : [];
  const intake = [...questions.map(item => item?.ask ?? item?.question ?? item), ...conversation.map(item => item?.say ?? item)]
    .filter(item => typeof item === 'string').slice(0, 4).map(item => item.replace(/https?:\/\/[^\s，。；]+/g, '').slice(0, 160));
  return { route, genres, focus, inputs, duration, ...(durationLimits ? { durationLimits } : {}), ...(intake.length ? { intake } : {}),
    ...(typeof guide?.fit?.summary === 'string' ? { fit: guide.fit.summary.slice(0, 240) } : {}),
    ...(route === 'parameters' || route === 'compose-or-parameters' || route === 'template-narration' ? {
      ...(usesNativeSentenceCaptions(snapshot.contract.schema) ? { captionBinding: '/captions', captionGuide: NATIVE_SENTENCE_HINT } : {}),
      parameterSummary: templateParameterSummary(snapshot.contract.schema), workflow: snapshot.contract.workflow, alternatives: snapshot.contract.alternatives?.map(item => item.workflow),
      expectedRevision: snapshot.revision, contractRevision: snapshot.contract.revision, timelineRevision: snapshot.timeline?.revision,
    } : {}) };
}
