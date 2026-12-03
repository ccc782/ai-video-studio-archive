import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const BUNDLED_FILM_LUTS = [
  {
    id: "clean-contrast",
    name: "Clean Contrast",
    author: "Danny Gevirtz",
    filename: "DG - Clean.cube",
    sha256: "b34c218168767c6a8b708735fdf750eebaa646a7fee08704780b7a529fd621a7",
    sourceUrl: "https://danny-gevirtz.sellfy.store/p/creative-filmmaking-luts/",
    usage: "look"
  },
  {
    id: "faded-film",
    name: "Faded Film",
    author: "Danny Gevirtz",
    filename: "DG - Vintage.cube",
    sha256: "1c76f9ee687382c5a00363effcaeaed318df650ee45a350cc15f9dfd42ccadb7",
    sourceUrl: "https://danny-gevirtz.sellfy.store/p/creative-filmmaking-luts/",
    usage: "look"
  },
  {
    id: "golden-warmth",
    name: "Golden Warmth",
    author: "Danny Gevirtz",
    filename: "DG - WarmNostalgia.cube",
    sha256: "f4e3bf02e5b864ef1a975e364ff360715191de07b3a0f1f8b588f6c13293ac3e",
    sourceUrl: "https://danny-gevirtz.sellfy.store/p/creative-filmmaking-luts/",
    usage: "look"
  },
  {
    id: "moody-teal",
    name: "Moody Teal",
    author: "Daniel Schiffer",
    filename: "SF-MOODY-STD.cube",
    sha256: "69e1523cae3c0e1d338b8199a2fa00bdd8647f01c74f406407f172e68a14fc84",
    sourceUrl: "https://www.danielschiffer.com/",
    usage: "look"
  },
  {
    id: "deep-greens",
    name: "Deep Greens",
    author: "Daniel Schiffer",
    filename: "SF-GREENS-STD.cube",
    sha256: "dd7aa15de0d770dac7c11300640d7759076b6462d952962796c80428cc934d6b",
    sourceUrl: "https://www.danielschiffer.com/",
    usage: "look"
  },
  {
    id: "cool-blue",
    name: "Cool Blue",
    author: "Kdenlive",
    filename: "BLUE_TINT.cube",
    sha256: "025c8cf7d0a995bfe2255cb14c6fb2f0261042015ee813a7396c630f587e5e2d",
    sourceUrl: "https://invent.kde.org/multimedia/kdenlive/-/blob/master/data/luts/BLUE_TINT.cube",
    usage: "look"
  },
  {
    id: "nikon-nlog",
    name: "Nikon N-Log / BT.2020",
    author: "Nikon",
    filename: "N-Log_BT2020_to_REC709_BT1886_size_33.cube",
    sha256: "e898acc5c7d00b145ff64d28ada99fec3aa9c3e321fc9cbfcc1dfdc83de356d5",
    sourceUrl: "https://downloadcenter.nikonimglib.com/en/download/sw/258.html",
    usage: "input"
  },
  {
    id: "fujifilm-flog-wdr",
    name: "Fujifilm F-Log · WDR",
    author: "FUJIFILM",
    filename: "XH2S_FLog_FGamut_to_WDR_BT.709_33grid_V.1.00.cube",
    sha256: "6c0e327c2ba055e6ca539717c85b509aca91a14a6aa86b092474ed567d3873cf",
    sourceUrl: "https://www.fujifilm-x.com/global/support/download/lut/",
    usage: "input",
    download: {
      archivePath: "x-h2s-3d-lut-v100/F-Log/XH2S_FLog_FGamut_to_WDR_BT.709_33grid_V.1.00.cube",
      url: "https://dl.fujifilm-x.com/lut/x-h2s-3d-lut-v100.zip"
    }
  },
  {
    id: "fujifilm-flog2-wdr",
    name: "Fujifilm F-Log2 · WDR",
    author: "FUJIFILM",
    filename: "XH2S_FLog2_FGamut_to_WDR_BT.709_33grid_V.1.00.cube",
    sha256: "8658133b586630c47c0cd20a885a6d473e2537e7fa29987a70b716638055aa4c",
    sourceUrl: "https://www.fujifilm-x.com/global/support/download/lut/",
    usage: "input",
    download: {
      archivePath: "x-h2s-3d-lut-v100/F-Log2/XH2S_FLog2_FGamut_to_WDR_BT.709_33grid_V.1.00.cube",
      url: "https://dl.fujifilm-x.com/lut/x-h2s-3d-lut-v100.zip"
    }
  },
  {
    id: "fujifilm-flog2c-wdr",
    name: "Fujifilm F-Log2 C · WDR",
    author: "FUJIFILM",
    filename: "XH2S_FLog2C_FGamutC_to_WDR_BT.709_33grid_V.1.00.cube",
    sha256: "3c1bf2e58e2e06917bf66123bc404e987f5a248d92aa9e60c21d1cb8646c737d",
    sourceUrl: "https://www.fujifilm-x.com/global/support/download/lut/",
    usage: "input",
    download: {
      archivePath: "x-h2s-3d-lut-v100/F-Log2C/XH2S_FLog2C_FGamutC_to_WDR_BT.709_33grid_V.1.00.cube",
      url: "https://dl.fujifilm-x.com/lut/x-h2s-3d-lut-v100.zip"
    }
  }
];
const READ_BUNDLED_FILM_LUT_CHANNEL = "chatcut:film-luts:read-bundled";
const names = new Map(
  BUNDLED_FILM_LUTS.map((entry) => [entry.sha256, entry.name])
);
function namedFilmLut(lut) {
  const name = names.get(lut.id.toLowerCase());
  return name ? { ...lut, name } : lut;
}
function filmLutResourceDirectory(appPath, resourcesPath) {
  return resolve(resourcesPath ?? join(appPath, "resources"), "film-looks");
}
async function availableFilmLuts(imported, directories) {
  const files = /* @__PURE__ */ new Map();
  for (const lut of imported) {
    const id = lut.id.toLowerCase();
    if (!files.has(id)) files.set(id, namedFilmLut({ ...lut, id }));
  }
  const bundled = await Promise.all(
    BUNDLED_FILM_LUTS.map(async (entry) => {
      if (files.has(entry.sha256)) return null;
      const directory = entry.download ? directories.downloaded : directories.bundled;
      if (!directory) return null;
      const path = resolve(directory, entry.filename);
      let bytes;
      try {
        bytes = await readFile(path);
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
      if (createHash("sha256").update(bytes).digest("hex") !== entry.sha256)
        return null;
      return { id: entry.sha256, name: entry.name, path };
    })
  );
  for (const lut of bundled) if (lut) files.set(lut.id, lut);
  return [...files.values()];
}
async function ensureLibraryLut(id, library) {
  if ((await library.installed()).some((lut) => lut.id === id)) return true;
  const original = (await library.available()).find((lut) => lut.id === id);
  if (!original) return false;
  return (await library.add(original.path)).id === id;
}
export {
  BUNDLED_FILM_LUTS as B,
  READ_BUNDLED_FILM_LUT_CHANNEL as R,
  availableFilmLuts as a,
  ensureLibraryLut as e,
  filmLutResourceDirectory as f,
  namedFilmLut as n
};
