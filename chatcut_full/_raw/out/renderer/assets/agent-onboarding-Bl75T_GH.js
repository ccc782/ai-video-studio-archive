import { u as useNavigate, a as useSearchParams, b as useSetAtom, c as agentExecutionTargetAtom, r as reactExports, t as track, d as reportAgentPresenceScanError, j as jsxRuntimeExports, e as useLingui, i as i18n } from "./index-B3mT3MQl.js";
import { A as ACP_AGENT_PRESENTATIONS, a as AgentIcon } from "./agent-presentation-BcZdD8E3.js";
import { u as useUser, E as EMPTY_ACP_AGENT_PRESENCE, r as readAgentOnboardingPresence, c as completeAgentOnboarding, s as shouldOfferAgentOnboarding, l as loadAgentOnboardingPresence, h as hasDetectedAgent, a as skipAgentOnboardingForSession, A as AGENT_ONBOARDING_PRESENCE_MAX_AGE_MS } from "./agent-onboarding-state-D13nu59t.js";
import { L as LoadingSurface, A as AgentOnboardingPageFrame, a as AgentOnboardingHeading, b as AgentScanPlaceholder, c as AgentOnboardingOrDivider, C as ChatCutAgentCard } from "./agent-onboarding-loading-Bj2qwwno.js";
import { A as AuthShell } from "./links-oebO_N5l.js";
import { s as safeRedirect } from "./authenticate-safe-redirect-DiAJL3Mg.js";
import "./payment-api-C__9OIQe.js";
const agentActionClassName = "bg-primary text-primary-foreground hover:bg-primary/90 h-8 shrink-0 rounded-control px-3 text-ui-body font-semibold transition-colors";
function AgentOnboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    user
  } = useUser();
  const setExecutionTarget = useSetAtom(agentExecutionTargetAtom);
  const [presence, setPresence] = reactExports.useState(() => readAgentOnboardingPresence() ?? EMPTY_ACP_AGENT_PRESENCE);
  const [loading, setLoading] = reactExports.useState(true);
  const redirect = reactExports.useMemo(() => safeRedirect(searchParams.get("redirect")) ?? "/", [searchParams]);
  const finish = reactExports.useCallback((target) => {
    setExecutionTarget(target);
    completeAgentOnboarding(user.id);
    track("desktop_agent_onboarding_completed", {
      acp_agent_id: target.kind === "acp-agent" ? target.agentId : void 0,
      execution_target_kind: target.kind,
      outcome: target.kind === "acp-agent" ? "selected-acp" : "selected-chatcut"
    });
    navigate(redirect, {
      replace: true
    });
  }, [navigate, redirect, setExecutionTarget, user.id]);
  reactExports.useEffect(() => {
    if (!shouldOfferAgentOnboarding(user.id)) {
      navigate(redirect, {
        replace: true
      });
      return;
    }
    let active = true;
    void loadAgentOnboardingPresence({
      maxAgeMs: AGENT_ONBOARDING_PRESENCE_MAX_AGE_MS
    }).then((nextPresence) => {
      if (!active) return;
      if (!hasDetectedAgent(nextPresence)) {
        completeAgentOnboarding(user.id);
        navigate(redirect, {
          replace: true
        });
        return;
      }
      setPresence(nextPresence);
      setLoading(false);
      track("desktop_agent_onboarding_viewed", {
        claude_code_detected: nextPresence["claude-acp"],
        codex_cli_detected: nextPresence["codex-acp"],
        deepseek_harness_detected: nextPresence["dsh-acp"],
        hermes_agent_detected: nextPresence["hermes-acp"],
        kimi_code_detected: nextPresence["kimi-acp"],
        minimax_code_detected: nextPresence["minimax-acp"]
      });
    }).catch((caught) => {
      if (!active) return;
      reportAgentPresenceScanError({
        error: caught,
        surface: "onboarding"
      });
      skipAgentOnboardingForSession(user.id);
      navigate(redirect, {
        replace: true
      });
    });
    return () => {
      active = false;
    };
  }, [navigate, redirect, user.id]);
  const agents = reactExports.useMemo(() => ACP_AGENT_PRESENTATIONS.filter((agent) => presence[agent.agentId]), [presence]);
  const cachedPresence = readAgentOnboardingPresence();
  if (loading && cachedPresence && !hasDetectedAgent(cachedPresence)) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(LoadingSurface, { className: "min-h-screen", reason: "agent-onboarding" });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AuthShell, { header: "language-only", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(AgentOnboardingPageFrame, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(AgentOnboardingHeading, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-2.5", children: loading ? /* @__PURE__ */ jsxRuntimeExports.jsx(AgentScanPlaceholder, {}) : agents.map((presentation) => /* @__PURE__ */ jsxRuntimeExports.jsx(AgentCard, { onSelect: () => finish({
      agentId: presentation.agentId,
      kind: "acp-agent"
    }), presentation }, presentation.agentId)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(AgentOnboardingOrDivider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(ChatCutAgentCard, { onSelect: () => finish({
      kind: "chatcut"
    }) })
  ] }) });
}
function AgentCard({
  onSelect,
  presentation
}) {
  useLingui();
  const labelId = reactExports.useId();
  const buttonId = reactExports.useId();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-auth-panel border-divider/70 rounded-lg border shadow-none", "data-testid": `agent-onboarding-${presentation.agentId}-card`, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex h-[62px] items-center gap-3.5 px-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "flex size-[34px] shrink-0 items-center justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(AgentIcon, { agentId: presentation.agentId, className: "size-7" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "min-w-0 flex-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary text-ui-control block font-semibold", id: labelId, children: presentation.label }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary mt-0.5 block truncate text-xs", children: presentation.agentId === "magpie-acp" ? i18n._(
        /*i18n*/
        {
          id: "fAKntd"
        }
      ) : presentation.agentId === "codex-acp" ? i18n._(
        /*i18n*/
        {
          id: "MBxDvN"
        }
      ) : presentation.agentId === "claude-acp" ? i18n._(
        /*i18n*/
        {
          id: "nU5_Dj"
        }
      ) : presentation.agentId === "dsh-acp" ? i18n._(
        /*i18n*/
        {
          id: "ufIp9G"
        }
      ) : presentation.agentId === "antigravity-acp" ? i18n._(
        /*i18n*/
        {
          id: "i1OLPD"
        }
      ) : presentation.agentId === "hermes-acp" ? i18n._(
        /*i18n*/
        {
          id: "aGMcvO"
        }
      ) : presentation.agentId === "pi-acp" ? i18n._(
        /*i18n*/
        {
          id: "HiZpcX"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "cQEkui"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-labelledby": `${buttonId} ${labelId}`, className: agentActionClassName, id: buttonId, onClick: onSelect, type: "button", children: i18n._(
      /*i18n*/
      {
        id: "DsBeuB"
      }
    ) })
  ] }) });
}
export {
  AgentOnboarding as default
};
