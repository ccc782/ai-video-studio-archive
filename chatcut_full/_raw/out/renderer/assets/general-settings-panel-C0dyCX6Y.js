import { ol as useGeneralPreferences, r as reactExports, j as jsxRuntimeExports, i as i18n, qW as EDITOR_SKIN_OPTIONS, eE as updateGeneralPreferences, t as track, E as getDesktopBridge, e as useLingui, n as cn, tB as THEME_MODE_OPTIONS, o as useEditorI18n, rS as LOCALE_LABELS, rT as LOCALE_HTML_TAGS, rU as SUPPORTED_LOCALES } from "./index-B3mT3MQl.js";
import { S as Select, f as SelectTrigger, h as SelectValue, i as SelectContent, j as SelectItem, b0 as SelectSeparator, b_ as SelectGroup, b$ as SelectLabel } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { mf as useAppearance, bZ as useEditorUi, mg as SELECT_TRIGGER, mh as ICON_BUTTON, an as FolderOpen, mi as PanelNotice, mj as SETTINGS_PAGE, mk as ISLAND, bN as SegmentedControl, ml as SELECT_ITEM } from "./app-layout-DcAoVnas.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
function SkinSetting() {
  const appearance = useAppearance();
  const {
    selections,
    setVariant
  } = useEditorUi();
  const preferences = useGeneralPreferences();
  const [error, setError] = reactExports.useState(null);
  const [pending, setPending] = reactExports.useState(false);
  const labelId = reactExports.useId();
  const look = preferences.config.customStylesheet;
  const selected = look ? `look:${look}` : `skin:${selections.skin}`;
  const missingLook = look && !appearance.files.some((file) => file.path === look);
  const choose = async (value) => {
    setPending(true);
    setError(null);
    try {
      if (value.startsWith("skin:")) {
        const skin = value.slice(5);
        if (look) await updateGeneralPreferences({
          customStylesheet: null
        });
        if (skin !== selections.skin) {
          track("app_setting_changed", {
            from: selections.skin,
            setting: "skin",
            surface: "settings",
            to: skin
          });
          setVariant("skin", skin);
        }
      } else {
        await updateGeneralPreferences({
          customStylesheet: value.slice(5)
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPending(false);
    }
  };
  const openFolder = async () => {
    setError(null);
    try {
      const result = await getDesktopBridge().file.openPath(appearance.directory);
      if (!result.ok) setError(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "py-1.5", "data-ui": "appearance-settings", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "settings-field flex flex-wrap items-center justify-between gap-x-6 gap-y-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-primary text-ui-body font-medium", id: labelId, children: i18n._(
        /*i18n*/
        {
          id: "cqkZle"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { disabled: pending, onValueChange: (value) => void choose(value), value: selected, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-labelledby": labelId, className: SELECT_TRIGGER, size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "end", position: "popper", children: [
            EDITOR_SKIN_OPTIONS.map(({
              id,
              label
            }) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: "text-ui-body h-7", value: `skin:${id}`, children: label }, id)),
            appearance.files.length > 0 || missingLook ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(SelectSeparator, {}),
              /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectGroup, { children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx(SelectLabel, { children: i18n._(
                  /*i18n*/
                  {
                    id: "8Tg_JR"
                  }
                ) }),
                appearance.files.map((file) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: "text-ui-body h-7", value: `look:${file.path}`, children: file.name }, file.path)),
                missingLook ? /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: selected, children: look }) : null
              ] })
            ] }) : null
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "Hh7Xx_"
          }
        ), className: ICON_BUTTON, onClick: () => void openFolder(), title: i18n._(
          /*i18n*/
          {
            id: "Hh7Xx_"
          }
        ), type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(FolderOpen, { "aria-hidden": "true", className: "size-3.5" }) })
      ] })
    ] }),
    error || appearance.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: error ?? appearance.error?.message, children: i18n._(
      /*i18n*/
      {
        id: "HBP4eJ"
      }
    ) }) : null
  ] });
}
const SYSTEM_LANGUAGE = "system";
function GeneralSettingsPanel(_props) {
  useLingui();
  const preferences = useGeneralPreferences();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex min-h-0 flex-1 flex-col", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: SETTINGS_PAGE, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-5", children: [
    preferences.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: `${preferences.error.code}: ${preferences.error.message}`, children: i18n._(
      /*i18n*/
      {
        id: "eDa7cv"
      }
    ) }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn(ISLAND, "divide-divider divide-y px-4"), children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(SkinSetting, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(ModeSetting, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(LanguageSetting, { preferredLocale: preferences.config.preferredLocale })
    ] })
  ] }) }) });
}
function LanguageSetting({
  preferredLocale
}) {
  const {
    locale,
    setLocale
  } = useEditorI18n();
  const labelId = reactExports.useId();
  const value = preferredLocale ?? SYSTEM_LANGUAGE;
  return /* @__PURE__ */ jsxRuntimeExports.jsx(SettingRow, { label: i18n._(
    /*i18n*/
    {
      id: "vXIe7J"
    }
  ), labelId, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: (next) => {
    if (next === value) return;
    track("app_setting_changed", {
      from: value,
      setting: "language",
      surface: "settings",
      to: next
    });
    setLocale(next === SYSTEM_LANGUAGE ? null : next);
  }, value, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-labelledby": labelId, className: SELECT_TRIGGER, size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "end", position: "popper", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: SYSTEM_LANGUAGE, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex min-w-0 items-baseline gap-1.5", children: [
        i18n._(
          /*i18n*/
          {
            id: "20ujSD"
          }
        ),
        preferredLocale === null ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary truncate", lang: LOCALE_HTML_TAGS[locale], children: LOCALE_LABELS[locale] }) : null
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(SelectSeparator, {}),
      SUPPORTED_LOCALES.map((option) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: option, children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { lang: LOCALE_HTML_TAGS[option], children: LOCALE_LABELS[option] }) }, option))
    ] })
  ] }) });
}
function ModeSetting() {
  useLingui();
  const {
    selections,
    setVariant
  } = useEditorUi();
  const labelId = reactExports.useId();
  const skin = EDITOR_SKIN_OPTIONS.find((option) => option.id === selections.skin);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(SettingRow, { label: i18n._(
    /*i18n*/
    {
      id: "5Um_MW"
    }
  ), labelId, children: skin && !skin.themeVariants ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-body leading-7", children: skin.mode === "dark" ? i18n._(
    /*i18n*/
    {
      id: "4hbyVo"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "Kwn4Hp"
    }
  ) }) : /* @__PURE__ */ jsxRuntimeExports.jsx(SegmentedControl, { labelledBy: labelId, onChange: (next) => {
    track("app_setting_changed", {
      from: selections.themeMode,
      setting: "theme_mode",
      surface: "settings",
      to: next
    });
    setVariant("themeMode", next);
  }, options: THEME_MODE_OPTIONS.map(({
    icon,
    value
  }) => ({
    icon,
    label: themeModeLabel(value),
    value
  })), value: selections.themeMode }) });
}
function SettingLabel({
  children,
  id
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-primary text-ui-body font-medium", id, children });
}
function SettingRow({
  children,
  label,
  labelId
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "settings-field flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-1.5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(SettingLabel, { id: labelId, children: label }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "max-w-full min-w-0", children })
  ] });
}
function themeModeLabel(mode) {
  switch (mode) {
    case "auto":
      return i18n._(
        /*i18n*/
        {
          id: "1bwCis"
        }
      );
    case "dark":
      return i18n._(
        /*i18n*/
        {
          id: "EO8o8o"
        }
      );
    case "light":
      return i18n._(
        /*i18n*/
        {
          id: "hcc-7X"
        }
      );
  }
}
export {
  GeneralSettingsPanel
};
