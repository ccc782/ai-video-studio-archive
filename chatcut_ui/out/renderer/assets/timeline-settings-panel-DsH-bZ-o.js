import { e as useLingui, om as useTimelineFamiliarityEnabled, ol as useGeneralPreferences, r as reactExports, tC as resolveTimelineFamiliarity, j as jsxRuntimeExports, i as i18n, tD as TIMELINE_MODES, tE as DEV_TIMELINE_MODES, em as toast, n as cn, eE as updateGeneralPreferences, t as track } from "./index-B3mT3MQl.js";
import { o as useFeatureAvailability, S as Select, f as SelectTrigger, h as SelectValue, i as SelectContent, j as SelectItem, b0 as SelectSeparator, D as DevBadge } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { c9 as useEditorPreferences, lu as useOpenSettings, mj as SETTINGS_PAGE, mi as PanelNotice, mg as SELECT_TRIGGER, ml as SELECT_ITEM, mm as choosableShortcutPresets, mn as QUIET_BUTTON, mk as ISLAND } from "./app-layout-DcAoVnas.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
function TimelineSettingsPanel(_props) {
  useLingui();
  const devModesAvailable = useFeatureAvailability("timelineFamiliarity").available;
  const familiarityEnabled = useTimelineFamiliarityEnabled();
  const preferences = useGeneralPreferences();
  const shortcuts = useEditorPreferences();
  const openSettings = useOpenSettings();
  const [saving, setSaving] = reactExports.useState(false);
  const {
    timelineDefaultTool
  } = preferences.config;
  const timelineMode = resolveTimelineFamiliarity(preferences.config, devModesAvailable);
  async function change(setting, value) {
    if (preferences.config[setting] === value) return;
    setSaving(true);
    try {
      await updateGeneralPreferences({
        [setting]: value
      });
      track("app_setting_changed", {
        from: preferences.config[setting],
        setting: setting === "timelineMode" ? "timeline_mode" : "timeline_default_tool",
        surface: "settings",
        to: value
      });
    } catch {
      toast.error(i18n._(
        /*i18n*/
        {
          id: "gqtr8Z"
        }
      ));
    } finally {
      setSaving(false);
    }
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex min-h-0 flex-1 flex-col", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: SETTINGS_PAGE, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-5", children: [
    preferences.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: `${preferences.error.code}: ${preferences.error.message}`, children: i18n._(
      /*i18n*/
      {
        id: "eDa7cv"
      }
    ) }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn(ISLAND, "divide-divider divide-y px-4"), children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Setting, { detail: i18n._(
        /*i18n*/
        {
          id: "GCwnbo"
        }
      ), label: i18n._(
        /*i18n*/
        {
          id: "h_sj2h"
        }
      ), children: (labelId) => /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { disabled: saving, onValueChange: (value) => void change("timelineMode", value), value: timelineMode, children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-labelledby": labelId, className: SELECT_TRIGGER, size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "end", position: "popper", children: [
          TIMELINE_MODES.map(({
            id,
            label
          }) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: id, children: label }, id)),
          devModesAvailable ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectSeparator, {}),
            DEV_TIMELINE_MODES.map(({
              id,
              label
            }) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: id, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [
              label,
              " ",
              /* @__PURE__ */ jsxRuntimeExports.jsx(DevBadge, {})
            ] }) }, id))
          ] }) : null
        ] })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Setting, { detail: i18n._(
        /*i18n*/
        {
          id: "U93qOa"
        }
      ), label: i18n._(
        /*i18n*/
        {
          id: "-SLZRy"
        }
      ), children: (labelId) => /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { disabled: saving, onValueChange: (value) => void change("timelineDefaultTool", value), value: timelineDefaultTool, children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-labelledby": labelId, className: SELECT_TRIGGER, size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "end", position: "popper", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: "follow", children: i18n._(
            /*i18n*/
            {
              id: "4y2Y3J"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: "selection", children: i18n._(
            /*i18n*/
            {
              id: "p7_fS2"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: "trim", children: i18n._(
            /*i18n*/
            {
              id: "6lcASt"
            }
          ) })
        ] })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Setting, { detail: shortcuts.presetId === "timeline" ? i18n._(
        /*i18n*/
        {
          id: "TQkfM2"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "70Ah7x"
        }
      ), label: i18n._(
        /*i18n*/
        {
          id: "77Emn0"
        }
      ), children: (labelId) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center justify-end gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: (value) => void shortcuts.setPreset(value).catch(() => toast.error(i18n._(
          /*i18n*/
          {
            id: "gqtr8Z"
          }
        ))), value: shortcuts.presetId, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-labelledby": labelId, className: SELECT_TRIGGER, size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "end", position: "popper", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: "timeline", children: i18n._(
              /*i18n*/
              {
                id: "4y2Y3J"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectSeparator, {}),
            choosableShortcutPresets(familiarityEnabled, shortcuts.presetId).map(({
              id,
              label
            }) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: id, children: label }, id))
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, onClick: () => openSettings({
          section: "keyboard",
          source: "settings_nav"
        }), type: "button", children: i18n._(
          /*i18n*/
          {
            id: "srRMnJ"
          }
        ) })
      ] }) })
    ] })
  ] }) }) });
}
function Setting({
  children,
  detail,
  label
}) {
  const labelId = reactExports.useId();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "settings-described-field flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 basis-52", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-primary text-ui-body font-medium", id: labelId, children: label }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-label mt-1", children: detail })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "max-w-full min-w-0", children: children(labelId) })
  ] });
}
export {
  TimelineSettingsPanel
};
