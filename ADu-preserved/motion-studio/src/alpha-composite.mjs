// @ts-check
/**
 * Upstream engine 0.3.1 (MIT): mix or resize transparent frames in associated colour, then give the encoder straight
 * alpha back. Averaging (tmix) or scaling RGB on its own lets a nearly transparent bright pixel tint an opaque
 * neighbour: a luminous fringe round a transparent export's edges. Sixteen bits keep low-alpha edges from being
 * rounded away by the association.
 * @param {string} filters
 */
export const alphaCompositeFilter = (filters) => `format=gbrap16le,premultiply=inplace=1,${filters},unpremultiply=inplace=1`;
