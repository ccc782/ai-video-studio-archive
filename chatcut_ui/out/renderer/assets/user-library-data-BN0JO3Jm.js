import { gq as atom, r as reactExports, i as i18n, E as getDesktopBridge, h5 as isWindowsPlatform, em as toast, b as useSetAtom } from "./index-B3mT3MQl.js";
import { jA as importManagedResources, mO as errorText, mR as FONT_EXTENSIONS, mS as LUT_EXTENSIONS, jz as sourceFromLibraryFile, m6 as libraryKindOf, jC as refreshLibraryLuts, lA as settingsStateAtom, mT as hasPendingBrandWrites, mU as settleBrandWrites } from "./app-layout-DcAoVnas.js";
const userLibraryFocusAtom = atom(null);
async function removeLibraryLut(path) {
  const removed = await getDesktopBridge().luts.remove(path);
  if (!removed) await refreshLibraryLuts();
  return removed;
}
function sourcesFromFiles(files) {
  return Promise.all(Array.from(files, (file) => sourceFromLibraryFile(file, file.name)));
}
function sourcesFromText(text) {
  return text.split(/\r?\n/).map((line) => line.trim().replace(/^"(.*)"$/, "$1")).filter((line) => /^(\/|[a-z]:[\\/])/i.test(line) && libraryKindOf(line)).map((path) => ({
    path
  }));
}
function useLibraryImport() {
  const [progress, setProgress] = reactExports.useState(null);
  const [outcomes, setOutcomes] = reactExports.useState([]);
  const [error, setError] = reactExports.useState(null);
  const tail = reactExports.useRef(Promise.resolve([]));
  const pending = reactExports.useRef(0);
  const reported = reactExports.useRef([]);
  const take = reactExports.useCallback((sources, total) => {
    if (Array.isArray(sources) && sources.length === 0) return Promise.resolve([]);
    const count = Array.isArray(sources) ? sources.length : total ?? 0;
    pending.current += 1;
    setProgress((current) => current ?? {
      done: 0,
      total: count
    });
    const next = tail.current.then(async () => {
      const results = [];
      setError(null);
      setProgress({
        done: 0,
        total: count
      });
      try {
        const prepared = await sources;
        await importManagedResources(prepared, (outcome) => {
          results.push(outcome.status === "failed" ? {
            ...outcome,
            message: errorText(new Error(outcome.message))
          } : outcome);
          setProgress({
            done: results.length,
            total: prepared.length
          });
        });
      } catch (cause) {
        results.push({
          kind: null,
          message: errorText(cause),
          name: i18n._(
            /*i18n*/
            {
              id: "l3s5ri"
            }
          ),
          status: "failed"
        });
      } finally {
        pending.current -= 1;
        if (pending.current === 0) setProgress(null);
      }
      reported.current = [...reported.current, ...results];
      setOutcomes(reported.current);
      return results;
    });
    tail.current = next;
    return next;
  }, []);
  const pick = reactExports.useCallback(async (kind) => {
    try {
      const files = await getDesktopBridge().assets.pickLocalFiles({
        filters: [kind === "font" ? {
          extensions: FONT_EXTENSIONS,
          name: i18n._(
            /*i18n*/
            {
              id: "I0oBSl"
            }
          )
        } : {
          extensions: LUT_EXTENSIONS,
          name: i18n._(
            /*i18n*/
            {
              id: "YcGLOo"
            }
          )
        }],
        multiple: true
      });
      return await take((files ?? []).map((file) => ({
        path: file.localPath
      })));
    } catch (cause) {
      setError(errorText(cause));
      return [];
    }
  }, [take]);
  return reactExports.useMemo(() => ({
    clear: () => {
      reported.current = [];
      setOutcomes([]);
      setError(null);
    },
    error,
    importing: progress !== null,
    isImporting: () => pending.current > 0,
    outcomes,
    pick,
    progress,
    settled: async () => {
      await tail.current;
      return reported.current;
    },
    take
  }), [error, outcomes, pick, progress, take]);
}
const NO_KITS = [];
function kitMembership(kits) {
  const byFamily = /* @__PURE__ */ new Map();
  const byPath = /* @__PURE__ */ new Map();
  const byLut = /* @__PURE__ */ new Map();
  const add = (map, key, ref) => {
    const list = map.get(key);
    if (!list) map.set(key, [ref]);
    else if (!list.includes(ref)) list.push(ref);
  };
  for (const kit of kits) {
    const ref = {
      id: kit.id,
      name: kit.name
    };
    const {
      fonts,
      luts
    } = kit.designSpec;
    for (const font of Array.isArray(fonts) ? fonts : []) {
      if (typeof font.family === "string") add(byFamily, font.family, ref);
      if (typeof font.sourceUrl === "string") add(byPath, font.sourceUrl, ref);
    }
    for (const lut of Array.isArray(luts) ? luts : []) add(byLut, lut.id, ref);
  }
  return {
    forFontFile: (file) => [.../* @__PURE__ */ new Set([...byPath.get(file.path) ?? NO_KITS, ...[.../* @__PURE__ */ new Set([...file.families, ...file.faces.map((face) => face.family)])].flatMap((family) => byFamily.get(family) ?? NO_KITS)])],
    forFamily: (family) => byFamily.get(family) ?? NO_KITS,
    forPath: (path) => byPath.get(path) ?? NO_KITS,
    forLut: (id) => byLut.get(id) ?? NO_KITS
  };
}
function useOpenUserLibrary() {
  const setFocus = useSetAtom(userLibraryFocusAtom);
  const setSettings = useSetAtom(settingsStateAtom);
  return reactExports.useCallback((kind) => {
    const open = () => {
      setFocus(kind);
      setSettings((current) => ({
        ...current,
        open: true,
        section: "library"
      }));
    };
    if (hasPendingBrandWrites()) void settleBrandWrites().then((ok) => ok && open());
    else open();
  }, [setFocus, setSettings]);
}
function revealFile(path) {
  void getDesktopBridge().file.revealInFolder(path).catch((cause) => toast.error(errorText(cause)));
}
function revealLabel() {
  return isWindowsPlatform() ? i18n._(
    /*i18n*/
    {
      id: "rFTdVq"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "t3gf2s"
    }
  );
}
export {
  userLibraryFocusAtom as a,
  useLibraryImport as b,
  sourcesFromText as c,
  revealFile as d,
  removeLibraryLut as e,
  kitMembership as k,
  revealLabel as r,
  sourcesFromFiles as s,
  useOpenUserLibrary as u
};
