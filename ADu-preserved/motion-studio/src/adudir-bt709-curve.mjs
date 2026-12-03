// ADuDir (总指挥 11-16, 用户：「换新曲线」; Windows W0034): a film's pictures are drawn as sRGB (the browser's), and a
// video says BT.709. Written as they are, a player shows the darks a little grey (607's dark page: Y 44 against
// MotionGit's demo at 30.2): it reads them with BT.709's curve. MotionGit encodes its demos with the sRGB curve turned
// into BT.709's (as FFmpeg's `colorspace=…:itrc=srgb:trc=bt709` does); every film exported here does the same now. The lights
// hardly move (Y 221 → 219); the tags stay tv / bt709. A picture file (PNG, GIF) is sRGB itself: left as it is.

/** sRGB's curve to light (IEC 61966-2-1), 0..1. @param {number} v */
const srgbToLight = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** BT.709's curve from light, 0..1. @param {number} l */
const lightToBt709 = (l) => (l < 0.018 ? 4.5 * l : 1.099 * l ** 0.45 - 0.099);

/** One sRGB level (0–255) as BT.709 writes it (0–255, rounded). @param {number} level */
export const bt709Level = (level) => Math.round(255 * lightToBt709(srgbToLight(Math.min(255, Math.max(0, level)) / 255)));

/* each level of a channel, 8 or 16 bits (`maxval`: 255 or 65535): to light by sRGB's curve, back by BT.709's, rounded */
const level = "st(0,val/maxval);st(1,if(lte(ld(0),0.04045),ld(0)/12.92,pow((ld(0)+0.055)/1.055,2.4)));maxval*if(lt(ld(1),0.018),4.5*ld(1),1.099*pow(ld(1),0.45)-0.099)+0.5";
/** On RGB (or RGBA: the alpha untouched) pictures, before they become YUV: a table per channel (2 ms a 1080p frame). */
export const SRGB_TO_BT709 = `lutrgb=r='${level}':g='${level}':b='${level}'`;
/** On YUV already laid together (a layered render's last pass), BT.709 matrix, TV range: to RGB, the same table, back.
 *  Measured on 607's dark page: Y 30.2 as the browser's frames come out (and MotionGit's demo); FFmpeg's `colorspace`
 *  (itrc=srgb:trc=bt709:fast=0) 31.1 at half again the processor time, a 16-bit round 30.9 at two and a half times. */
export const SRGB_TO_BT709_YUV = `scale=in_color_matrix=bt709:in_range=tv,format=gbrp,${SRGB_TO_BT709},scale=out_color_matrix=bt709:out_range=tv`;
