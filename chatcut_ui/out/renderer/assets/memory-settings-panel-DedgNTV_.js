import { e1 as useQuery, hg as useQueryClient, h as fetchApi, e as useLingui, r as reactExports, j as jsxRuntimeExports, i as i18n, n as cn } from "./index-B3mT3MQl.js";
import { b1 as Switch } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { mV as useMutation, mj as SETTINGS_PAGE, mW as PanelLoading, mk as ISLAND, mi as PanelNotice } from "./app-layout-DcAoVnas.js";
import { x as useAnyUser } from "./agent-onboarding-state-D13nu59t.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./payment-api-C__9OIQe.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
const AGENT_MEMORY_QUERY_KEY = ["agent-memory"];
function useAgentMemory(active) {
  const {
    user
  } = useAnyUser();
  return useQuery({
    enabled: active && !!user,
    queryFn: () => fetchApi("api/agent-memory/settings"),
    queryKey: [...AGENT_MEMORY_QUERY_KEY, user?.id]
  });
}
function useSetMemoryEnabled() {
  const {
    user
  } = useAnyUser();
  const queryKey = [...AGENT_MEMORY_QUERY_KEY, user?.id];
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled) => fetchApi("api/agent-memory/settings", {
      body: JSON.stringify({
        enabled,
        surface: "desktop"
      }),
      method: "PUT"
    }),
    onSuccess: async ({
      enabled
    }) => {
      queryClient.setQueryData(queryKey, {
        enabled
      });
      await queryClient.invalidateQueries({
        queryKey
      });
    }
  });
}
function MemorySettingsPanel({
  active
}) {
  useLingui();
  const memory = useAgentMemory(active);
  const toggle = useSetMemoryEnabled();
  const switchId = reactExports.useId();
  const descriptionId = reactExports.useId();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: SETTINGS_PAGE, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn(ISLAND, "px-4"), children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-6 py-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "text-text-primary text-ui-body font-medium", htmlFor: switchId, children: i18n._(
          /*i18n*/
          {
            id: "kwMDbU"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body mt-0.5", id: descriptionId, children: i18n._(
          /*i18n*/
          {
            id: "NbCD4N"
          }
        ) })
      ] }),
      memory.data ? /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { "aria-describedby": descriptionId, checked: memory.data.enabled, className: "shrink-0", disabled: toggle.isPending, id: switchId, onCheckedChange: (enabled) => {
        if (memory.data && enabled !== memory.data.enabled) toggle.mutate(enabled);
      } }) : memory.isPending ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelLoading, { className: "h-5 w-9 shrink-0" }) : null
    ] }) }),
    memory.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: memory.error.message, onRetry: () => {
      void memory.refetch();
    }, children: i18n._(
      /*i18n*/
      {
        id: "xBy3me"
      }
    ) }) : null,
    toggle.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: toggle.error.message, children: i18n._(
      /*i18n*/
      {
        id: "l5JVrA"
      }
    ) }) : null
  ] }) });
}
export {
  MemorySettingsPanel
};
