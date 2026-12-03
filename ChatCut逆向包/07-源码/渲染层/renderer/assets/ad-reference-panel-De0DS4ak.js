import { e as useLingui, r as reactExports, j as jsxRuntimeExports, fQ as X, A as Trans, n as cn, B as Button, hg as useQueryClient, e1 as useQuery, e2 as ApiError, qi as hashKey } from "./index-B3mT3MQl.js";
import { r as referenceTagFacet, a as referenceTagGroupLabels, b as referenceColorFacetLabels, A as AD_REFERENCE_MAX_FILTER_TAGS, c as referenceTagName, d as AdReferenceFiltersSchema, s as searchAdReferences, R as ReferencePreview, f as filtersForReferenceTags, e as ReferenceTile, g as readAdReferenceFilters } from "./reference-preview-CHIaI3im.js";
import { I as Input } from "./input-ChuHWlkp.js";
import { bB as Search, k4 as useInfiniteQuery, by as Popover, bz as PopoverTrigger, c6 as SlidersHorizontal, bA as PopoverContent } from "./app-layout-DcAoVnas.js";
import { o as ChevronRight, u as useUser } from "./agent-onboarding-state-D13nu59t.js";
import { o as useFeatureAvailability } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./payment-api-C__9OIQe.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
import "./agent-presentation-BcZdD8E3.js";
const filterSections = [{
  facets: ["IND"],
  id: "category",
  label: referenceTagGroupLabels.IND
}, {
  facets: [],
  id: "duration",
  label: (
    /*i18n*/
    {
      id: "lkz6PL"
    }
  )
}, {
  facets: ["MED", "FOR"],
  id: "presentation",
  label: (
    /*i18n*/
    {
      id: "hZMi25"
    }
  )
}, {
  facets: ["PPL", "AGE", "END"],
  id: "people",
  label: (
    /*i18n*/
    {
      id: "1wdjme"
    }
  )
}, {
  facets: ["SET", "SPA", "TOD", "WEA", "ERA"],
  id: "scene",
  label: referenceTagGroupLabels.SET
}, {
  facets: ["FRM", "CAM", "CMP", "MOV", "TEC"],
  id: "shots",
  label: (
    /*i18n*/
    {
      id: "ULDQxj"
    }
  )
}, {
  facets: Object.keys(referenceColorFacetLabels),
  id: "color",
  label: (
    /*i18n*/
    {
      id: "HLuZNb"
    }
  )
}, {
  facets: ["LGT", "LTP", "LOK"],
  id: "lighting",
  label: (
    /*i18n*/
    {
      id: "xq1ezE"
    }
  )
}, {
  facets: ["THM", "PUR"],
  id: "theme",
  label: (
    /*i18n*/
    {
      id: "tVQN2v"
    }
  )
}, {
  facets: ["MOO", "ATM"],
  id: "mood",
  label: (
    /*i18n*/
    {
      id: "T3GOqr"
    }
  )
}];
const sectionByFacet = new Map(filterSections.flatMap(({
  facets,
  id
}) => facets.map((facet) => [facet, id])));
const filterFacetLabels = {
  ...referenceTagGroupLabels,
  ...referenceColorFacetLabels,
  END: (
    /*i18n*/
    {
      id: "8FVzIj"
    }
  ),
  LOK: (
    /*i18n*/
    {
      id: "UPDa2N"
    }
  ),
  MED: (
    /*i18n*/
    {
      id: "5oZqOs"
    }
  ),
  SET: (
    /*i18n*/
    {
      id: "Mwenxq"
    }
  ),
  TEC: (
    /*i18n*/
    {
      id: "f32pQ6"
    }
  )
};
const sectionHeading = "hover:bg-muted/50 focus-visible:ring-ring flex min-h-9 w-full items-center gap-2 px-2 text-left text-xs font-medium focus-visible:ring-2 focus-visible:outline-none disabled:text-text-tertiary disabled:hover:bg-transparent";
function ReferenceFilters({
  duration,
  durationActive,
  onDuration,
  onDurationChange,
  onToggleTag,
  selected,
  tags
}) {
  const {
    i18n,
    _: _t
  } = useLingui();
  const searchInput = reactExports.useRef(null);
  const [query, setQuery] = reactExports.useState("");
  const [openSections, setOpenSections] = reactExports.useState(() => /* @__PURE__ */ new Set());
  const [invalidDuration, setInvalidDuration] = reactExports.useState(false);
  const normalize = (value) => value.trim().normalize("NFKC").toLocaleLowerCase();
  const needle = normalize(query);
  const ordered = [...tags].sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.id.localeCompare(b.id));
  const tagsByFacet = /* @__PURE__ */ new Map();
  for (const tag of ordered) {
    const facet = referenceTagFacet(tag.id);
    const terms = tagsByFacet.get(facet) ?? [];
    terms.push(tag);
    tagsByFacet.set(facet, terms);
  }
  const searchRank = (tag) => {
    const names = tag.label.split(" / ").map(normalize);
    if (names.some((name) => name === needle)) return 0;
    if (names.some((name) => name.startsWith(needle))) return 1;
    return 2;
  };
  const matches = needle ? ordered.filter((tag) => normalize(tag.label).includes(needle)).sort((a, b) => searchRank(a) - searchRank(b)) : [];
  const applyDuration = () => {
    const parsed = AdReferenceFiltersSchema.safeParse(duration);
    setInvalidDuration(!parsed.success);
    if (parsed.success) onDuration(parsed.data);
  };
  const toggle = (tag) => {
    if (selected.size >= AD_REFERENCE_MAX_FILTER_TAGS && !selected.has(tag.id)) return;
    onToggleTag(tag.id);
    const sectionId = sectionByFacet.get(referenceTagFacet(tag.id));
    if (!needle || !sectionId) return;
    setQuery("");
    setOpenSections((previous) => new Set(previous).add(sectionId));
    searchInput.current?.focus();
  };
  const renderOptions = (terms, suggestions = false) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-0.5", children: terms.map((tag) => {
    const checked = selected.has(tag.id);
    const label = referenceTagName(tag.label, i18n.locale);
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: cn("hover:bg-muted/65 focus-within:ring-ring flex min-h-7 min-w-0 cursor-pointer items-center gap-2 rounded-control px-2 py-1 text-xs focus-within:ring-2", checked && "bg-surface-selected text-text-selected"), title: tag.label, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { "aria-label": label, checked, className: "accent-primary size-3.5 shrink-0", disabled: !checked && selected.size >= AD_REFERENCE_MAX_FILTER_TAGS, onChange: () => toggle(tag), type: "checkbox" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "min-w-0 break-words", children: label }),
      tag.count !== void 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { "aria-hidden": true, className: "text-text-secondary shrink-0 tabular-nums", children: [
        "(",
        tag.count.toLocaleString(i18n.locale),
        ")"
      ] }) : null,
      suggestions ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label ml-auto min-w-0 text-right", children: i18n._(filterFacetLabels[referenceTagFacet(tag.id)] ?? referenceTagGroupLabels.other) }) : null
    ] }, tag.id);
  }) });
  const section = (id, label, renderContent, count = 0, disabled = false) => {
    const isOpen = !disabled && openSections.has(id);
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "border-divider border-b last:border-b-0", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-expanded": isOpen, className: cn(sectionHeading, isOpen && "text-text-primary"), disabled, onClick: () => setOpenSections((previous) => {
        const next = new Set(previous);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }), type: "button", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronRight, { "aria-hidden": true, className: cn("size-3 shrink-0 transition-transform", isOpen && "rotate-90") }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "min-w-0 flex-1 break-words", children: label }),
        count ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "bg-primary/10 text-primary rounded-control text-ui-caption px-1.5 py-0.5 tabular-nums", children: count }) : null
      ] }),
      isOpen ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-2 ps-5 pb-2", children: renderContent() }) : null
    ] }, id);
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-background flex h-full min-h-0 flex-col", children: [
    tags.length ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-divider shrink-0 border-b px-3 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { "aria-hidden": true, className: "text-text-secondary pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { "aria-label": _t(
        /*i18n*/
        {
          id: "lnWve4"
        }
      ), autoComplete: "off", className: "border-input bg-muted/40 h-8 border pr-8 pl-8 text-xs", onChange: (event) => setQuery(event.target.value), onKeyDown: (event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && matches[0]) {
          event.preventDefault();
          toggle(matches[0]);
        }
        if (event.key === "Escape" && query) {
          event.preventDefault();
          event.stopPropagation();
          setQuery("");
        }
      }, placeholder: _t(
        /*i18n*/
        {
          id: "lnWve4"
        }
      ), ref: searchInput, value: query }),
      query ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": _t(
        /*i18n*/
        {
          id: "V8yTm6"
        }
      ), className: "text-text-secondary hover:bg-accent focus-visible:ring-ring rounded-control absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center focus-visible:ring-2", onClick: () => {
        setQuery("");
        searchInput.current?.focus();
      }, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": true, className: "size-3.5" }) }) : null
    ] }) }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-1.5", children: needle ? matches.length ? renderOptions(matches, true) : /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary px-2 py-3 text-xs", role: "status", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
    {
      id: "lk3etF"
    } }) }) : filterSections.map(({
      facets,
      id,
      label: sectionLabel
    }) => {
      if (id === "duration") return section(id, i18n._(sectionLabel), () => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-2 px-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("fieldset", { className: "grid gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("legend", { className: "sr-only", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
          {
            id: "lkz6PL"
          } }) }),
          [["durationMinSeconds", _t(
            /*i18n*/
            {
              id: "7VO0J-"
            }
          )], ["durationMaxSeconds", _t(
            /*i18n*/
            {
              id: "_ugYWR"
            }
          )]].map(([field, label]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "text-text-secondary space-y-1 text-xs", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: label }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { className: "border-input h-8 border px-2 text-xs tabular-nums", max: 86400, min: 0, onChange: (event) => {
              setInvalidDuration(false);
              onDurationChange({
                ...duration,
                [field]: event.target.value === "" ? void 0 : event.target.valueAsNumber
              });
            }, onKeyDown: (event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyDuration();
              }
            }, step: "any", type: "number", value: duration[field] ?? "" })
          ] }, field))
        ] }),
        invalidDuration ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-xs", role: "alert", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "VTX8DO"
        } }) }) : null,
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { onClick: applyDuration, size: "sm", type: "button", variant: "outline", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "KiUYAU"
        } }) })
      ] }), durationActive ? 1 : 0);
      const facetOptions = facets.map((facet) => ({
        facet,
        terms: tagsByFacet.get(facet) ?? []
      }));
      const count = facetOptions.reduce((total, {
        terms
      }) => total + terms.filter((tag) => selected.has(tag.id)).length, 0);
      return section(id, i18n._(sectionLabel), () => facets.length === 1 ? renderOptions(facetOptions[0]?.terms ?? []) : facetOptions.map(({
        facet,
        terms
      }) => /* @__PURE__ */ jsxRuntimeExports.jsxs("fieldset", { className: "min-w-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("legend", { className: "text-text-secondary text-ui-label px-2 py-1", children: i18n._(filterFacetLabels[facet] ?? referenceTagGroupLabels.other) }),
        terms.length ? renderOptions(terms) : /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary px-2 py-1 text-xs", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "mccjeu"
        } }) })
      ] }, facet)), count, !facetOptions.some(({
        terms
      }) => terms.length > 0));
    }) })
  ] });
}
const cardGrid = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-x-3 gap-y-5";
function AdReferencePanel() {
  const {
    i18n,
    _: _t
  } = useLingui();
  const {
    available: enabled
  } = useFeatureAvailability("adReferences");
  const {
    user
  } = useUser();
  const queryClient = useQueryClient();
  const [draft, setDraft] = reactExports.useState("");
  const [durationDraft, setDurationDraft] = reactExports.useState({});
  const [search, setSearch] = reactExports.useState({
    query: ""
  });
  const [filtersOpen, setFiltersOpen] = reactExports.useState(false);
  const scroll = reactExports.useRef(null);
  const [preview, setPreview] = reactExports.useState();
  const filterOptions = useQuery({
    enabled,
    queryFn: ({
      signal
    }) => readAdReferenceFilters(signal),
    queryKey: ["ad-reference-filters", user.id],
    retry: false,
    staleTime: 6e4
  });
  const resultsKey = ["ad-reference-browser", user.id, search];
  const results = useInfiniteQuery({
    enabled,
    getNextPageParam: (last) => last.nextCursor ? {
      cursor: last.nextCursor,
      libraryVersion: last.libraryVersion
    } : void 0,
    initialPageParam: null,
    queryFn: ({
      pageParam,
      signal
    }) => searchAdReferences({
      ...search,
      limit: 20,
      ...pageParam
    }, signal),
    queryKey: resultsKey,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false
  });
  if (!enabled) return null;
  const restartResults = () => {
    scroll.current?.scrollTo(0, 0);
    void queryClient.resetQueries({
      exact: true,
      queryKey: resultsKey
    });
  };
  const submit = (query, filters2, refresh = false) => {
    const next = {
      filters: filters2 && Object.values(filters2).some((value) => value !== void 0) ? filters2 : void 0,
      query: query.trim()
    };
    setPreview(void 0);
    if (hashKey([next]) !== hashKey([search])) {
      scroll.current?.scrollTo(0, 0);
      setSearch(next);
    } else if (refresh && !results.isFetching) restartResults();
  };
  const selected = /* @__PURE__ */ new Set([...search.filters?.tagIds ?? [], ...search.filters?.anyTagGroups?.flat() ?? []]);
  const toggleTag = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else if (next.size < AD_REFERENCE_MAX_FILTER_TAGS) next.add(id);
    submit(draft, {
      ...search.filters,
      ...filtersForReferenceTags(next)
    });
  };
  const min = search.filters?.durationMinSeconds;
  const max = search.filters?.durationMaxSeconds;
  const hasDuration = min !== void 0 || max !== void 0;
  const tagLabels = new Map(filterOptions.data?.tags.map((tag) => [tag.id, referenceTagName(tag.label, i18n.locale)]));
  const removeFilter = (key, label, remove) => /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-label": _t(
    /*i18n*/
    {
      id: "HND1q3",
      values: {
        label
      }
    }
  ), className: "border-divider bg-muted/55 hover:bg-accent focus-visible:ring-ring inline-flex min-h-6 max-w-full min-w-0 items-center gap-1.5 rounded-md border px-2 text-left text-xs focus-visible:ring-2", onClick: remove, type: "button", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "min-w-0 break-words", children: label }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": true, className: "text-text-secondary size-3 shrink-0" })
  ] }, key);
  const filters = filterOptions.data ? /* @__PURE__ */ jsxRuntimeExports.jsx(ReferenceFilters, { duration: durationDraft, durationActive: hasDuration, onDuration: (value) => submit(draft, {
    ...search.filters,
    durationMaxSeconds: value.durationMaxSeconds,
    durationMinSeconds: value.durationMinSeconds
  }), onDurationChange: setDurationDraft, onToggleTag: toggleTag, selected, tags: filterOptions.data.tags }) : null;
  const cards = results.data?.pages.flatMap((page) => page.results) ?? [];
  const first = results.data?.pages[0];
  const similar = first?.similarResults;
  const supplementary = cards.filter((card) => card.shotReviewRequired);
  const renderCard = (card) => /* @__PURE__ */ jsxRuntimeExports.jsx(ReferenceTile, { card, onPreview: (startSeconds) => {
    if (first) setPreview({
      card,
      libraryVersion: first.libraryVersion,
      startSeconds
    });
  } }, card.assetId);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": _t(
    /*i18n*/
    {
      id: "kAbeSj"
    }
  ), className: "@container/adref flex h-full min-h-0 flex-col", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-divider shrink-0 border-b p-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("form", { className: "flex min-w-0 gap-2", onSubmit: (event) => {
        event.preventDefault();
        setFiltersOpen(false);
        submit(draft, search.filters, true);
      }, children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { "aria-label": _t(
          /*i18n*/
          {
            id: "IgPcfZ"
          }
        ), maxLength: 1e3, onChange: (event) => setDraft(event.target.value), placeholder: _t(
          /*i18n*/
          {
            id: "s-vNl4"
          }
        ), value: draft }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { type: "submit", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "A1taO8"
        } }) }),
        filters ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "shrink-0 @min-[800px]/adref:hidden", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Popover, { onOpenChange: setFiltersOpen, open: filtersOpen, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(PopoverTrigger, { asChild: true, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { "aria-label": _t(
            /*i18n*/
            {
              id: "cSev-j"
            }
          ), type: "button", variant: "outline", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(SlidersHorizontal, { className: "size-4" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "hidden @min-[370px]/adref:inline", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "cSev-j"
            } }) })
          ] }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(PopoverContent, { align: "end", "aria-label": _t(
            /*i18n*/
            {
              id: "j-iDZ8"
            }
          ), className: "h-[min(560px,var(--radix-popover-content-available-height))] w-[min(340px,calc(100vw-32px))] overflow-hidden p-0 shadow-none", children: filters })
        ] }) }) : null
      ] }),
      filterOptions.isError ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-text-secondary mt-2 flex items-center gap-2 text-xs", role: "status", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "kzMcJm"
        } }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { onClick: () => void filterOptions.refetch(), size: "sm", variant: "ghost", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "6gRgw8"
        } }) })
      ] }) : null,
      search.filters ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-label": _t(
        /*i18n*/
        {
          id: "Yyn_dP"
        }
      ), className: "mt-2 flex max-h-20 flex-wrap items-center gap-1.5 overflow-y-auto overscroll-contain", role: "group", children: [
        [...selected].map((id) => removeFilter(id, tagLabels.get(id) ?? id, () => toggleTag(id))),
        hasDuration ? removeFilter("duration", _t(
          /*i18n*/
          {
            id: "lkz6PL"
          }
        ) + " " + (min === void 0 ? `≤${max}s` : max === void 0 ? `≥${min}s` : `${min}–${max}s`), () => {
          setDurationDraft({});
          submit(draft, {
            ...search.filters,
            durationMaxSeconds: void 0,
            durationMinSeconds: void 0
          });
        }) : null,
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "h-6 px-2 text-xs", onClick: () => {
          setDurationDraft({});
          submit(draft);
        }, size: "sm", variant: "ghost", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "u8JHrO"
        } }) })
      ] }) : null
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-0 flex-1", children: [
      filters ? /* @__PURE__ */ jsxRuntimeExports.jsx("aside", { "aria-label": _t(
        /*i18n*/
        {
          id: "j-iDZ8"
        }
      ), className: "border-divider hidden w-60 shrink-0 border-r @min-[800px]/adref:block", children: filters }) : null,
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-0 min-w-0 flex-1 flex-col", children: [
        first && (cards.length > 0 || results.hasNextPage) ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { "aria-live": "polite", className: "border-divider text-text-secondary shrink-0 border-b px-3 py-2 text-xs tabular-nums", children: search.query ? /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "s5Sido",
          values: {
            0: cards.length,
            1: first.candidateCount
          }
        } }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
        {
          id: "w0vaV2",
          values: {
            0: cards.length,
            1: first.candidateCount
          }
        } }) }) : null,
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-busy": results.isFetching, className: "min-h-0 flex-1 overflow-y-auto overscroll-contain p-3", ref: scroll, children: [
          results.isPending ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
          {
            id: "xjwhSY"
          } }) }) : null,
          results.error && !results.isFetchNextPageError ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-2", role: "alert", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-ui-body", children: results.error.message }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { onClick: restartResults, variant: "outline", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "6gRgw8"
            } }) })
          ] }) : null,
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cardGrid, children: cards.filter((card) => !card.shotReviewRequired).map(renderCard) }),
          supplementary.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": _t(
            /*i18n*/
            {
              id: "UjkgHY"
            }
          ), className: "border-divider mt-4 space-y-2 border-t pt-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-xs", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "UjkgHY"
            } }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cardGrid, children: supplementary.map(renderCard) })
          ] }) : null,
          similar !== void 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body mb-4", role: "status", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "oYeq9N"
            } }) }),
            similar.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": _t(
              /*i18n*/
              {
                id: "jCC4Gd"
              }
            ), className: "space-y-2", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-text-primary text-ui-body font-medium", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
              {
                id: "jCC4Gd"
              } }) }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cardGrid, children: similar.map(renderCard) })
            ] }) : null
          ] }) : null,
          first && similar === void 0 && !cards.length && !results.isFetching ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
          {
            id: "Ipny97"
          } }) }) : null,
          cards.length > 0 || results.hasNextPage ? /* @__PURE__ */ jsxRuntimeExports.jsxs("footer", { className: "flex flex-col items-center gap-2 pt-6 pb-3", children: [
            results.isFetchNextPageError ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive max-w-full text-center text-xs break-words", role: "alert", children: results.error?.message }) : null,
            results.hasNextPage ? /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "w-full max-w-56", disabled: results.isFetching, onClick: () => {
              if (results.error instanceof ApiError && results.error.status === 409) {
                restartResults();
              } else void results.fetchNextPage();
            }, children: results.isFetchingNextPage ? /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "Pwqkdw"
            } }) : results.isFetchNextPageError ? /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "6gRgw8"
            } }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
            {
              id: "yQ2kGp"
            } }) }) : /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-9 w-full max-w-72 items-center gap-3", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "border-divider flex-1 border-t" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-primary text-ui-body text-center font-semibold", role: "status", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
              {
                id: "MIeXGx"
              } }) }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "border-divider flex-1 border-t" })
            ] })
          ] }) : null
        ] })
      ] })
    ] }),
    preview ? /* @__PURE__ */ jsxRuntimeExports.jsx(ReferencePreview, { card: preview.card, libraryVersion: preview.libraryVersion, onClose: () => setPreview(void 0), onTag: filterOptions.data && selected.size < AD_REFERENCE_MAX_FILTER_TAGS ? (id) => {
      if (selected.has(id)) setPreview(void 0);
      else toggleTag(id);
    } : void 0, startSeconds: preview.startSeconds }) : null
  ] });
}
export {
  AdReferencePanel
};
