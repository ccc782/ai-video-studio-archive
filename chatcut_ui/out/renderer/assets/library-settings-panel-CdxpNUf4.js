import { e as useLingui, j as jsxRuntimeExports, i as i18n, n as cn, o as useEditorI18n, r as reactExports, gu as useAtom, L as LoaderCircle, fQ as X, f_ as Monitor, E as getDesktopBridge } from "./index-B3mT3MQl.js";
import { I as Input } from "./input-ChuHWlkp.js";
import { mn as QUIET_BUTTON, mK as useLibraryLutState, mL as useLocalBrandKits, mM as useOpenBrandKits, mi as PanelNotice, mN as OUTLINE_BUTTON, mO as errorText, jC as refreshLibraryLuts, by as Popover, bz as PopoverTrigger, bA as PopoverContent, bB as Search, mP as SETTINGS_FOCUS_RING, mk as ISLAND, mQ as SOLID_BUTTON, an as FolderOpen, mj as SETTINGS_PAGE } from "./app-layout-DcAoVnas.js";
import { a as userLibraryFocusAtom, k as kitMembership, b as useLibraryImport, s as sourcesFromFiles, c as sourcesFromText, r as revealLabel, d as revealFile, e as removeLibraryLut } from "./user-library-data-BN0JO3Jm.js";
import { C as ChevronDown, T as Trash2 } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
import "./agent-presentation-BcZdD8E3.js";
function ImportReport({
  className,
  note,
  onDismiss,
  outcomes
}) {
  useLingui();
  if (outcomes.length === 0 && !note) return null;
  const failed = outcomes.filter((outcome) => outcome.status === "failed");
  const added = outcomes.filter((outcome) => outcome.status === "added").length;
  const existing = outcomes.length - added - failed.length;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("border-divider bg-surface-tint mx-[var(--settings-inset)] mb-3 flex shrink-0 items-start gap-3 rounded-[var(--radius)] border px-4 py-3 text-ui-body", className), role: failed.length > 0 ? "alert" : "status", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-primary", children: [added > 0 ? i18n._(
        /*i18n*/
        {
          id: "SjC589",
          values: {
            added
          }
        }
      ) : "", existing > 0 ? i18n._(
        /*i18n*/
        {
          id: "DqL31x",
          values: {
            existing
          }
        }
      ) : "", failed.length > 0 ? i18n._(
        /*i18n*/
        {
          id: "apWHaf",
          values: {
            0: failed.length
          }
        }
      ) : ""].filter(Boolean).join(" · ") }),
      note ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary", children: note }) : null,
      failed.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "text-text-secondary mt-0.5 max-h-28 overflow-y-auto", children: failed.map((outcome, index) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "break-words", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary font-medium", children: outcome.name }),
        " ",
        outcome.status === "failed" ? outcome.message : null
      ] }, `${outcome.name}:${index}`)) }) : null
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, onClick: onDismiss, type: "button", children: i18n._(
      /*i18n*/
      {
        id: "1QfxQT"
      }
    ) })
  ] });
}
const ROW = "grid h-7 items-center gap-x-2 pr-0.5 pl-2";
const GROUP_REPORT = "mx-0 mt-2.5 mb-0";
const LUT_SEARCH_MIN = 8;
function UserLibrarySection({
  active,
  setLeaveGuard
}) {
  useEditorI18n();
  const id = reactExports.useId();
  const focusLutList = reactExports.useCallback(() => {
    const content = document.getElementById(`${id}-lut-list`);
    content?.focus({
      preventScroll: true
    });
    return content !== null;
  }, [id]);
  const [focus, setFocus] = useAtom(userLibraryFocusAtom);
  const [removal, setRemoval] = reactExports.useState(null);
  const [announcement, setAnnouncement] = reactExports.useState("");
  const [over, setOver] = reactExports.useState(false);
  const [picking, setPicking] = reactExports.useState(null);
  const [inputError, setInputError] = reactExports.useState(null);
  const [query, setQuery] = reactExports.useState("");
  const [lutsOpen, setLutsOpen] = reactExports.useState(false);
  const lutsExpanded = lutsOpen || removal !== null;
  const searchRef = reactExports.useRef(null);
  const luts = useLibraryLutState(active);
  const kits = useLocalBrandKits(active);
  const membership = reactExports.useMemo(() => kitMembership(kits.data ?? []), [kits.data]);
  const importer = useLibraryImport();
  const openKit = useOpenBrandKits();
  const live = reactExports.useRef({
    active,
    importer,
    removal
  });
  live.current = {
    active,
    importer,
    removal
  };
  const requestLeave = reactExports.useCallback((proceed) => {
    const current = live.current;
    if (current.removal) {
      if (!current.removal.pending) setRemoval(null);
      return false;
    }
    if (!current.importer.isImporting()) return true;
    void current.importer.settled().then((outcomes2) => {
      if (outcomes2.every((outcome) => outcome.status !== "failed")) proceed();
    });
    return false;
  }, []);
  reactExports.useEffect(() => {
    setLeaveGuard(requestLeave);
    return () => setLeaveGuard(null);
  }, [requestLeave, setLeaveGuard]);
  reactExports.useLayoutEffect(() => {
    if (!active || !focus) return;
    const group = document.getElementById(`${id}-${focus}`);
    group?.scrollIntoView({
      block: "start"
    });
    if (focus === "lut") {
      if (!lutsExpanded) setLutsOpen(true);
      else if (focusLutList()) setFocus(null);
      return;
    }
    group?.focus({
      preventScroll: true
    });
    setFocus(null);
  }, [active, focus, focusLutList, id, lutsExpanded, setFocus]);
  const cancelRemoval = () => {
    if (live.current.removal?.pending) return;
    setRemoval(null);
    focusLutList();
  };
  const navigateToKit = () => {
    const proceed = () => openKit();
    if (requestLeave(proceed)) proceed();
  };
  const take = (sources, total) => {
    setInputError(null);
    void importer.take(sources, total).catch((cause) => setInputError(errorText(cause)));
  };
  const pick = (kind) => {
    setPicking(kind);
    void importer.pick(kind).finally(() => setPicking(null));
  };
  const openFolder = (directory) => {
    setInputError(null);
    void Promise.resolve().then(() => typeof directory === "string" ? directory : directory()).then((path) => getDesktopBridge().file.openPath(path)).then((result) => {
      if (!result.ok) setInputError(result.message);
    }).catch((cause) => setInputError(errorText(cause)));
  };
  const confirmRemoval = async () => {
    if (!removal || removal.pending) return;
    setRemoval({
      ...removal,
      error: null,
      pending: true
    });
    const name = removal.lut.name;
    try {
      const removed = await removeLibraryLut(removal.lut.path);
      setAnnouncement(removed ? i18n._(
        /*i18n*/
        {
          id: "RrWUK8",
          values: {
            name
          }
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "I5DCOS",
          values: {
            name
          }
        }
      ));
      setRemoval(null);
      focusLutList();
    } catch (cause) {
      setRemoval({
        ...removal,
        error: errorText(cause),
        pending: false
      });
      focusLutList();
    }
  };
  const needle = query.trim().toLocaleLowerCase();
  const lutRows = reactExports.useMemo(() => {
    const match = (text) => !needle || text.toLocaleLowerCase().includes(needle);
    return luts.luts.filter((lut) => match(lut.name) || match(lut.path)).map((lut) => ({
      kits: membership.forLut(lut.id),
      lut
    })).sort((a, b) => a.lut.name.localeCompare(b.lut.name));
  }, [luts.luts, membership, needle]);
  const lutCount = luts.luts.length;
  const outcomes = (kind) => importer.outcomes.filter((outcome) => outcome.kind === kind);
  const importLabel = (kind, label) => importer.progress && picking === kind ? i18n._(
    /*i18n*/
    {
      id: "6N31-G",
      values: {
        0: importer.progress.done,
        1: importer.progress.total
      }
    }
  ) : label;
  const busy = importer.importing || !!removal?.pending;
  const lutDirectory = luts.directory;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-labelledby": `${id}-title`, className: "relative flex flex-col gap-2", onDragLeave: (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOver(false);
  }, onDragOver: (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setOver(true);
  }, onDrop: (event) => {
    event.preventDefault();
    setOver(false);
    take(sourcesFromFiles(event.dataTransfer.files), event.dataTransfer.files.length);
  }, onPaste: (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const {
      files
    } = event.clipboardData;
    if (files.length > 0) take(sourcesFromFiles(files), files.length);
    else take(sourcesFromText(event.clipboardData.getData("text/plain")));
  }, children: [
    over ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-raised/80 pointer-events-none absolute -inset-2 z-20 grid place-items-center rounded-lg", children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "border-primary bg-surface-overlay text-text-primary text-ui-body rounded-lg border border-dashed px-5 py-3 font-semibold", children: i18n._(
      /*i18n*/
      {
        id: "s8H9hv"
      }
    ) }) }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-6 flex-wrap items-center gap-x-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-text-primary text-ui-body font-semibold", id: `${id}-title`, children: i18n._(
        /*i18n*/
        {
          id: "Ch3YLz"
        }
      ) }),
      importer.progress && !picking ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-tertiary text-ui-label inline-flex items-center gap-1.5", role: "status", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { "aria-hidden": true, className: "size-3 animate-spin" }),
        i18n._(
          /*i18n*/
          {
            id: "6N31-G",
            values: {
              0: importer.progress.done,
              1: importer.progress.total
            }
          }
        )
      ] }) : null
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-live": "polite", className: "sr-only", role: "status", children: announcement }),
    inputError || importer.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { children: inputError ?? importer.error }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsx(ImportReport, { className: "mx-0 mb-0", onDismiss: importer.clear, outcomes: outcomes(null) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn(ISLAND, "divide-divider divide-y"), children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(LibraryGroup, { actions: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, onClick: () => openFolder(() => getDesktopBridge().font.directory()), type: "button", children: i18n._(
          /*i18n*/
          {
            id: "PVUn_c"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: OUTLINE_BUTTON, disabled: busy, onClick: () => pick("font"), type: "button", children: importLabel("font", i18n._(
          /*i18n*/
          {
            id: "MPrVNr"
          }
        )) })
      ] }), description: i18n._(
        /*i18n*/
        {
          id: "2T3LuA"
        }
      ), id: `${id}-font`, title: i18n._(
        /*i18n*/
        {
          id: "I0oBSl"
        }
      ), children: /* @__PURE__ */ jsxRuntimeExports.jsx(ImportReport, { className: GROUP_REPORT, onDismiss: importer.clear, outcomes: outcomes("font") }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(LibraryGroup, { actions: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Popover, { onOpenChange: (next) => {
          if (!next && removal) return;
          setLutsOpen(next);
        }, open: active && lutsExpanded, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(PopoverTrigger, { asChild: true, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-controls": `${id}-lut-list`, className: cn(OUTLINE_BUTTON, "aria-expanded:bg-surface-tint gap-1.5 pr-2 tabular-nums"), disabled: removal !== null, type: "button", children: [
            !luts.loaded ? luts.error ? i18n._(
              /*i18n*/
              {
                id: "YcGLOo"
              }
            ) : i18n._(
              /*i18n*/
              {
                id: "fpCHr2"
              }
            ) : i18n._(
              /*i18n*/
              {
                id: "sMxcrf",
                values: {
                  lutCount
                }
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronDown, { "aria-hidden": true, className: cn("text-text-tertiary size-3.5 transition-transform motion-reduce:transition-none", lutsExpanded && "rotate-180") })
          ] }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(PopoverContent, { align: "end", "aria-label": i18n._(
            /*i18n*/
            {
              id: "YcGLOo"
            }
          ), className: "flex max-h-[min(22.5rem,var(--radix-popover-content-available-height))] w-[360px] flex-col overflow-hidden rounded-lg p-0", id: `${id}-lut-list`, onCloseAutoFocus: (event) => {
            if (!live.current.active) event.preventDefault();
          }, onEscapeKeyDown: (event) => {
            event.stopPropagation();
            if (removal) {
              event.preventDefault();
              if (!removal.pending) cancelRemoval();
            } else if (query) {
              event.preventDefault();
              setQuery("");
            }
          }, onInteractOutside: (event) => {
            if (removal) event.preventDefault();
          }, onOpenAutoFocus: (event) => {
            if (focus === "lut") {
              event.preventDefault();
              if (focusLutList()) setFocus(null);
            }
          }, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-0 flex-1 flex-col", children: [
            luts.luts.length >= LUT_SEARCH_MIN || query ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative m-1 mb-0", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { "aria-hidden": true, className: "text-text-tertiary pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { "aria-label": i18n._(
                /*i18n*/
                {
                  id: "uakvlt"
                }
              ), className: "border-divider-strong focus-visible:border-primary/60 focus-visible:ring-primary/50 text-ui-body md:text-ui-body rounded-control h-7 border pr-8 pl-8 shadow-none", disabled: !!removal?.pending, onChange: (event) => setQuery(event.target.value), placeholder: i18n._(
                /*i18n*/
                {
                  id: "uakvlt"
                }
              ), ref: searchRef, value: query }),
              query ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
                /*i18n*/
                {
                  id: "V8yTm6"
                }
              ), className: cn("text-text-tertiary hover:text-text-primary absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-sm", SETTINGS_FOCUS_RING), onClick: () => {
                setQuery("");
                searchRef.current?.focus();
              }, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": true, className: "size-3" }) }) : null
            ] }) : null,
            removal && !lutRows.some(({
              lut
            }) => lut.id === removal.lut.id) ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-divider border-b p-2", children: /* @__PURE__ */ jsxRuntimeExports.jsx(RemovalBar, { onCancel: cancelRemoval, onConfirm: () => void confirmRemoval(), removal }) }) : null,
            /* @__PURE__ */ jsxRuntimeExports.jsxs("ul", { className: "flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1", children: [
              !luts.loaded && !luts.error ? /* @__PURE__ */ jsxRuntimeExports.jsx("li", { className: cn(ROW, "justify-items-center"), children: /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { "aria-label": i18n._(
                /*i18n*/
                {
                  id: "fpCHr2"
                }
              ), className: "text-text-tertiary size-4 animate-spin" }) }) : null,
              lutRows.map(({
                kits: refs,
                lut
              }) => /* @__PURE__ */ jsxRuntimeExports.jsxs(reactExports.Fragment, { children: [
                /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: cn(ROW, "grid-cols-[minmax(0,1fr)_auto_auto]"), children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary text-ui-body truncate", title: lut.path, children: lut.name }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(KitLinks, { kits: refs, onOpenKit: navigateToKit }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(RowActions, { disabled: busy || removal !== null, name: lut.name, onRemove: () => {
                    if (!removal?.pending) setRemoval({
                      error: null,
                      kits: refs,
                      lut,
                      pending: false
                    });
                  }, path: lut.path })
                ] }),
                removal?.lut.id === lut.id ? /* @__PURE__ */ jsxRuntimeExports.jsx("li", { className: "py-1", children: /* @__PURE__ */ jsxRuntimeExports.jsx(RemovalBar, { onCancel: cancelRemoval, onConfirm: () => void confirmRemoval(), removal }) }) : null
              ] }, lut.id))
            ] }),
            needle && lutRows.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary text-ui-body flex flex-wrap items-center justify-center gap-2 py-4", children: [
              i18n._(
                /*i18n*/
                {
                  id: "ZWy05W",
                  values: {
                    query
                  }
                }
              ),
              /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, onClick: () => setQuery(""), type: "button", children: i18n._(
                /*i18n*/
                {
                  id: "V8yTm6"
                }
              ) })
            ] }) : null,
            lutDirectory ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-divider text-text-tertiary text-ui-label flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 border-t pr-1 pl-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: cn(QUIET_BUTTON, "-mr-2.5 ml-auto"), onClick: () => openFolder(lutDirectory), type: "button", children: i18n._(
              /*i18n*/
              {
                id: "PVUn_c"
              }
            ) }) }) : null
          ] }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: OUTLINE_BUTTON, disabled: busy, onClick: () => pick("lut"), type: "button", children: importLabel("lut", i18n._(
          /*i18n*/
          {
            id: "y1NNAs"
          }
        )) })
      ] }), description: i18n._(
        /*i18n*/
        {
          id: "dqq-pK"
        }
      ), id: `${id}-lut`, title: i18n._(
        /*i18n*/
        {
          id: "YcGLOo"
        }
      ), children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ImportReport, { className: GROUP_REPORT, onDismiss: importer.clear, outcomes: outcomes("lut") }),
        kits.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { className: "mt-2.5", children: errorText(kits.error) }) : null,
        luts.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { className: "mt-2.5", onRetry: () => void refreshLibraryLuts().catch(() => void 0), children: luts.error }) : null,
        kits.manifestErrors.map(({
          message,
          path
        }) => /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { className: "mt-2.5", detail: path, children: message }, path)),
        /* @__PURE__ */ jsxRuntimeExports.jsx(FileErrors, { errors: luts.errors })
      ] })
    ] })
  ] });
}
function FileErrors({
  errors
}) {
  useLingui();
  if (errors.length === 0) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "border-divider text-text-tertiary text-ui-label mt-2 max-h-28 overflow-y-auto border-t pt-2", role: "alert", children: errors.map(({
    message,
    path
  }) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-2", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-primary min-w-0 flex-1 break-words", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-medium", title: path, children: path }),
      " ",
      message
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, onClick: () => revealFile(path), type: "button", children: revealLabel() })
  ] }, path)) });
}
function KitLinks({
  kits,
  onOpenKit
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex min-w-0 items-center gap-1", children: [
    kits.slice(0, 2).map((kit) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: cn(QUIET_BUTTON, "bg-surface-tint h-5 min-w-0 truncate rounded-control px-2 text-ui-label"), onClick: () => onOpenKit(kit.id), title: kit.name, type: "button", children: kit.name }, kit.id)),
    kits.length > 2 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-tertiary text-ui-label", title: kits.slice(2).map((kit) => kit.name).join(", "), children: [
      "+",
      kits.length - 2
    ] }) : null
  ] });
}
function LibraryGroup({
  actions,
  children,
  description,
  id,
  title
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-labelledby": `${id}-title`, className: "focus-visible:outline-text-primary scroll-mt-4 px-4 py-2.5 first:rounded-t-[inherit] last:rounded-b-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2", id, tabIndex: -1, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-x-6 gap-y-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 basis-60", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("h4", { className: "text-text-primary text-ui-body font-medium", id: `${id}-title`, children: [
          title,
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "bg-surface-tint text-text-tertiary rounded-control text-ui-caption ml-2 inline-flex items-center gap-1 px-1.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Monitor, { className: "size-3" }),
            i18n._(
              /*i18n*/
              {
                id: "Ch3YLz"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label mt-0.5 max-w-[60ch]", children: description })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap items-center gap-1.5", children: actions })
    ] }),
    children
  ] });
}
function RemovalBar({
  onCancel,
  onConfirm,
  removal
}) {
  useLingui();
  const id = reactExports.useId();
  const name = removal.lut.name;
  const kitNames = removal.kits.map((kit) => kit.name).join(", ");
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-describedby": `${id}-body`, "aria-labelledby": `${id}-title`, className: "border-destructive/30 bg-surface-tint text-ui-body flex flex-wrap items-start gap-3 rounded-[var(--radius)] border p-2.5", role: "alertdialog", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 basis-full", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-primary font-medium", id: `${id}-title`, children: i18n._(
        /*i18n*/
        {
          id: "E8_bMq",
          values: {
            name
          }
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary break-words", id: `${id}-body`, children: [
        i18n._(
          /*i18n*/
          {
            id: "EnV5ir"
          }
        ),
        kitNames ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          " ",
          i18n._(
            /*i18n*/
            {
              id: "0votiD",
              values: {
                kitNames
              }
            }
          )
        ] }) : null
      ] }),
      removal.error ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive break-words whitespace-pre-line", role: "alert", children: removal.error }) : null
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { autoFocus: true, className: cn(QUIET_BUTTON, "ml-auto"), disabled: removal.pending, onClick: onCancel, type: "button", children: i18n._(
      /*i18n*/
      {
        id: "dEgA5A"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: cn(SOLID_BUTTON, "bg-destructive text-white"), "data-ui-action": "destructive", disabled: removal.pending, onClick: onConfirm, type: "button", children: removal.pending ? i18n._(
      /*i18n*/
      {
        id: "gXQX4x"
      }
    ) : i18n._(
      /*i18n*/
      {
        id: "cnGeoo"
      }
    ) })
  ] });
}
function RowActions({
  disabled,
  name,
  onRemove,
  path
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-tertiary flex", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": revealLabel(), className: cn(QUIET_BUTTON, "size-7 justify-center p-0"), onClick: () => revealFile(path), title: revealLabel(), type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(FolderOpen, { "aria-hidden": true, className: "size-3.5" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "nAlT0r",
        values: {
          name
        }
      }
    ), className: cn(QUIET_BUTTON, "size-7 justify-center p-0"), disabled, onClick: onRemove, title: i18n._(
      /*i18n*/
      {
        id: "nAlT0r",
        values: {
          name
        }
      }
    ), type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trash2, { "aria-hidden": true, className: "size-3.5" }) })
  ] });
}
function LibrarySettingsPanel({
  active,
  setLeaveGuard
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: SETTINGS_PAGE, children: /* @__PURE__ */ jsxRuntimeExports.jsx(UserLibrarySection, { active, setLeaveGuard }) });
}
export {
  LibrarySettingsPanel
};
