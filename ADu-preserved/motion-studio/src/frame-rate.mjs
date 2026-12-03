// One rational frame clock for native rendering. Seconds only appear at media/browser boundaries.
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const invalid = () => Object.assign(new Error('fps must be a decimal or numerator/denominator from 1 to 240'), { code: 'frame_rate_invalid' });

export function frameRate(value = 30) {
  let numerator, denominator;
  const fraction = typeof value === 'string' && /^(\d+)\/(\d+)$/.exec(value.trim());
  if (fraction) {
    numerator = Number(fraction[1]); denominator = Number(fraction[2]);
  } else {
    if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value.trim()))) throw invalid();
    const fps = Number(value);
    if (!Number.isFinite(fps) || fps < 1 || fps > 240) throw invalid();
    const ntsc = [[23.976, 24000], [29.97, 30000], [59.94, 60000], [119.88, 120000]]
      .find(([label, n]) => fps === label || Math.abs(fps - n / 1001) < 1e-9);
    if (ntsc) { numerator = ntsc[1]; denominator = 1001; }
    else {
      const text = String(fps), [digits, exponent = '0'] = text.split('e');
      const places = Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent));
      denominator = 10 ** places; numerator = Math.round(fps * denominator);
    }
  }
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator < 1 || numerator < denominator || numerator / denominator > 240) throw invalid();
  const divisor = gcd(numerator, denominator);
  numerator /= divisor; denominator /= divisor;
  return Object.freeze({ numerator, denominator, fps: numerator / denominator, ffmpeg: `${numerator}/${denominator}` });
}

/** Round each edge independently, so adjacent ranges share exactly one frame boundary. */
export const frameAt = (seconds, rate) => Math.round(seconds * rate.numerator / rate.denominator);
export const frameSeconds = (frame, rate) => frame * rate.denominator / rate.numerator;
/** Subframes use the same rational clock and a deterministic shutter offset. */
export const sampleSeconds = (frame, sample, count, shutter, rate) => frameSeconds(frame + (count > 1 ? (sample / count - 0.5) * shutter : 0), rate);
export function sampleRate(rate, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 64) throw invalid();
  const numerator = rate.numerator * count, divisor = gcd(numerator, rate.denominator);
  return `${numerator / divisor}/${rate.denominator / divisor}`;
}
