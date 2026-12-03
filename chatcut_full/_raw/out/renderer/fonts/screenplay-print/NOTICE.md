# Screenplay print fonts

Courier Prime is copyright 2015 The Courier Prime Project Authors, released
under SIL Open Font License 1.1. Noto Serif CJK is copyright Adobe and Google,
released under SIL Open Font License 1.1. Full licenses are in this folder.
Inter is copyright The Inter Project Authors, released under the same license;
its unmodified upstream license is in `Inter-OFL.txt`.

The four Courier Prime faces come from Google Fonts commit
`7085eb89a950e85db5b166b7a58d414544b4140c`. The two Simplified Chinese Noto Serif
CJK faces come from Noto CJK tag Serif2.003, commit
`9b0f1436e455d902de067a2501422e5dc71ad16b`. The full regional SC fonts also
include kana, hangul and traditional Chinese glyphs; regional variants are
not inferred from the app's UI language.

The four full Inter faces come from Google Fonts commit
`0b58fb370093f9a9f4ff785d94405710b79de67c`, version
`4.001;git-66647c0bb` (Inter source commit
`66647c0bbbe41a850d79d9c76fb13add3378940f`). Their advances, side bearings, and
vertical metrics match the ordinary editor's `@fontsource-variable/inter`
5.2.8 across all seven Latin, Greek, Cyrillic, and Vietnamese subsets.
Static instances pin `opsz=14` and `wght=400` or `700`; italic faces use the
actual upstream italic font. No synthetic slant or subsetting is applied.
Static face names are updated while copyright and OpenType tables are retained.

The Courier and Noto fonts are converted to WOFF2 with fonttools[woff] 4.60.1 without
changing glyphs, names or advances. `metrics.json` records exact source URLs,
SHA-256 hashes before and after conversion, and lossless range-compressed
cmap/hmtx tables read from those same binaries. Regenerate with
`apps/desktop/scripts/generate-screenplay-fonts.py`. The generator checks the
bundled WOFF2 metrics against the original fonts.

Inter output also pins Brotli 1.2.0 and preserves upstream timestamps for
reproducible WOFF2 bytes. Regenerate only Inter, retaining the exact existing
Courier/Noto files and table entries, from the repository root:

```sh
uv run --no-project --with 'fonttools[woff]==4.60.1' --with 'brotli==1.2.0' python apps/desktop/scripts/generate-screenplay-fonts.py --inter-only
```

Inter uses 2048 units/em, with hhea ascent/descent/line gap of 1984/-494/0.
Upright faces map 2849 Unicode codepoints; italic faces map 2813. Raw cmap/hmtx
ranges stay exact. Each Inter entry's `zeroAdvanceMarks` lists only glyphs
whose nonzero raw advances HarfBuzz's default shaper zeroes by GDEF mark class
3 (currently U+0323). This is font data, not a blanket Unicode-mark rule.
Typographic features `kern`, `liga`, `clig`, and `calt` must be disabled for
the paper engine's advance sums. Default `ccmp` substitutions for enclosing
circle/square characters remain a shaping boundary requiring explicit handling;
font coverage alone does not guarantee deterministic multi-glyph shaping.

Chinese scripts reuse HarmonyOS Sans SC Regular and Bold, which Desktop
already ships for captions under `apps/desktop/public/fonts/harmonyos-sans/`.
They are copyright 2021 Huawei Device Co., Ltd., under the HarmonyOS Sans
Fonts License Agreement, not the OFL. Their files are not copied here:
`metrics.json` names each one's `repositoryFile`, and the screenplay font build
serves and emits those exact bytes beside the print fonts after checking them
against the recorded SHA-256. The faces use their own hhea line box (928/-244/0
at 1000 units/em) and cover 29063 codepoints, including all of GB2312 and GBK;
characters they lack fall back to Noto Serif CJK SC.

The full copyright notice and agreement are retained beside the source faces in
`apps/desktop/public/fonts/harmonyos-sans/LICENSE.txt`, from the SC directory in
Huawei's official [HarmonyOS Sans archive](https://developer.huawei.com/images/download/general/HarmonyOS-Sans.zip).
Only text whitespace and the archive file's trailing NUL padding are normalized.
The build emits the same agreement as `HarmonyOS-Sans-LICENSE.txt` beside the
offline print faces. Desktop's About dialog displays the use notice, copyright
and full agreement without a network request. This does not resolve whether
the agreement permits embedding a subset in exported PDFs, which remains an
explicit prerequisite before release.

Re-measure the faces, keeping every other face and entry unchanged, with:

```sh
uv run --no-project --with 'fonttools[woff]==4.60.1' --with 'brotli==1.2.0' python apps/desktop/scripts/generate-screenplay-fonts.py --chinese-only
```

These are physical font metrics, not estimates based on a monospace cell.
Courier Prime's advance is 1228/2048 em (7.1953125 pt at 12 pt); Han glyphs
are 1000/1000 em (12 pt). Arbitrary fonts, uncovered glyphs, and complex-script
shaping require their own supported metrics; no system fallback is claimed
as deterministic print layout.
