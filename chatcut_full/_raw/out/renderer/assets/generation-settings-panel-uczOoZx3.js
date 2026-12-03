import { e as useLingui, ol as useGeneralPreferences, r as reactExports, j as jsxRuntimeExports, i as i18n, B as Button, em as toast } from "./index-B3mT3MQl.js";
import { mj as SETTINGS_PAGE, mi as PanelNotice, mk as ISLAND, gt as getVideoGenerationModelLabel } from "./app-layout-DcAoVnas.js";
import { R as useGenerationPreferences, U as supportedGenerationModels, S as Select, f as SelectTrigger, h as SelectValue, i as SelectContent, j as SelectItem, Y as IMAGE_GENERATION_MODELS, X as getImageGenerationModelLabel, W as VIDEO_GENERATION_MODELS, Z as updateGenerationPreferences } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { r as readLegacyGenerationPermissions } from "./skill-guard-allow-preferences-BZ3x7Ruy.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
function GenerationSettingsPanel() {
  useLingui();
  const preferences = useGenerationPreferences();
  const models = supportedGenerationModels(preferences);
  const file = useGeneralPreferences();
  const [busy, setBusy] = reactExports.useState(false);
  const legacy = readLegacyGenerationPermissions();
  const save = async (change) => {
    setBusy(true);
    try {
      await updateGenerationPreferences(change);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : i18n._(
        /*i18n*/
        {
          id: "VM6Q5M"
        }
      ));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: SETTINGS_PAGE, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control", children: i18n._(
      /*i18n*/
      {
        id: "DIHUD2"
      }
    ) }),
    file.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: file.error.message, children: i18n._(
      /*i18n*/
      {
        id: "eDa7cv"
      }
    ) }) : null,
    !preferences.legacyPermissionsImported && Object.keys(legacy).length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: ISLAND, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control", children: i18n._(
        /*i18n*/
        {
          id: "ji803p"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { disabled: busy, onClick: () => void save({
        importProjectRules: legacy
      }), variant: "outline", children: i18n._(
        /*i18n*/
        {
          id: "5bPTgd"
        }
      ) })
    ] }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-ui-subtitle font-medium", children: i18n._(
      /*i18n*/
      {
        id: "17WXO4"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: `${ISLAND} divide-divider divide-y px-4`, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(GenerationSettingRow, { label: i18n._(
        /*i18n*/
        {
          id: "m08Cos"
        }
      ), children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { disabled: busy, onValueChange: (value) => void save({
        imageModel: value === "default" ? null : IMAGE_GENERATION_MODELS.find((model) => model === value)
      }), value: models.imageModel ?? "default", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: "w-56", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: "default", children: i18n._(
            /*i18n*/
            {
              id: "ZEVtoQ"
            }
          ) }),
          IMAGE_GENERATION_MODELS.map((model) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: model, children: getImageGenerationModelLabel(model) }, model))
        ] })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(GenerationSettingRow, { label: i18n._(
        /*i18n*/
        {
          id: "QR-LY6"
        }
      ), children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { disabled: busy, onValueChange: (value) => void save({
        videoModel: value === "default" ? null : VIDEO_GENERATION_MODELS.find((model) => model === value)
      }), value: models.videoModel ?? "default", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: "w-56", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: "default", children: i18n._(
            /*i18n*/
            {
              id: "ZEVtoQ"
            }
          ) }),
          VIDEO_GENERATION_MODELS.map((model) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: model, children: getVideoGenerationModelLabel(model) }, model))
        ] })
      ] }) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs", children: i18n._(
      /*i18n*/
      {
        id: "LK31i3"
      }
    ) })
  ] }) });
}
function GenerationSettingRow({
  children,
  label
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "settings-field flex min-h-14 flex-wrap items-center justify-between gap-3 py-3", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-ui-control", children: label }),
    children
  ] });
}
export {
  GenerationSettingsPanel
};
