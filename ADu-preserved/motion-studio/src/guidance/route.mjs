// @ts-check
/**
 * Which route's words an assistant is given (guidance/README.md): 路线 1 = 阿杜导演的内置助手 (adudir-assistant.mjs),
 * 路线 2 = 连到阿杜导演的第三方助手 (adu-external.mjs). 路线 0 — the original .motion guidance, from before 阿杜导演 — is not
 * here and is never changed.
 *
 * The tool service (adudir-mcp/server.mjs serveStdio) decides once, as it starts: the app starts its own assistant's
 * tool service with the deep production's channel (ADUDIR_DEEP_HOST); an outside assistant running `adu-motion mcp` or
 * the command line itself has none. Code in the app that knows which route it serves says so (collaboration folder:
 * adu-external; the workbench's template conversation: adudir-assistant). Anything else: 路线 2.
 */
import * as assistant from './adudir-assistant.mjs';
import * as external from './adu-external.mjs';

export const ROUTE_ADUDIR_ASSISTANT = 'adudir-assistant';
export const ROUTE_ADU_EXTERNAL = 'adu-external';
/** @typedef {'adudir-assistant' | 'adu-external'} GuidanceRoute */

/** @type {GuidanceRoute} */
let current = ROUTE_ADU_EXTERNAL;

/** The route a tool service serves, from its own environment as it starts. @param {Record<string, string | undefined>} env @returns {GuidanceRoute} */
export function routeForServe(env) { return env.ADUDIR_DEEP_HOST ? ROUTE_ADUDIR_ASSISTANT : ROUTE_ADU_EXTERNAL; }
/** @param {GuidanceRoute} route */
export function setGuidanceRoute(route) {
  if (route !== ROUTE_ADUDIR_ASSISTANT && route !== ROUTE_ADU_EXTERNAL) throw new Error(`guidance route: ${route}`);
  current = route;
}
/** @returns {GuidanceRoute} */
export function guidanceRoute() { return current; }

/**
 * One route's words. @param {GuidanceRoute} [route] (this process's)
 * @returns {{ route: GuidanceRoute, standard: string, contentRule: string, captionRule: string, templateFirstRule: string,
 *   localPackageLines: (copy: { name?: string, needsPreparation?: { program?: string, doc?: string, platforms?: string[] } }, platform?: string) => string[],
 *   proTemplateRedirect: (pro: { id: number, title: string, made: boolean }) => string,
 *   workflowUnavailable: (asked: string, declared: string[]) => string, templatePageMissing: (prepared: string, pages: string[]) => string,
 *   instanceGone: (id: number | string) => string, readOutside: (path: string) => string, clipAbsolute: (src: string) => string,
 *   clipFileAddress: (src: string) => string, clipOutside: (src: string, real: string) => string,
 *   captionPublishSafe: (hit: { kind?: string, caption?: string, obstacle?: { tag?: string, id?: string, text?: string } }) => string,
 *   captionIndices: (wrong?: { shot: number, start: number, end: number, expected: number[], given: unknown }, more?: number) => string,
 *   controlsUnavailable: (asked: string[], declared: string[]) => string, publicDocMissing: (wanted: string, present: string[]) => string,
 *   protectedStepRefused: (op: string, steps: readonly string[]) => string, appCannotRunStepYet: (op: string) => string, proNewFootage: string,
 *   sealedPageUnseen: (path: string) => string, editMiss: (near: { line: number, text: string } | null, again: boolean) => string,
 *   scriptSyntax: (path: string, line: number, message: string, sure: boolean) => string, projectReuse: string, filmMotion: (tier: 'standard' | 'ultra') => string }}
 */
export function guidanceText(route = current) {
  if (route === ROUTE_ADUDIR_ASSISTANT) return { route, standard: assistant.ADUDIR_ASSISTANT_STANDARD, contentRule: assistant.ADUDIR_ASSISTANT_CONTENT_RULE,
    captionRule: assistant.ADUDIR_ASSISTANT_CAPTION_RULE, templateFirstRule: assistant.ADUDIR_ASSISTANT_TEMPLATE_FIRST_RULE,
    localPackageLines: assistant.adudirAssistantLocalPackageLines, proTemplateRedirect: assistant.adudirAssistantProTemplateRedirect,
    workflowUnavailable: assistant.adudirAssistantWorkflowUnavailable, templatePageMissing: assistant.adudirAssistantTemplatePageMissing,
    instanceGone: assistant.adudirAssistantInstanceGone, readOutside: assistant.adudirAssistantReadOutside, clipAbsolute: assistant.adudirAssistantClipAbsolute,
    clipFileAddress: assistant.adudirAssistantClipFileAddress, clipOutside: assistant.adudirAssistantClipOutside,
    captionPublishSafe: assistant.adudirAssistantCaptionPublishSafe, captionIndices: assistant.adudirAssistantCaptionIndices,
    controlsUnavailable: assistant.adudirAssistantControlsUnavailable, publicDocMissing: assistant.adudirAssistantPublicDocMissing,
    protectedStepRefused: assistant.adudirAssistantProtectedStepRefused, appCannotRunStepYet: assistant.adudirAssistantAppCannotRunStepYet,
    proNewFootage: assistant.ADUDIR_ASSISTANT_PRO_NEW_FOOTAGE,
    sealedPageUnseen: assistant.adudirAssistantSealedPageUnseen, editMiss: assistant.adudirAssistantEditMiss,
    scriptSyntax: assistant.adudirAssistantScriptSyntax, projectReuse: assistant.ADUDIR_ASSISTANT_PROJECT_REUSE , filmMotion: assistant.adudirAssistantFilmMotion };
  if (route === ROUTE_ADU_EXTERNAL) return { route, standard: external.ADU_EXTERNAL_STANDARD, contentRule: external.ADU_EXTERNAL_CONTENT_RULE,
    captionRule: external.ADU_EXTERNAL_CAPTION_RULE, templateFirstRule: external.ADU_EXTERNAL_TEMPLATE_FIRST_RULE,
    localPackageLines: external.aduExternalLocalPackageLines, proTemplateRedirect: external.aduExternalProTemplateRedirect,
    workflowUnavailable: external.aduExternalWorkflowUnavailable, templatePageMissing: external.aduExternalTemplatePageMissing,
    instanceGone: external.aduExternalInstanceGone, readOutside: external.aduExternalReadOutside, clipAbsolute: external.aduExternalClipAbsolute,
    clipFileAddress: external.aduExternalClipFileAddress, clipOutside: external.aduExternalClipOutside,
    captionPublishSafe: external.aduExternalCaptionPublishSafe, captionIndices: external.aduExternalCaptionIndices,
    controlsUnavailable: external.aduExternalControlsUnavailable, publicDocMissing: external.aduExternalPublicDocMissing,
    protectedStepRefused: external.aduExternalProtectedStepRefused, appCannotRunStepYet: external.aduExternalAppCannotRunStepYet,
    proNewFootage: external.ADU_EXTERNAL_PRO_NEW_FOOTAGE,
    sealedPageUnseen: external.aduExternalSealedPageUnseen, editMiss: external.aduExternalEditMiss,
    scriptSyntax: external.aduExternalScriptSyntax, projectReuse: external.ADU_EXTERNAL_PROJECT_REUSE , filmMotion: external.aduExternalFilmMotion };
  throw new Error(`guidance route: ${route}`);
}
