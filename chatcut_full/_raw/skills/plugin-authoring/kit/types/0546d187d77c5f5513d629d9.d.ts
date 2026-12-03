/** Logical pixels. CSS projects these as rem; native uses the same values as dp. */
export declare const uiMetrics: {
    readonly control: {
        readonly dense: 24;
        readonly compact: 28;
        readonly default: 36;
        readonly large: 40;
        readonly small: 32;
        readonly touch: 44;
    };
    /** Four corners: controls, the containers that hold them (panels, menus,
     * cards), dialogs and composers, and pills. A box drawn inside another takes
     * the outer corner minus the gap between them. */
    readonly radius: {
        readonly control: 4;
        readonly surface: 8;
        readonly dialog: 12;
        readonly pill: 9999;
    };
    /** One type ladder; each size has exactly one line height in `leading`. */
    readonly font: {
        readonly caption: 11;
        readonly label: 12;
        readonly body: 13;
        readonly control: 14;
        readonly subtitle: 16;
        readonly title: 18;
        readonly display: 24;
    };
    readonly leading: {
        readonly caption: 16;
        readonly label: 16;
        readonly body: 19;
        readonly control: 22;
        readonly subtitle: 24;
        readonly title: 26;
        readonly display: 32;
    };
    readonly space: {
        readonly xs: 4;
        readonly sm: 8;
        readonly md: 12;
        readonly lg: 16;
        readonly xl: 24;
        readonly "2xl": 32;
        readonly "3xl": 40;
    };
    /** Where content starts, measured from its panel's edge: tool panels at 12,
     * the AI conversation, a reading column whose composer and messages share
     * one edge, at 16. */
    readonly inset: {
        readonly panel: 12;
        readonly reading: 16;
    };
    /** Resolve's Inspector grid, one per row: a name, a field, a keyframe and a
     * reset. The field holds two number columns, each an axis letter and a box,
     * around a slot; boxes keep their width, and names give way first. */
    readonly inspector: {
        readonly row: 28;
        readonly gap: 6;
        readonly "name-min": 88;
        readonly "name-max": 136;
        readonly axis: 12;
        readonly value: 68;
        readonly slot: 20;
        readonly keyframe: 32;
        readonly reset: 12;
    };
};
/** Titles carry their weight and tracking; every other size takes 400 or 500. */
export declare const uiHeadingType: {
    readonly display: {
        readonly tracking: "-0.01em";
        readonly weight: 600;
    };
    readonly title: {
        readonly tracking: "0em";
        readonly weight: 600;
    };
};
/** Tailwind's own size names resolve to ladder steps (size and line height
 * only), so older `text-sm` or `text-lg` can never land between two steps. */
export declare const tailwindTypeAliases: {
    readonly xs: "label";
    readonly sm: "control";
    readonly base: "subtitle";
    readonly lg: "title";
    readonly xl: "title";
    readonly "2xl": "display";
};
