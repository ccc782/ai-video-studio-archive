# MLT Film Damage

Color's Flicker and Film Damage pass adapts MLT's dust, lines and oldfilm filters as exposed by KDE Kdenlive. Marco Gittler authored the filters; the random generator is Meltytech's 2022 `common.c`. The C headers and MLT repository `COPYING` license this code under LGPL-2.1-or-later. Historical YAML metadata says GPL; the explicit C headers and repository license are retained here. `COPYING.LGPL-2.1` is copied unchanged.

The source paths are `src/modules/oldfilm/filter_dust.c`, `filter_lines.c`, `filter_oldfilm.c`, and `common.c` in [MLT](https://github.com/mltframework/mlt/tree/master/src/modules/oldfilm). Film's native shader uses five compact procedural masks in place of MLT's SVG sprites while retaining the source placement, aspect ratios, mirroring and light/dark variation.

The flat properties retain KDE's source names, ranges and defaults: `maxdiameter` 2 (0–100%, diameter relative to picture width); `maxcount` 10 (0–400); `line_width` 2 (0–100 pixels at the 1920-pixel reference width); `num` 5 (0–100); `darker`/`lighter` 40 (0–100); `brightnessdelta_up` 20 and `brightnessdelta_down` 30 (0–100 Y code values); `brightnessdelta_every` 70 (0–100% affected frames). A new integer `seed` 0 (0–10000) chooses the stable random pattern. Dust count retains the source's exclusive `random % maxcount` maximum; width zero, count zero and flicker frequency zero disable their stages. All stages disabled returns the original texture.

## Source math and format adaptation

The stages execute flicker, scratches, then dust. Scratch profiles use the source's triangular falloff, black/white/green types, random vertical bounds, cumulative within-frame brightness variation and clipping. Dust retains five aspect ratios, random mask choice and positions, mirroring, upside-down choice and alpha overlay. Flicker retains random up/down code-value deltas and the source's `random % 100 <= frequency` inclusion rule for positive frequency. Frequency zero is explicitly off.

MLT processes 8-bit YUV422. Film's native artifacts pass processes premultiplied encoded sRGB. The shader applies limited-range luma/chroma deltas to straight RGB, then restores the unchanged input alpha. This keeps transparent pixels transparent and does not create opaque dirt over transparent image edges. It avoids adding a whole-image YUV roundtrip or chroma subsampling to unaffected pixels. The adaptation uses a BT.601 luma/chroma interpretation of the legacy damage math; it is not byte-for-byte parity with every MLT profile's YUV converter. Differences from the original C implementation include 8-bit truncation.

The native pass operates after Color's Creative LUT in encoded sRGB. HDR pipeline retention is not claimed. The oldfilm motion and uneven-development stages are omitted. The supplied oldfilm source's uneven-cycle lookup truncates normalized progress and its legacy row loop has boundary/ordering defects. Grain remains in Color. No Resolve algorithm parity is claimed.

## Deterministic frame adaptation

The unchanged MLT multiply-with-carry RNG and source draw ordering replace process-global libc `srand/rand`. MLT's scratch anchors and types previously depended on the first frame requested, and its persistent drift accumulated in render request order. Flux seeds a canonical frame-zero anchor/type and reconstructs the source's ±5-pixel drift for each effect-relative integer frame. Changing seed resets only derived caches.

The RNG phase repeats every 10000 frames, matching the size of the source's normalized-progress seed domain. Each scratch lazily caches a prefix of those 10000 drift steps; complete cycles use the cached exact sum. A seek therefore performs at most 10000 steps per scratch, independent of clip length. At most 100 arrays of 10001 int32 entries are kept (4000400 bytes). This bounds both work and memory and does not add history to project data. Particle placement and widths use a 1920-pixel reference raster with the current input aspect ratio, making preview scaling proportional. Dust/flicker randomness uses the same frame phase. These changes are intentional adaptations, separate from the retained visible filter math and defaults.

## Existing glow and softening

`builtin:effect-frei0r-glow` is Richard Spindler's blurred screen glow; `builtin:effect-frei0r-softglow` is Janne Liljeblad's GIMP-derived sigmoid highlight glow with screen/overlay/add. Their IDs, algorithms and parameters are reused unchanged. Existing Frei0r IIR/square blur and `builtin:effect-gaussian-blur` provide softening. Color's damage stage does not duplicate these algorithms or add a bloom alias.
