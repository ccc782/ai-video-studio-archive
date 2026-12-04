export const EASING_FAMILIES = [
    "quad",
    "cubic",
    "quart",
    "quint",
    "sine",
    "expo",
    "circ",
    "back",
    "elastic",
    "bounce",
];
export const EASING_PRESETS = [
    "linear",
    "ease",
    "ease-in",
    "ease-out",
    "ease-in-out",
    ...EASING_FAMILIES.flatMap((family) => [
        `ease-in-${family}`,
        `ease-out-${family}`,
        `ease-in-out-${family}`,
    ]),
];
