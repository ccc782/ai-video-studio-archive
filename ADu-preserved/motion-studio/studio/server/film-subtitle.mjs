// @ts-check
/**
 * Subtitle styles: one table, one function, every place that draws them.
 *
 * Subtitles are drawn by Studio, never by the film: the editor lays them over the picture (SubtitleOverlay), and an
 * export burns them in or writes them as SRT / WebVTT / a transcript. Each of those builds its CSS here
 * (`filmSubtitleCss`, `filmSubtitleFrameHtml`), so what the person sees while editing is what the export draws. The
 * only legitimate difference is the unit of the font size (the editor follows the window with `cqmin`; an export draws
 * at the frame's pixels), so that one value is passed in.
 *
 * Everything that follows the frame is stored as a fraction or in `em`, never in px: the same style is used on a small
 * preview and on a 4K export.
 *
 * Plain JavaScript with no dependencies: the editor (studio/ui) imports it as it is, and so does the server's export.
 */

/* ── style ───────────────────────────────────────────────────────────────── */

/**
 * The typeface. `sizePct` is a percentage of the frame's SHORT edge (measuring by height would turn a vertical film's
 * subtitles into headlines); everything else follows the font size in `em`.
 * @typedef {{ family: string, sizePct: number, weight: number, italic: boolean, letterSpacingEm: number, lineHeight: number, upper: boolean }} FilmSubtitleFont
 */
/**
 * A real stroke (`-webkit-text-stroke` + `paint-order: stroke fill`), not eight text-shadows: those show jagged lobes on
 * a thick stroke and would take the text-shadow the drop shadow needs.
 * @typedef {{ widthEm: number, color: string }} FilmSubtitleStroke
 */
/** @typedef {{ dxEm: number, dyEm: number, blurEm: number, color: string }} FilmSubtitleShadow */
/**
 * A box behind the text. Color (`#rrggbb`) and opacity are separate: they are two controls, and dragging the opacity
 * must not rewrite the color.
 * @typedef {{ color: string, opacity: number, radiusEm: number, padXEm: number, padYEm: number }} FilmSubtitleBox
 */
/** @typedef {'left' | 'center' | 'right'} FilmSubtitleAlign */
/**
 * Word highlight (karaoke): the word being said gets a color (`color`), a box behind it (`box`), or a color and a
 * little growth (`pop`). Word times come from the cue's `words` when it has them, else each word gets a share of the
 * line's time by its length (a voice speaks at an even pace).
 * ADuDir (EP41 R5): `fill` colors every word said so far as well, so the color advances through the line word by word
 * (the sung-along look of talking-head films); the words still to come keep the line's fill.
 * @typedef {'color' | 'box' | 'pop' | 'fill'} FilmSubtitleKaraokeMode
 * @typedef {{ mode: FilmSubtitleKaraokeMode, color: string }} FilmSubtitleKaraoke
 */
/**
 * ADuDir (EP41 R5): the translation line of a bilingual pair, set apart from the original it follows: its size as a
 * share of the original's (`sizeRatio`), its weight and its color (null: the original's). The stroke, the glow and the
 * tracking are in `em`, so they follow the smaller size. Without it the two lines look alike.
 * `strokeWidthEm` (EP41 S3): its own outline, in its own em (null: the original's ratio). A thin Latin face at a smaller size
 * reads hollow on a light picture under the original's outline.
 * @typedef {{ sizeRatio: number, weight: number | null, fill: string | null, strokeWidthEm: number | null }} FilmSubtitleSecondary
 */
/**
 * How a project's subtitles look and where they sit. The person's look, kept with the project but not in composition.html
 * (studio/server/captions.mjs: `.adudir-motion/subtitles.json`): an agent rewriting the film never touches it.
 *
 * `pos` is a fraction of the frame (0..1): where the line nearest the frame's edge sits. It is dragged on the picture;
 * no top/bottom presets, since what a subtitle has to stay clear of differs in every film.
 * `language`: the language shown (null = the voices' own); each cue carries its translations (`alt`) and this picks
 * one. `bilingual`: the original on one line and the translation under it.
 * ADuDir: `voices` (optional, from a style template): a color for each speaker by name, `*` for anyone else. With it
 * the lines are told apart by color and no name is printed before them (filmSubtitleVoices, filmSubtitleCueLook).
 * ADuDir (EP41 R5): `secondary`, the translation line's own size, weight and color (FilmSubtitleSecondary).
 * ADuDir (EP41 report): `lineCells` (optional, 8–24): the longest subtitle in a line with Chinese, in cells (a full-width
 * character 1, anything else ½), where the line is cut (subtitle-segments.mjs); without it 16, a phone's width.
 * `fonts` (optional): a typeface for a language, by its code (`{ zh: 'PingFang SC', en: 'Geist' }`): what that
 * language's letters are set in, on either line and in a line mixing both (Latin typefaces come first, as in Chinese
 * typesetting: a Chinese face carries Latin letters of its own, a Latin face no Chinese ones). A family the project's
 * pages declare with @font-face is drawn from the project's file (filmSubtitleFaceCss).
 * @typedef {{
 *   on: boolean,
 *   pos: { x: number, y: number },
 *   maxWidthPct: number,
 *   lineCells?: number,
 *   align: FilmSubtitleAlign,
 *   font: FilmSubtitleFont,
 *   fill: string,
 *   stroke: FilmSubtitleStroke | null,
 *   shadow: FilmSubtitleShadow | null,
 *   box: FilmSubtitleBox | null,
 *   karaoke: FilmSubtitleKaraoke | null,
 *   language: string | null,
 *   bilingual: boolean,
 *   secondary: FilmSubtitleSecondary | null,
 *   fonts?: Readonly<Record<string, string>>,
 *   voices?: Readonly<Record<string, string>>,
 * }} FilmSubtitleStyle
 */

/** @type {readonly FilmSubtitleKaraokeMode[]} */
export const FILM_SUBTITLE_KARAOKE_MODES = ['color', 'box', 'pop', 'fill'];
/** @type {FilmSubtitleKaraoke} */
export const FILM_SUBTITLE_KARAOKE_DEFAULT = { mode: 'box', color: '#ffd400' };

/**
 * The languages subtitles can be translated into, named in their own language so whoever picks one recognizes it.
 * @type {ReadonlyArray<{ code: string, english: string, native: string }>}
 */
export const FILM_SUBTITLE_LANGUAGES = [
  { code: 'en', english: 'English', native: 'English' },
  { code: 'zh', english: 'Simplified Chinese', native: '简体中文' },
  { code: 'zh-TW', english: 'Traditional Chinese', native: '繁體中文' },
  { code: 'ja', english: 'Japanese', native: '日本語' },
  { code: 'ko', english: 'Korean', native: '한국어' },
  { code: 'es', english: 'Spanish', native: 'Español' },
  { code: 'fr', english: 'French', native: 'Français' },
  { code: 'de', english: 'German', native: 'Deutsch' },
  { code: 'pt', english: 'Portuguese', native: 'Português' },
  { code: 'ru', english: 'Russian', native: 'Русский' },
  { code: 'ar', english: 'Arabic', native: 'العربية' },
  { code: 'hi', english: 'Hindi', native: 'हिन्दी' },
  { code: 'id', english: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'vi', english: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'th', english: 'Thai', native: 'ไทย' },
  { code: 'it', english: 'Italian', native: 'Italiano' },
];

/**
 * Which of FILM_SUBTITLE_LANGUAGES a text is in, by script: enough to name the original ("Original · Chinese") and to
 * skip translating a voice into its own language. Latin-script languages cannot be told apart this way: null.
 * @param {string} text @returns {string | null}
 */
export function filmSubtitleLanguageOf(text) {
  const sample = text.slice(0, 4000);
  const count = (/** @type {RegExp} */ re) => (sample.match(re) ?? []).length;
  const kana = count(/[\u3040-\u30ff]/g);
  const hangul = count(/[\uac00-\ud7af]/g);
  const han = count(/[\u4e00-\u9fff]/g);
  /** @type {Array<[string, number]>} */
  const scripts = [
    ['ja', kana * 3 + (kana ? han : 0)], ['ko', hangul], ['zh', kana ? 0 : han],
    ['th', count(/[\u0e00-\u0e7f]/g)], ['ar', count(/[\u0600-\u06ff]/g)],
    ['hi', count(/[\u0900-\u097f]/g)], ['ru', count(/[\u0400-\u04ff]/g)],
  ];
  const [best, n] = scripts.reduce((a, b) => (b[1] > a[1] ? b : a));
  return n >= 2 ? best : null;
}

/**
 * The same language for subtitles: Simplified and Traditional Chinese are different targets, everything else by its
 * base code.
 * @param {string | null | undefined} a @param {string | null | undefined} b
 */
export function sameFilmSubtitleLanguage(a, b) {
  return !!a && !!b && (a === b || (a.split('-')[0] === b.split('-')[0] && a.split('-')[0] !== 'zh'));
}

/** @param {unknown} code @returns {code is string} */
export const isFilmSubtitleLanguage = (code) =>
  typeof code === 'string' && FILM_SUBTITLE_LANGUAGES.some((item) => item.code === code);

/**
 * The typeface when none is chosen: a system stack, not one font, since subtitles have to set Chinese, Japanese,
 * Korean and Latin alike, and this stack lands on each platform's own sans for each.
 */
export const FILM_SUBTITLE_FONT_STACK =
  'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Hiragino Sans GB",'
  + ' "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';

/** The widest a subtitle block gets, as a percentage of the frame (default). 100 = edge to edge. */
export const FILM_SUBTITLE_MAX_W_PCT = 100;

/**
 * Font size as a percentage of the frame's short edge. The three sizes are only ticks on the slider now (and the
 * decoding of an older `size` field); the size itself is continuous.
 * @typedef {'sm' | 'md' | 'lg'} FilmSubtitleSize
 * @type {Record<FilmSubtitleSize, number>}
 */
export const FILM_SUBTITLE_SIZE_PCT = { sm: 3.2, md: 4.0, lg: 5.2 };

/** The size slider's ends: smaller cannot be read on a feed thumbnail, larger leaves a few words per line. */
export const FILM_SUBTITLE_SIZE_PCT_MIN = 2;
export const FILM_SUBTITLE_SIZE_PCT_MAX = 10;

/* ── looks ───────────────────────────────────────────────────────────────── */

/**
 * A ready-made look, like a character style: picking one sets the whole set, and every value can still be changed
 * after. They stay because the combinations that read well are few; built from scratch, subtitles tend to sink into
 * the picture.
 * @typedef {'outline' | 'bar' | 'bold' | 'yellow' | 'clean' | 'crisp'} FilmSubtitleLookId
 * @typedef {Pick<FilmSubtitleStyle, 'font' | 'fill' | 'stroke' | 'shadow' | 'box'>} FilmSubtitleLook
 */

/** @type {readonly FilmSubtitleLookId[]} */
export const FILM_SUBTITLE_LOOK_IDS = ['outline', 'bar', 'bold', 'yellow', 'clean', 'crisp'];

/** @param {Partial<FilmSubtitleFont>} [over] @returns {FilmSubtitleFont} */
function font(over = {}) {
  return {
    family: FILM_SUBTITLE_FONT_STACK,
    sizePct: FILM_SUBTITLE_SIZE_PCT.md,
    weight: 500,
    italic: false,
    /* set tight, Chinese subtitles look like UI labels: a little tracking and leading make them read as a line of text */
    letterSpacingEm: 0.04,
    lineHeight: 1.45,
    upper: false,
    ...over,
  };
}

/**
 * Each look's values. Only how it looks: never the position or the switch (a new look must not undo a drag).
 * @type {Record<FilmSubtitleLookId, FilmSubtitleLook>}
 */
export const FILM_SUBTITLE_LOOKS = {
  /* the default is an outline, not a box: a box covers the picture, and subtitles sit in the lower third where there
     often is something; an outline reads on any background and hides almost nothing */
  outline: {
    font: font(),
    fill: '#ffffff',
    /* the stroke keeps the letters on light or busy backgrounds; the glow is what lifts them off the picture */
    stroke: { widthEm: 0.055, color: 'rgba(0,0,0,0.84)' },
    shadow: { dxEm: 0, dyEm: 0.05, blurEm: 0.22, color: 'rgba(0,0,0,0.72)' },
    box: null,
  },
  bar: {
    font: font(),
    fill: '#ffffff',
    stroke: null,
    shadow: null,
    box: { color: '#000000', opacity: 0.62, radiusEm: 0.08, padXEm: 0.4, padYEm: 0.12 },
  },
  /* the heavy social-media outline: muted feeds need words that read at thumbnail size */
  bold: {
    font: font({ weight: 800, letterSpacingEm: 0.01 }),
    fill: '#ffffff',
    stroke: { widthEm: 0.08, color: '#000000' },
    shadow: { dxEm: 0, dyEm: 0.03, blurEm: 0.08, color: 'rgba(0,0,0,0.6)' },
    box: null,
  },
  yellow: {
    font: font({ weight: 700 }),
    fill: '#ffe14d',
    stroke: { widthEm: 0.075, color: '#000000' },
    shadow: { dxEm: 0, dyEm: 0.03, blurEm: 0.08, color: 'rgba(0,0,0,0.6)' },
    box: null,
  },
  clean: {
    font: font(),
    fill: '#ffffff',
    stroke: null,
    shadow: { dxEm: 0, dyEm: 0.04, blurEm: 0.2, color: 'rgba(0,0,0,0.62)' },
    box: null,
  },
  /* ADuDir (EP41 R5): white with a dark outline and nothing else: no glow, no box. What a talking-head film with
     word-by-word color asks for: the highlight is the one thing that moves, and the outline alone keeps the words on
     any picture (a glow muddies the highlighted word's color) */
  crisp: {
    font: font({ weight: 700 }),
    fill: '#ffffff',
    stroke: { widthEm: 0.09, color: 'rgba(10,10,14,0.92)' },
    shadow: null,
    box: null,
  },
};

/**
 * Where the default position sits (y): one line at the default size ends about 3% above the bottom edge, where players
 * put subtitles, and two lines still fit. The overlay's snap lines use this value; do not copy it.
 */
export const FILM_SUBTITLE_HOME_Y = 0.94;

/** @type {FilmSubtitleStyle} */
export const FILM_SUBTITLE_DEFAULT = {
  on: true,
  pos: { x: 0.5, y: FILM_SUBTITLE_HOME_Y },
  maxWidthPct: FILM_SUBTITLE_MAX_W_PCT,
  align: 'center',
  ...FILM_SUBTITLE_LOOKS.outline,
  karaoke: null,
  language: null,
  bilingual: false,
  secondary: null,
};

/**
 * The default position on a vertical frame: Shorts / Reels / TikTok put their own title, avatar and buttons over the
 * bottom fifth, right on the landscape baseline.
 */
export const FILM_SUBTITLE_PORTRAIT_Y = 0.72;

/**
 * The style as used on this frame: never moved (still at the default spot) on a vertical frame → the vertical default
 * spot. A moved one is the person's choice. Every renderer applies this first.
 * @param {FilmSubtitleStyle} style @param {{ w: number, h: number }} frame @returns {FilmSubtitleStyle}
 */
export function filmSubtitleStyleFor(style, frame) {
  const home = style.pos.x === 0.5 && style.pos.y === FILM_SUBTITLE_HOME_Y;
  return home && frame.h > frame.w ? { ...style, pos: { x: 0.5, y: FILM_SUBTITLE_PORTRAIT_Y } } : style;
}

/**
 * The look this style is exactly (any size), else null: the swatch shown as picked. Worked out from the values, not
 * stored, so changing a color after picking a look un-picks it.
 * @param {FilmSubtitleStyle} style @returns {FilmSubtitleLookId | null}
 */
export function matchFilmSubtitleLook(style) {
  for (const id of FILM_SUBTITLE_LOOK_IDS) {
    const look = FILM_SUBTITLE_LOOKS[id];
    if (JSON.stringify({ ...look, font: { ...look.font, sizePct: style.font.sizePct } })
      === JSON.stringify({ font: style.font, fill: style.fill, stroke: style.stroke, shadow: style.shadow, box: style.box })) return id;
  }
  return null;
}

/* ── CSS ─────────────────────────────────────────────────────────────────── */

/** `#rrggbb` + opacity → `rgba(...)`; any other color as it is. @param {string} color @param {number} opacity */
function rgba(color, opacity) {
  const digits = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!digits) return color;
  const hex = digits.length === 3 ? digits.split('').map((c) => c + c).join('') : digits;
  const n = parseInt(hex, 16);
  const a = Math.min(1, Math.max(0, opacity));
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Number(a.toFixed(3))})`;
}

/**
 * A family name → a valid `font-family` value. Font lists give bare names (`Press Start 2P`, `Noto Serif SC`); a
 * multi-word name needs quotes and one starting with a digit is never a valid identifier, and an invalid declaration
 * is silently dropped. A stack (with commas) is used as it is; a single name is quoted, with the system stack behind it.
 * @param {string} family
 */
export function cssFontFamily(family) {
  const name = family.trim();
  if (!name) return FILM_SUBTITLE_FONT_STACK;
  if (name.includes(',')) return name;
  return `${familyNames(name)}, ${FILM_SUBTITLE_FONT_STACK}`;
}

/**
 * ADuDir: a project font is declared in the pages that draw subtitles under this prefix (filmSubtitleFaceCss), as
 * Studio's font menu does (studio/ui/src/lib/font-menu.ts PROJECT_FONT_PREFIX, the same text): declared under its own
 * name it would replace an installed font of that name in the app's own interface.
 */
export const FILM_SUBTITLE_PROJECT_FONT_PREFIX = 'ADu Director Project ';

/** ADuDir: one family as CSS: the project's face of it first (when there is one), then the installed one. @param {string} name */
function familyNames(name) {
  const clean = name.replace(/["\\\n]/g, '');
  return `"${FILM_SUBTITLE_PROJECT_FONT_PREFIX}${clean}", "${clean}"`;
}

/** ADuDir: the languages written in Latin letters, whose typefaces go first in a stack (see FilmSubtitleStyle `fonts`). */
const LATIN_LANGUAGES = new Set(['en', 'es', 'fr', 'de', 'pt', 'it', 'id', 'vi']);

/**
 * ADuDir (EP41 R5): a style's typefaces by language when every one is sound, else none: language codes of
 * FILM_SUBTITLE_LANGUAGES, family names of 1–100 characters without quotes, backslashes, semicolons or brackets (they go
 * into CSS). A family names one font, not a stack.
 * @param {unknown} v @returns {Readonly<Record<string, string>> | null}
 */
export function filmSubtitleFonts(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  /* a language set to null names no typeface any more (how an editor takes one away) */
  const entries = Object.entries(v).filter(([, family]) => family != null);
  if (!entries.length || entries.length > FILM_SUBTITLE_LANGUAGES.length) return null;
  for (const [code, family] of entries) {
    if (!isFilmSubtitleLanguage(code) || typeof family !== 'string' || !family.trim() || family.length > 100 || /["\\;{}<>,\n]/.test(family)) return null;
  }
  return Object.freeze(Object.fromEntries(entries.map(([code, family]) => [code, family.trim()])));
}

/**
 * ADuDir (EP41 R5): the `font-family` of a line in language `lang` (null: not known): the style's typefaces by language
 * (Latin ones first, this line's language first among its kind), then the style's own family.
 * @param {Pick<FilmSubtitleStyle, 'font' | 'fonts'>} style @param {string | null} lang
 */
export function filmSubtitleFontFamily(style, lang) {
  const base = cssFontFamily(style.font.family);
  const fonts = filmSubtitleFonts(style.fonts);
  if (!fonts) return base;
  const codes = Object.keys(fonts);
  const own = codes.find((code) => code === lang) ?? codes.find((code) => sameFilmSubtitleLanguage(code, lang));
  const latin = (/** @type {string} */ code) => LATIN_LANGUAGES.has(code.split('-')[0]);
  const ordered = [
    ...(own && latin(own) ? [own] : []), ...codes.filter((c) => latin(c) && c !== own),
    ...(own && !latin(own) ? [own] : []), ...codes.filter((c) => !latin(c) && c !== own),
  ];
  const names = [...new Set(ordered.map((code) => fonts[code]))];
  return [...names.map(familyNames), base].join(', ');
}

/** ADuDir: the families a style names (its own and its languages'), for the project faces it needs. @param {Pick<FilmSubtitleStyle, 'font' | 'fonts'>} style */
export function filmSubtitleFamilies(style) {
  const own = style.font.family.includes(',') ? [] : [style.font.family.trim()];
  return [...new Set([...own, ...Object.values(filmSubtitleFonts(style.fonts) ?? {})].filter(Boolean))];
}

/**
 * ADuDir (EP41 R5): @font-face rules for the project fonts a style names, so a page drawing subtitles (the editor's
 * overlay, an export's burn-in, look) sets them in the project's own files. `fonts`: the project's fonts
 * (project-fonts.mjs `projectFonts`); `urlOf`: a project path → its address in that page. Only files inside the project
 * and installed (`local()`) faces; a web address stays with the page that declared it.
 * @param {readonly { family: string, faces: readonly { weight: readonly [number, number], style: string, src: readonly { path?: string, local?: string, format?: string }[] }[] }[]} fonts
 * @param {Pick<FilmSubtitleStyle, 'font' | 'fonts'>} style @param {(path: string) => string} urlOf
 */
export function filmSubtitleFaceCss(fonts, style, urlOf) {
  const wanted = new Set(filmSubtitleFamilies(style));
  const quote = (/** @type {string} */ s) => `"${s.replace(/["\\\n]/g, '')}"`;
  const inside = (/** @type {string} */ p) => !/[\\?#]/.test(p) && !/^[a-z][a-z0-9+.-]*:/i.test(p) && !p.split('/').some((x) => !x || x === '.' || x === '..');
  /** @type {string[]} */
  const rules = [];
  for (const font of fonts) {
    if (!wanted.has(font.family) || /[<>{};]/.test(font.family)) continue;
    for (const face of font.faces) {
      const src = face.src.flatMap((s) => {
        const format = s.format ? ` format(${quote(s.format)})` : '';
        if (s.path && inside(s.path)) return [`url(${quote(urlOf(s.path))})${format}`];
        if (s.local) return [`local(${quote(s.local)})`];
        return [];
      });
      if (!src.length) continue;
      const [lo, hi] = face.weight;
      rules.push(`@font-face{font-family:${quote(FILM_SUBTITLE_PROJECT_FONT_PREFIX + font.family)};src:${src.join(',')};font-weight:${lo === hi ? lo : `${lo} ${hi}`};font-style:${face.style === 'italic' ? 'italic' : 'normal'};font-display:block}`);
    }
  }
  return rules.join('\n');
}

/** @type {Record<FilmSubtitleAlign, string>} */
const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' };

/**
 * `box`: the positioning block (absolute at `pos`, its max width, aligned); `text`: the text block (font, color,
 * stroke, shadow, box). camelCase properties, as React's `style` takes them (`filmSubtitleCssText` for a style
 * attribute).
 * @typedef {{ box: Record<string, string>, text: Record<string, string> }} FilmSubtitleCss
 */

/**
 * A style → its two sets of CSS declarations. The one way every renderer builds subtitles; `fontSize` is given by the
 * caller, which alone knows its units (the editor: container units; an export: the frame's pixels).
 * ADuDir (EP41 R5): `lang`, the line's language (its typeface by FilmSubtitleStyle `fonts`); `lastLine`, the size of
 * the block's last line as a share of the font size (a bilingual pair's smaller translation): `pos` is its middle.
 * @param {FilmSubtitleStyle} style @param {{ fontSize: string, lang?: string | null, lastLine?: number }} opts @returns {FilmSubtitleCss}
 */
export function filmSubtitleCss(style, opts) {
  const f = style.font;
  /* `pos` is where the line nearest the frame's edge sits (its middle). More lines (a long sentence wrapping, the
     original above its translation) grow away from that edge; centering the whole block pushed a bilingual pair's last
     line onto the frame's bottom edge. Near the middle the block stays centered. The box sits on its edge and the text
     reaches back half a line past it (a margin in `em`, so every renderer writes the same box whatever its units). */
  const anchor = style.pos.y > 0.55 ? 'bottom' : style.pos.y < 0.45 ? 'top' : 'middle';
  const halfLineEm = `-${Math.round(((f.lineHeight * (opts.lastLine ?? 1)) / 2 + (style.box?.padYEm ?? 0)) * 1000) / 1000}em`;
  const dy = anchor === 'bottom' ? '-100%' : anchor === 'top' ? '0' : '-50%';

  /** @type {Record<string, string>} */
  const box = {
    position: 'absolute',
    left: `${style.pos.x * 100}%`,
    top: `${style.pos.y * 100}%`,
    transform: `translate(-50%, ${dy})`,
    /* `max-content` is needed: an absolute box with only `left` may be as wide as from there to the right edge (half
       the frame when centered), so a sentence would wrap at 50%; max-content sizes it by its text, then max-width caps
       it by the whole frame */
    width: 'max-content',
    maxWidth: `${style.maxWidthPct}%`,
    display: 'flex',
    justifyContent: JUSTIFY[style.align],
    zIndex: '5',
  };

  /** @type {Record<string, string>} */
  const text = {
    whiteSpace: 'pre-wrap',
    /* `strict` keeps CJK punctuation on the line it closes instead of starting the next one with it */
    lineBreak: 'strict',
    overflowWrap: 'break-word',
    /* a flex item's min-width:auto could push the text past a capped box */
    minWidth: '0',
    maxWidth: '100%',
    textAlign: style.align,
    lineHeight: String(f.lineHeight),
    fontSize: opts.fontSize,
    fontFamily: filmSubtitleFontFamily(style, opts.lang ?? null),
    fontWeight: String(f.weight),
    color: style.fill,
  };
  if (anchor === 'bottom') text.marginBottom = halfLineEm;
  if (anchor === 'top') text.marginTop = halfLineEm;
  if (f.italic) text.fontStyle = 'italic';
  if (f.letterSpacingEm) text.letterSpacing = `${f.letterSpacingEm}em`;
  if (f.upper) text.textTransform = 'uppercase';

  if (style.stroke && style.stroke.widthEm > 0) {
    text.WebkitTextStrokeWidth = `${style.stroke.widthEm}em`;
    text.WebkitTextStrokeColor = style.stroke.color;
    /* without it the stroke is centered on the outline and eats into the letters, worst at light weights */
    text.paintOrder = 'stroke fill';
  }
  if (style.shadow) {
    const s = style.shadow;
    text.textShadow = `${s.dxEm}em ${s.dyEm}em ${s.blurEm}em ${s.color}`;
  }
  if (style.box) {
    const b = style.box;
    text.background = rgba(b.color, b.opacity);
    text.padding = `${b.padYEm}em ${b.padXEm}em`;
    text.borderRadius = `${b.radiusEm}em`;
  }
  return { box, text };
}

/** The same declarations as a `style="..."` attribute's text. @param {Record<string, string>} decls */
export function filmSubtitleCssText(decls) {
  return Object.entries(decls)
    /* `WebkitTextStroke` → `-webkit-text-stroke`: the capital W gives the leading dash */
    .map(([k, v]) => `${k.replace(/([A-Z])/g, '-$1').toLowerCase()}:${v}`)
    .join(';');
}

/** The font size in a frame's pixels (an export's): by the short edge, as `sizePct` says. */
export function filmSubtitleFontSizePx(/** @type {FilmSubtitleStyle} */ style, /** @type {{ w: number, h: number }} */ frame) {
  return Math.round((Math.min(frame.w, frame.h) * style.font.sizePct) / 100);
}

/* ── cues ────────────────────────────────────────────────────────────────── */

/**
 * One subtitle line on the film: film milliseconds, its text, who says it (only when the film has more than one
 * speaker), word times when known (film ms), its translations by language, the clip it comes from, and the line it
 * shows: `src`'s transcript line starting at `line` (source ms), and which subtitle of it (`part`, from 0) when the
 * spoken line is cut into several (studio/server/subtitle-segments.mjs).
 * ADuDir: sourceText retains the complete source sentence for search; text remains the words actually painted.
 * @typedef {{
 *   startMs: number,
 *   durMs: number,
 *   text: string,
 *   sourceText?: string,
 *   timingOrigin?: import('../../src/adudir-caption-window.mjs').CaptionTimingOrigin, // ADuDir: read-only source facts and programme clock.
 *   speaker?: string,
 *   words?: readonly { text: string, startMs: number, durMs: number, space?: boolean }[],
 *   alt?: Readonly<Record<string, string>>,
 *   clip?: string,
 *   src?: string,
 *   line?: number,
 *   part?: number,
 *   cueId?: string, // ADuDir: optional standard WebVTT identity for native editing.
 *   bilingual?: string, // ADuDir (EP41 R5): shown bilingually, the translation under the original (filmSubtitleShown)
 * }} FilmSubtitleCue
 */

/**
 * The cues as the style shows them: the original, one language's translation, or both (original above). Lines not
 * translated yet stay in the original. A translated line loses its word times (they are the original's). Where a
 * translation could not be cut as finely as its original, the same words follow pieces of one line: shown alone they
 * are one cue (not the same words flashing anew, nor repeated in a file).
 * @template {FilmSubtitleCue} T
 * @param {readonly T[]} cues @param {Pick<FilmSubtitleStyle, 'language' | 'bilingual'>} style @returns {T[]}
 */
export function filmSubtitleShown(cues, style) {
  const language = style.language;
  if (!language) return [...cues];
  /** @type {T[]} */
  const out = [];
  for (const cue of cues) {
    const alt = cue.alt?.[language];
    if (!alt) { out.push(cue); continue; }
    const prev = out.at(-1);
    if (!style.bilingual && prev && cue.src !== undefined && prev.src === cue.src && prev.line === cue.line && prev.clip === cue.clip
      && prev.alt?.[language] === alt && prev.text === alt) {
      out[out.length - 1] = { ...prev, durMs: Math.max(prev.durMs, cue.startMs + cue.durMs - prev.startMs) };
      continue;
    }
    /* ADuDir (EP41 R5): both lines keep the original's word times: its words light up as they are said, the
       translation under it stays (filmSubtitleWords); alone, a translation has no word times of its own */
    if (style.bilingual) { out.push(/** @type {T} */ ({ ...cue, text: `${cue.text}\n${alt}`, bilingual: alt })); continue; }
    const { words: _words, ...rest } = cue;
    out.push(/** @type {T} */ ({ ...rest, text: alt }));
  }
  return out;
}

/** The languages these cues have translations in (any line counts). @param {readonly FilmSubtitleCue[]} cues */
export function filmSubtitleLanguagesIn(cues) {
  const found = new Set();
  for (const cue of cues) for (const code of Object.keys(cue.alt ?? {})) found.add(code);
  return /** @type {string[]} */ ([...found]);
}

/**
 * A piece of a line: a word (which takes its turn to light up), or space, punctuation, a speaker prefix. `active`: drawn
 * highlighted (the word being said; ADuDir: with karaoke `fill`, every word said before it too).
 * @typedef {{ text: string, active: boolean }} FilmSubtitleWord
 */

const PUNCT_START = /^[\s，。、！？,.!?;:；：]/;

/**
 * A line cut into pieces, the one being said at `timeMs` marked. Every renderer uses it, so the highlight falls on the
 * same word in the editor and the export. Without word times: words by Intl.Segmenter (CJK into words, else by
 * character), punctuation and spaces take no time, each word gets time by its length.
 * ADuDir: with the style's `voices` (filmSubtitleCueLook) the speaker's name is not printed: the color tells them apart.
 * @param {FilmSubtitleCue} cue @param {number} timeMs @param {Partial<Pick<FilmSubtitleStyle, 'voices' | 'karaoke'>>} [style]
 * @returns {FilmSubtitleWord[]}
 */
export function filmSubtitleWords(cue, timeMs, style) {
  /** @type {FilmSubtitleWord[]} */
  const out = [];
  /* ADuDir (EP41 R5): karaoke `fill` keeps the words said so far lit */
  const sticky = style?.karaoke?.mode === 'fill';
  if (cue.speaker && !filmSubtitleVoices(style?.voices)) out.push({ text: `${cue.speaker}：`, active: false });
  const words = cue.words;
  /* ADuDir (EP41 R5): a bilingual pair lights up the original's words only; its translation is the line under it */
  const under = typeof cue.bilingual === 'string' ? cue.bilingual : null;
  if (words?.length) {
    /* ADuDir (EP41 F17): words cut from the line's own text say where its spaces are (`space`): put exactly those; only
       words with no text around them (a recognizer's) guess a space between Latin words */
    const exact = words.some((w) => typeof w.space === 'boolean');
    words.forEach((w, i) => {
      if (i > 0 && (exact ? words[i - 1].space === true : !PUNCT_START.test(w.text) && /[A-Za-z0-9]$/.test(words[i - 1].text))) out.push({ text: ' ', active: false });
      out.push({ text: w.text, active: timeMs >= w.startMs && (timeMs < w.startMs + w.durMs || sticky) });
    });
    if (under) out.push({ text: `\n${under}`, active: false });
    return out;
  }
  if (under) {
    const original = cue.text.slice(0, Math.max(0, cue.text.length - under.length - 1));
    return [...out, ...filmSubtitleWords({ ...cue, text: original, bilingual: undefined, speaker: undefined }, timeMs, style), { text: `\n${under}`, active: false }];
  }
  const segs = segmentWords(cue.text);
  const weight = segs.reduce((n, s) => n + (s.word ? [...s.text].length : 0), 0);
  if (!weight) {
    out.push({ text: cue.text, active: false });
    return out;
  }
  const at = Math.min(Math.max(0, timeMs - cue.startMs), Math.max(0, cue.durMs - 1));
  let t = 0;
  for (const seg of segs) {
    if (!seg.word) {
      out.push({ text: seg.text, active: false });
      continue;
    }
    const len = ([...seg.text].length / weight) * cue.durMs;
    out.push({ text: seg.text, active: at >= t && (at < t + len || sticky) });
    t += len;
  }
  return out;
}

/** @param {string} text @returns {{ text: string, word: boolean }[]} */
function segmentWords(text) {
  if (typeof Intl.Segmenter === 'function') {
    return [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)]
      .map((s) => ({ text: s.segment, word: Boolean(s.isWordLike) }));
  }
  return text.split(/(\s+|[，。、！？,.!?;:；：]+)/).filter(Boolean)
    .map((part) => ({ text: part, word: !/^(\s+|[，。、！？,.!?;:；：]+)$/.test(part) }));
}

/**
 * What the word being said gets on top of the line's style. Only color, background and scale, never the font: a word
 * growing wider would make the whole line jump. The scale is an inline-block transform, which takes no room.
 * @param {FilmSubtitleStyle} style @returns {Record<string, string>}
 */
export function filmSubtitleWordCss(style) {
  const k = style.karaoke;
  if (!k) return {};
  if (k.mode === 'box') {
    return {
      backgroundColor: k.color,
      color: readableOn(k.color),
      borderRadius: '0.18em',
      padding: '0 0.14em',
      margin: '0 -0.14em',
      boxDecorationBreak: 'clone',
      WebkitBoxDecorationBreak: 'clone',
      WebkitTextStroke: '0',
    };
  }
  if (k.mode === 'pop') {
    /* the growth spills over the gaps between words (a transform takes no room): more than this runs into neighbors */
    return { color: k.color, display: 'inline-block', transform: 'scale(1.08)', transformOrigin: '50% 60%' };
  }
  /* `color` and ADuDir's `fill` (every word said so far) */
  return { color: k.color };
}

/**
 * ADuDir (EP41 R5): the translation line of a bilingual pair: a line of its own (a block, so its smaller size makes a
 * smaller line), its typeface by its language, and FilmSubtitleSecondary's size, weight and color. The stroke, glow and
 * tracking are declared again: a length in `em` is worked out where it is declared and inherited as it came out, so
 * without this the smaller line would keep the original's thicker stroke.
 * @param {FilmSubtitleStyle} style @returns {Record<string, string>}
 */
export function filmSubtitleSecondaryCss(style) {
  /** @type {Record<string, string>} */
  const css = { display: 'block' };
  if (filmSubtitleFonts(style.fonts)) css.fontFamily = filmSubtitleFontFamily(style, style.language);
  const sec = style.secondary;
  if (!sec) return css;
  if (sec.sizeRatio !== 1) css.fontSize = `${sec.sizeRatio}em`;
  if (sec.weight != null) css.fontWeight = String(sec.weight);
  if (sec.fill) css.color = sec.fill;
  if (style.stroke && style.stroke.widthEm > 0) css.WebkitTextStrokeWidth = `${sec.strokeWidthEm ?? style.stroke.widthEm}em`;
  if (style.shadow) css.textShadow = `${style.shadow.dxEm}em ${style.shadow.dyEm}em ${style.shadow.blurEm}em ${style.shadow.color}`;
  if (style.font.letterSpacingEm) css.letterSpacing = `${style.font.letterSpacingEm}em`;
  return css;
}

/**
 * ADuDir (EP41 R5): everything a renderer draws for one cue, so the editor's overlay, Studio's and every export draw
 * the same thing the same way: the block's and the text's CSS (filmSubtitleCss, the line's color from its speaker), the
 * original line's pieces (karaoke words, else its whole text as one piece) with the CSS a lit one gets, and the
 * translation under it with its own CSS (a bilingual pair, filmSubtitleShown). Drawn as
 * `<div box><span text>{pieces, lit ones in <span word>}{under && <span under.css>}</span></div>`.
 * @param {FilmSubtitleCue} cue @param {FilmSubtitleStyle} style @param {{ fontSize: string, timeMs: number }} opts
 * @returns {FilmSubtitleCss & { words: FilmSubtitleWord[], word: Record<string, string>, under: { text: string, css: Record<string, string> } | null }}
 */
export function filmSubtitleDraw(cue, style, opts) {
  const said = typeof cue.bilingual === 'string' ? cue.bilingual : null;
  /* 总指挥 11-15: each line drawn without its ending pause mark (the file keeps the words as written) */
  const under = said === null ? null : filmSubtitleWithoutEndingPause(said);
  const own = filmSubtitleCueWithoutEndingPause(said !== null
    ? { ...cue, text: cue.text.slice(0, Math.max(0, cue.text.length - said.length - 1)), bilingual: undefined }
    : cue);
  const look = filmSubtitleCueLook(own, style);
  /* the line's language: a translation shown alone is in the style's language; an original, by its script */
  const translated = !under && !!style.language && cue.alt?.[style.language] === cue.text;
  const lang = translated ? style.language : filmSubtitleLanguageOf(own.text);
  const css = filmSubtitleCss({ ...style, fill: look.fill }, {
    fontSize: opts.fontSize, lang, ...(under && style.secondary ? { lastLine: style.secondary.sizeRatio } : {}),
  });
  return {
    ...css,
    words: style.karaoke ? filmSubtitleWords(own, opts.timeMs, style) : [{ text: look.text, active: false }],
    word: filmSubtitleWordCss(style),
    under: under ? { text: under, css: filmSubtitleSecondaryCss(style) } : null,
  };
}

/**
 * 总指挥 11-15 (用户：「每句字幕如果是结尾了，最后不需要逗号或句号」): a subtitle on screen does not end in a pause mark — a
 * comma, a full stop, 、 or a semicolon (，。,.、；;) at its very end is not shown. A question or exclamation mark, an
 * ellipsis (… or ...) and quotes stay; marks inside the line are untouched. The words as written stay in the file.
 * @param {string} text
 */
export function filmSubtitleWithoutEndingPause(text) {
  const kept = text.replace(/\s+$/u, '');
  if (/(?:\.\.|…)$/u.test(kept)) return kept;
  return kept.replace(/[，。,.、；;]+$/u, '');
}

/**
 * A cue as it is drawn: its last line without its ending pause mark (filmSubtitleWithoutEndingPause), its timed words
 * trimmed the same way (a word that was only the mark goes).
 * @template {FilmSubtitleCue} T @param {T} cue @returns {T}
 */
export function filmSubtitleCueWithoutEndingPause(cue) {
  const text = filmSubtitleWithoutEndingPause(cue.text);
  const words = cue.words;
  if (text === cue.text && !words?.length) return cue;
  let trimmedWords = words;
  if (words?.length) {
    const last = words[words.length - 1], kept = filmSubtitleWithoutEndingPause(last.text);
    trimmedWords = kept === last.text ? words : kept ? [...words.slice(0, -1), { ...last, text: kept }] : words.slice(0, -1);
  }
  return /** @type {T} */ ({ ...cue, text, ...(words ? { words: trimmedWords } : {}) });
}

/** Black or white text on a background, by its brightness. @param {string} bg */
function readableOn(bg) {
  const digits = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(bg.trim())?.[1];
  if (!digits) return '#000000';
  const hex = digits.length === 3 ? digits.split('').map((c) => c + c).join('') : digits;
  const n = parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#000000' : '#ffffff';
}

/**
 * The line shown at `timeMs`. Ranges are [start, end); when two overlap the later-starting one wins (the earlier one's
 * tail is still hanging while the next has begun, and the viewer reads the one being said).
 * @template {FilmSubtitleCue} T
 * @param {readonly T[]} cues @param {number} timeMs @returns {T | null}
 */
export function filmSubtitleAt(cues, timeMs) {
  /** @type {T | null} */
  let best = null;
  for (const cue of cues) {
    if (timeMs < cue.startMs || timeMs >= cue.startMs + cue.durMs) continue;
    if (!best || cue.startMs > best.startMs) best = cue;
  }
  return best;
}

/** A line as printed (speaker first). @param {FilmSubtitleCue} cue */
export function filmSubtitleText(cue) {
  return cue.speaker ? `${cue.speaker}：${cue.text}` : cue.text;
}

/** ADuDir: the most speakers a style colors, and the longest name it colors (in characters). */
export const FILM_SUBTITLE_VOICES_MAX = 16;
export const FILM_SUBTITLE_VOICE_NAME_MAX = 64;
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * ADuDir: a style's speaker colors when every entry is sound, else null. One bad entry drops them all: the colors go
 * into HTML and CSS text (filmSubtitleFrameHtml), so only `#rgb` / `#rrggbb` pass, and a half-kept set would color some
 * speakers and not others. Names are 1–64 characters, at most 16 of them; `*` is anyone else.
 * @param {unknown} v @returns {Readonly<Record<string, string>> | null}
 */
export function filmSubtitleVoices(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const entries = Object.entries(v);
  if (!entries.length || entries.length > FILM_SUBTITLE_VOICES_MAX) return null;
  for (const [name, color] of entries) {
    if (!name.trim() || [...name].length > FILM_SUBTITLE_VOICE_NAME_MAX || typeof color !== 'string' || !HEX_COLOR.test(color)) return null;
  }
  return Object.freeze(Object.fromEntries(entries));
}

/**
 * ADuDir: how a cue is drawn: its text and its fill. With the style's `voices`, the text is the line alone and the fill
 * is its speaker's color (else `*`'s, else the style's fill; a cue without a speaker, as in a film with one voice,
 * takes the fill). Without them, the speaker's name opens the line (filmSubtitleText) and the fill is the style's.
 * Every renderer takes a line's text and color from here, so the editor, the preview and every export agree.
 * @param {Pick<FilmSubtitleCue, 'text' | 'speaker'>} cue @param {Pick<FilmSubtitleStyle, 'fill' | 'voices'>} style
 * @returns {{ text: string, fill: string }}
 */
export function filmSubtitleCueLook(cue, style) {
  const voices = filmSubtitleVoices(style.voices);
  if (!voices) return { text: filmSubtitleText(/** @type {FilmSubtitleCue} */ (cue)), fill: style.fill };
  const own = (/** @type {string} */ name) => (Object.prototype.hasOwnProperty.call(voices, name) ? voices[name] : undefined);
  return { text: cue.text, fill: (cue.speaker ? own(cue.speaker) ?? own('*') : undefined) ?? style.fill };
}

/* ── reading a stored style ──────────────────────────────────────────────── */

const clamp01 = (/** @type {number} */ n) => Math.min(1, Math.max(0, n));

/** @param {unknown} v @param {number} fallback @param {number} lo @param {number} hi */
function num(v, fallback, lo, hi) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

/** @param {unknown} v @param {string} fallback */
const str = (v, fallback) => (typeof v === 'string' && v.trim() ? v : fallback);
/** @param {unknown} v @param {boolean} fallback */
const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);

/**
 * `null` is "no such layer", `undefined` is "not said": the two must not mix, or a stroke could never be turned off.
 * @template T
 * @param {unknown} v @param {T | null} fallback @param {(o: Record<string, unknown>) => T} read @returns {T | null}
 */
function layer(v, fallback, read) {
  if (v === null) return null;
  if (v && typeof v === 'object') return read(/** @type {Record<string, unknown>} */ (v));
  return fallback;
}

/**
 * A style from outside (a file, the browser's storage, a request), field by field: what was stored may be an earlier
 * shape, and one unreadable field should fall back alone rather than reset the whole style. The earlier shape
 * `{ on, size: 'md', look: 'outline', pos }` is still understood: the look first, then `size` over its font size.
 * @param {unknown} raw @returns {FilmSubtitleStyle}
 */
export function parseFilmSubtitleStyle(raw) {
  const v = /** @type {Record<string, unknown>} */ (raw && typeof raw === 'object' ? raw : {});
  const voices = filmSubtitleVoices(v.voices);
  const fonts = filmSubtitleFonts(v.fonts);
  const lookId = typeof v.look === 'string' && v.look in FILM_SUBTITLE_LOOKS ? /** @type {FilmSubtitleLookId} */ (v.look) : null;
  /** @type {FilmSubtitleStyle} */
  const base = lookId ? { ...FILM_SUBTITLE_DEFAULT, ...FILM_SUBTITLE_LOOKS[lookId] } : FILM_SUBTITLE_DEFAULT;
  const legacySizePct = typeof v.size === 'string' && v.size in FILM_SUBTITLE_SIZE_PCT
    ? FILM_SUBTITLE_SIZE_PCT[/** @type {FilmSubtitleSize} */ (v.size)]
    : null;
  const rf = /** @type {Record<string, unknown>} */ (v.font && typeof v.font === 'object' ? v.font : {});
  const pos = /** @type {{ x?: unknown, y?: unknown } | undefined} */ (v.pos);

  return {
    on: bool(v.on, base.on),
    pos: typeof pos?.x === 'number' && typeof pos?.y === 'number' && Number.isFinite(pos.x) && Number.isFinite(pos.y)
      ? { x: clamp01(pos.x), y: clamp01(pos.y) }
      : base.pos,
    maxWidthPct: num(v.maxWidthPct, base.maxWidthPct, 10, 100),
    ...(typeof v.lineCells === 'number' && Number.isFinite(v.lineCells) ? { lineCells: Math.round(Math.min(24, Math.max(8, v.lineCells))) } : {}),
    align: v.align === 'left' || v.align === 'right' || v.align === 'center' ? v.align : base.align,
    font: {
      family: str(rf.family, base.font.family),
      sizePct: num(rf.sizePct, legacySizePct ?? base.font.sizePct, FILM_SUBTITLE_SIZE_PCT_MIN, FILM_SUBTITLE_SIZE_PCT_MAX),
      weight: num(rf.weight, base.font.weight, 100, 900),
      italic: bool(rf.italic, base.font.italic),
      letterSpacingEm: num(rf.letterSpacingEm, base.font.letterSpacingEm, -0.1, 0.5),
      lineHeight: num(rf.lineHeight, base.font.lineHeight, 0.8, 3),
      upper: bool(rf.upper, base.font.upper),
    },
    fill: str(v.fill, base.fill),
    stroke: layer(v.stroke, base.stroke, (o) => ({
      widthEm: num(o.widthEm, base.stroke?.widthEm ?? 0.055, 0, 0.3),
      color: str(o.color, base.stroke?.color ?? '#000000'),
    })),
    shadow: layer(v.shadow, base.shadow, (o) => ({
      dxEm: num(o.dxEm, base.shadow?.dxEm ?? 0, -0.5, 0.5),
      dyEm: num(o.dyEm, base.shadow?.dyEm ?? 0, -0.5, 0.5),
      blurEm: num(o.blurEm, base.shadow?.blurEm ?? 0.22, 0, 1),
      color: str(o.color, base.shadow?.color ?? 'rgba(0,0,0,0.72)'),
    })),
    box: layer(v.box, base.box, (o) => ({
      color: str(o.color, base.box?.color ?? '#000000'),
      opacity: num(o.opacity, base.box?.opacity ?? 0.62, 0, 1),
      radiusEm: num(o.radiusEm, base.box?.radiusEm ?? 0.08, 0, 1),
      padXEm: num(o.padXEm, base.box?.padXEm ?? 0.4, 0, 2),
      padYEm: num(o.padYEm, base.box?.padYEm ?? 0.12, 0, 2),
    })),
    karaoke: layer(v.karaoke, base.karaoke ?? null, (o) => ({
      mode: FILM_SUBTITLE_KARAOKE_MODES.includes(/** @type {FilmSubtitleKaraokeMode} */ (o.mode))
        ? /** @type {FilmSubtitleKaraokeMode} */ (o.mode)
        : FILM_SUBTITLE_KARAOKE_DEFAULT.mode,
      color: str(o.color, FILM_SUBTITLE_KARAOKE_DEFAULT.color),
    })),
    language: isFilmSubtitleLanguage(v.language) ? v.language : null,
    bilingual: bool(v.bilingual, false),
    // ADuDir (EP41 R5): the translation line's own size, weight and color
    secondary: layer(v.secondary, null, (o) => ({
      sizeRatio: num(o.sizeRatio, 0.7, 0.4, 1),
      weight: o.weight == null ? null : num(o.weight, 600, 100, 900),
      fill: typeof o.fill === 'string' && o.fill.trim() ? o.fill.trim() : null,
      strokeWidthEm: o.strokeWidthEm == null ? null : num(o.strokeWidthEm, 0.06, 0, 0.3),
    })),
    // ADuDir: only a sound set is kept (filmSubtitleVoices, filmSubtitleFonts); a style without one has no key at all.
    ...(fonts ? { fonts } : {}),
    ...(voices ? { voices } : {}),
  };
}

/* ── for an export ───────────────────────────────────────────────────────── */

const escapeHtml = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The subtitle layer of one frame, for an export that burns subtitles in: an HTML fragment to lay over the picture.
 *
 *   cues   the film's cues as studio/server/captions.mjs gives them (`filmCaptions(root).cues`), in film ms
 *   style  the project's style (`readSubtitleStyle(root)`), as the person left it; off → nothing
 *   frame  the delivered frame in pixels, `{ w, h }` (the delivery frame, bars included, not the film's stage:
 *          subtitles sit on the frame, as in the editor)
 *   timeMs the moment, in film ms
 *
 * Returns '' when nothing is said then. Otherwise one `<div>` of exactly `frame.w × frame.h` px, positioned absolute at
 * 0,0 (put it in a `position: relative` box of the frame's size, over the picture), holding the line with the same
 * declarations the editor's overlay uses, the font size in px. It picks the shown language, the vertical default spot
 * and the word highlight itself, so an export needs nothing else. The fonts are the machine's installed ones (the same
 * the editor offers), so a headless browser on this machine draws it as the editor does.
 * @param {readonly FilmSubtitleCue[]} cues @param {FilmSubtitleStyle} style @param {{ w: number, h: number }} frame
 * @param {number} timeMs @returns {string}
 */
export function filmSubtitleFrameHtml(cues, style, frame, timeMs) {
  if (!style.on) return '';
  const cue = filmSubtitleAt(filmSubtitleShown(cues, style), timeMs);
  if (!cue) return '';
  const fitted = filmSubtitleStyleFor(style, frame);
  /* ADuDir: drawn as every renderer draws it (filmSubtitleDraw: a speaker's color, karaoke, the translation line) */
  const css = filmSubtitleDraw(cue, fitted, { fontSize: `${filmSubtitleFontSizePx(fitted, frame)}px`, timeMs });
  const lit = escapeHtml(filmSubtitleCssText(css.word));
  const body = css.words.map((w) => (w.active ? `<span style="${lit}">${escapeHtml(w.text)}</span>` : escapeHtml(w.text))).join('')
    + (css.under ? `<span style="${escapeHtml(filmSubtitleCssText(css.under.css))}">${escapeHtml(css.under.text)}</span>` : '');
  return `<div style="position:absolute;left:0;top:0;width:${frame.w}px;height:${frame.h}px;overflow:hidden;pointer-events:none">`
    + `<div style="${escapeHtml(filmSubtitleCssText(css.box))}"><span style="${escapeHtml(filmSubtitleCssText(css.text))}">${body}</span></div></div>`;
}

/* ── files ───────────────────────────────────────────────────────────────── */

/** `00:01:23,456`: SRT's time, with a comma. @param {number} ms */
function srtStamp(ms) {
  const total = Math.max(0, Math.round(ms));
  const pad = (/** @type {number} */ n, w = 2) => String(n).padStart(w, '0');
  return `${pad(Math.floor(total / 3_600_000))}:${pad(Math.floor((total % 3_600_000) / 60_000))}`
    + `:${pad(Math.floor((total % 60_000) / 1000))},${pad(total % 1000, 3)}`;
}

/**
 * Sorted, empty lines dropped, and an overlapping line cut short where the next begins (files have no "two at once":
 * players disagree on overlaps). Cut, not dropped: the dropped line was really said.
 * @param {readonly FilmSubtitleCue[]} cues
 */
// ADuDir: upstream #61 exposes the same overlap handling to editable FCPXML titles.
export function filmSubtitleSequence(cues) {
  const sorted = [...cues].filter((c) => c.text.trim() && c.durMs > 0).sort((a, b) => a.startMs - b.startMs);
  /** @type {{ cue: FilmSubtitleCue, end: number }[]} */
  const out = [];
  for (const [i, cue] of sorted.entries()) {
    const next = sorted[i + 1];
    let end = cue.startMs + cue.durMs;
    if (next && end > next.startMs) end = next.startMs;
    if (end > cue.startMs) out.push({ cue, end });
  }
  return out;
}

/**
 * An SRT file of the cues (pass them through `filmSubtitleShown` first for the shown language). The speaker takes an
 * ASCII colon here: players and translation tools read this file, and some choke on full-width punctuation.
 * @param {readonly FilmSubtitleCue[]} cues
 */
export function filmSubtitleSrt(cues) {
  const blocks = filmSubtitleSequence(cues).map(({ cue, end }, i) => {
    const line = cue.speaker ? `${cue.speaker}:${cue.text}` : cue.text;
    return `${i + 1}\n${srtStamp(cue.startMs)} --> ${srtStamp(end)}\n${line.trim()}`;
  });
  return blocks.length ? `${blocks.join('\n\n')}\n` : '';
}

// ADuDir: upstream #72; literal entities/tags/arrows survive VTT instead of becoming markup or replacement text.
const escapeVtt = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A WebVTT file; the speaker as `<v name>`, VTT's own voice tag. @param {readonly FilmSubtitleCue[]} cues */
export function filmSubtitleVtt(cues) {
  const blocks = filmSubtitleSequence(cues).map(({ cue, end }) => {
    const text = escapeVtt(cue.text.trim());
    const line = cue.speaker ? `<v ${escapeVtt(cue.speaker)}>${text}` : text;
    return `${srtStamp(cue.startMs).replace(',', '.')} --> ${srtStamp(end).replace(',', '.')}\n${line}`;
  });
  return blocks.length ? `WEBVTT\n\n${blocks.join('\n\n')}\n` : '';
}

/** A plain transcript: one line per cue, a blank line where the speaker changes. @param {readonly FilmSubtitleCue[]} cues */
export function filmSubtitleTranscript(cues) {
  /** @type {string[]} */
  const lines = [];
  /** @type {string | undefined} */
  let lastSpeaker;
  for (const { cue } of filmSubtitleSequence(cues)) {
    if (lines.length && cue.speaker !== lastSpeaker) lines.push('');
    lines.push(cue.speaker && cue.speaker !== lastSpeaker ? `${cue.speaker}:${cue.text.trim()}` : cue.text.trim());
    lastSpeaker = cue.speaker;
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}

/**
 * The cues of one stretch of the film (an in–out export): outside dropped, crossing ones cut, and moved so the stretch
 * starts at 0.
 * @template {FilmSubtitleCue} T
 * @param {readonly T[]} cues @param {number} fromMs @param {number} toMs @returns {T[]}
 */
export function filmSubtitleCuesInRange(cues, fromMs, toMs) {
  /** @type {T[]} */
  const out = [];
  for (const cue of cues) {
    const start = Math.max(cue.startMs, fromMs);
    const end = Math.min(cue.startMs + cue.durMs, toMs);
    if (end <= start) continue;
    out.push({ ...cue, startMs: start - fromMs, durMs: end - start });
  }
  return out;
}
