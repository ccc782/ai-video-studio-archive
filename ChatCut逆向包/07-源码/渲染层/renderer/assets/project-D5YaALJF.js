const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./app-layout-DcAoVnas.js","./index-B3mT3MQl.js","./index-DvCr_hJU.css","./scheduled-tasks-page-B_ZEp2Xx.js","./agent-onboarding-state-D13nu59t.js","./payment-api-C__9OIQe.js","./input-ChuHWlkp.js","./agent-presentation-BcZdD8E3.js","./agent-onboarding-loading-Bj2qwwno.js","./links-oebO_N5l.js","./routing-BzS0upAP.js","./source-version-CSYD67P1.js","./app-layout-xcRVu31O.css"])))=>i.map(i=>d[i]);
import { g as convertNumberToMilliseconds, s as subtract, e as useLingui, j as jsxRuntimeExports, B as Button, A as Trans, d$ as reloadDesktopRenderer, d_ as Link, r as reactExports, _ as __vitePreload, t as track, pO as Navigate, a as useSearchParams, e0 as useLocation } from "./index-B3mT3MQl.js";
import { e as useOptionalUser, s as shouldOfferAgentOnboarding } from "./agent-onboarding-state-D13nu59t.js";
import { u as useProjectTransitionStore, L as LoadingSurface } from "./agent-onboarding-loading-Bj2qwwno.js";
import { M as MarqueeFrame, a as MarqueePanel, s as setStoredInitialPrompt, i as setStoredInitialPromptRefs } from "./initial-composer-storage-DVFAyAMx.js";
import { lp as useOptionalCreateProject } from "./app-layout-DcAoVnas.js";
import "./payment-api-C__9OIQe.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./source-version-CSYD67P1.js";
const PENDING_EDITOR_INTENT_STORAGE_KEY = "chatcut-pending-editor-intent";
const MAX_PENDING_EDITOR_INTENT_AGE_MS = convertNumberToMilliseconds(30 * 60 * 1e3);
function clearPendingEditorIntent() {
  sessionStorage.removeItem(PENDING_EDITOR_INTENT_STORAGE_KEY);
}
function readEditorIntentFromSearchParams(searchParams) {
  const prompt = searchParams.get("prompt")?.trim();
  if (!prompt) return null;
  return {
    createdAt: convertNumberToMilliseconds(Date.now()),
    prompt,
    ...optionalParam(searchParams, "source"),
    ...optionalParam(searchParams, "target"),
    ...optionalParam(searchParams, "template")
  };
}
function readPendingEditorIntent() {
  const raw = sessionStorage.getItem(PENDING_EDITOR_INTENT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!isPendingEditorIntent(parsed)) {
      clearPendingEditorIntent();
      return null;
    }
    if (subtract(convertNumberToMilliseconds(Date.now()), parsed.createdAt) > MAX_PENDING_EDITOR_INTENT_AGE_MS) {
      clearPendingEditorIntent();
      return null;
    }
    return parsed;
  } catch {
    clearPendingEditorIntent();
    return null;
  }
}
function isPendingEditorIntent(value) {
  return typeof value.createdAt === "number" && Number.isFinite(value.createdAt) && typeof value.prompt === "string" && value.prompt.trim().length > 0 && (value.source === void 0 || typeof value.source === "string") && (value.target === void 0 || typeof value.target === "string") && (value.template === void 0 || typeof value.template === "string");
}
function optionalParam(searchParams, key) {
  const value = searchParams.get(key)?.trim();
  return value ? {
    [key]: value
  } : {};
}
function ProjectCreationFailedSurface({
  onRetry,
  projectLibraryHref
}) {
  const {
    _
  } = useLingui();
  const view = projectCreationFailedView;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(MarqueeFrame, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(MarqueePanel, { body: _(view.body), eyebrow: _(view.eyebrow), headline: _(view.headline) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-7 flex flex-col items-stretch gap-2", children: [
      onRetry ? /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-ui-control h-10 font-medium", onClick: onRetry, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
      {
        id: "6gRgw8"
      } }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-ui-control h-10 font-medium", onClick: () => reloadDesktopRenderer(), children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
      {
        id: "lCF0wC"
      } }) }),
      projectLibraryHref ? /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { asChild: true, className: "text-ui-control h-10 font-medium", variant: "ghost", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: projectLibraryHref, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
      {
        id: "7vx5SJ"
      } }) }) }) : null
    ] })
  ] });
}
const projectCreationFailedView = {
  body: (
    /*i18n*/
    {
      id: "gKiTGv"
    }
  ),
  eyebrow: (
    /*i18n*/
    {
      id: "hKZG2G"
    }
  ),
  headline: (
    /*i18n*/
    {
      id: "ReYhgy"
    }
  )
};
function PromptProjectHandoff({
  intent
}) {
  const createProject = useOptionalCreateProject();
  const creatingProjectRef = reactExports.useRef(false);
  const [creationError, setCreationError] = reactExports.useState(null);
  const [createdProjectId, setCreatedProjectId] = reactExports.useState(null);
  reactExports.useEffect(() => {
    if (!createProject) return;
    if (creationError) return;
    if (creatingProjectRef.current) return;
    const transition = useProjectTransitionStore.getState();
    if (!transition.visible || transition.targetProjectId !== null) {
      transition.show();
    }
    creatingProjectRef.current = true;
    void (async () => {
      const source = "auth_prompt_handoff";
      try {
        const {
          generateProjectName
        } = await __vitePreload(async () => {
          const {
            generateProjectName: generateProjectName2
          } = await import("./app-layout-DcAoVnas.js").then((n) => n.nX);
          return {
            generateProjectName: generateProjectName2
          };
        }, true ? __vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12]) : void 0, import.meta.url);
        const {
          projectId
        } = await createProject(generateProjectName(), null, {
          source
        });
        setStoredInitialPrompt(projectId, intent.prompt);
        if (intent.template) {
          setStoredInitialPromptRefs(projectId, [buildTemplateReference(intent.template)]);
        }
        track("auth_prompt_handoff_project_created", {
          has_template: Boolean(intent.template),
          project_id: projectId,
          source: intent.source,
          storage: "local-only",
          target: intent.target
        });
        clearPendingEditorIntent();
        setCreatedProjectId(projectId);
      } catch (err) {
        useProjectTransitionStore.getState().hide();
        track("project_creation_failed_visible", {
          pending_write_source: source,
          pending_write_status: "failed",
          project_id: null,
          source: "authed_project_entry"
        });
        setCreationError(err);
        creatingProjectRef.current = false;
      }
    })();
  }, [createProject, creationError, intent]);
  if (creationError) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(ProjectCreationFailedSurface, { onRetry: () => {
      creatingProjectRef.current = false;
      setCreationError(null);
    }, projectLibraryHref: "/projects" });
  }
  if (createdProjectId) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(Navigate, { replace: true, to: `/editor/${createdProjectId}` });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx(LoadingSurface, { className: "h-dvh", reason: "prompt-project-create" });
}
function buildTemplateReference(templateId) {
  return {
    category: "template",
    displayName: "Template",
    id: templateId,
    type: "template"
  };
}
function AuthedProjectEntry() {
  const [searchParams] = useSearchParams();
  const [intent] = reactExports.useState(() => readEditorIntentFromSearchParams(searchParams) ?? readPendingEditorIntent());
  reactExports.useEffect(() => {
    if (!intent) useProjectTransitionStore.getState().hide();
  }, [intent]);
  return intent ? /* @__PURE__ */ jsxRuntimeExports.jsx(PromptProjectHandoff, { intent }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Navigate, { replace: true, to: "/home" });
}
function ProjectPage() {
  const {
    isLoading,
    user
  } = useOptionalUser();
  const location = useLocation();
  if (isLoading) return /* @__PURE__ */ jsxRuntimeExports.jsx(LoadingSurface, { className: "h-dvh", reason: "auth-session" });
  if (!user) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(Navigate, { replace: true, to: `${"/authenticate"}${location.search}` });
  }
  if (shouldOfferAgentOnboarding(user.id)) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(Navigate, { replace: true, to: `${"/agent-onboarding"}?redirect=${encodeURIComponent("/")}` });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AuthedProjectEntry, {});
}
export {
  ProjectPage as default
};
