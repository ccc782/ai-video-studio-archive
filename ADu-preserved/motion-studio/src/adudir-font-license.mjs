// ADuDir (EP41 delivery report): a font file's own license, from its `name` table (ID 13 the license, 14 its address,
// 0 the copyright), in a TrueType / OpenType file, a WOFF (zlib) or a WOFF2 (one Brotli stream; its `name` table is
// stored as it is).
import { readFileSync } from 'node:fs';
import { brotliDecompressSync, inflateSync } from 'node:zlib';

/** The `name` table's strings by ID (Windows Unicode, else Mac Roman). @param {Buffer} t */
function names(t) {
  const count = t.readUInt16BE(2), base = t.readUInt16BE(4);
  /** @type {Record<number, string>} */
  const out = {};
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    const platform = t.readUInt16BE(r), id = t.readUInt16BE(r + 6), length = t.readUInt16BE(r + 8), offset = t.readUInt16BE(r + 10);
    const raw = t.subarray(base + offset, base + offset + length);
    if (platform === 3 || platform === 0) { const b = Buffer.from(raw); b.swap16(); out[id] ??= b.toString('utf16le'); }
    else if (platform === 1) out[id] ??= raw.toString('latin1');
  }
  return out;
}

/** The `name` table of a font file's bytes, or null. @param {Buffer} f */
function nameTable(f) {
  const sig = f.toString('latin1', 0, 4);
  if (sig === 'wOFF') {
    const n = f.readUInt16BE(12);
    for (let i = 0; i < n; i++) {
      const e = 44 + i * 20;
      if (f.toString('latin1', e, e + 4) !== 'name') continue;
      const offset = f.readUInt32BE(e + 4), comp = f.readUInt32BE(e + 8), orig = f.readUInt32BE(e + 12);
      const data = f.subarray(offset, offset + comp);
      return comp < orig ? inflateSync(data) : data;
    }
    return null;
  }
  if (sig === 'wOF2') {
    const n = f.readUInt16BE(12), compressed = f.readUInt32BE(20);
    const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
    let p = 48, offset = 0, at = null, size = 0;
    const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = f[p++]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) return v; } return v; };
    for (let i = 0; i < n; i++) {
      const flags = f[p++];
      const tag = (flags & 0x3f) === 0x3f ? f.toString('latin1', p, (p += 4)) : KNOWN[flags & 0x3f];
      const version = flags >> 6;
      const orig = base128();
      /* glyf and loca are transformed unless version 3; every other table unless version 0 is not */
      const transformed = (tag === 'glyf' || tag === 'loca') ? version !== 3 : version !== 0;
      const length = transformed ? base128() : orig;
      if (tag === 'name') { at = offset; size = length; }
      offset += length;
    }
    if (at == null) return null;
    const stream = brotliDecompressSync(f.subarray(p, p + compressed));
    return stream.subarray(at, at + size);
  }
  /* TrueType / OpenType (and the first font of a collection) */
  const start = sig === 'ttcf' ? f.readUInt32BE(12) : 0;
  const n = f.readUInt16BE(start + 4);
  for (let i = 0; i < n; i++) {
    const e = start + 12 + i * 16;
    if (f.toString('latin1', e, e + 4) === 'name') return f.subarray(f.readUInt32BE(e + 8), f.readUInt32BE(e + 8) + f.readUInt32BE(e + 12));
  }
  return null;
}

/**
 * A font's license as it says it: its short name (SIL OFL 1.1, Apache 2.0, …, or the license's own first words), the
 * address, the copyright; null when the file says none or cannot be read.
 * @param {string} file
 */
export function fontLicense(file) {
  try {
    const t = nameTable(readFileSync(file));
    if (!t) return null;
    const n = names(t);
    const text = `${n[13] ?? ''} ${n[14] ?? ''}`;
    if (!text.trim()) return null;
    const short = /open font license|scripts\.sil\.org\/OFL|openfontlicense/i.test(text) ? 'SIL OFL 1.1'
      : /apache license/i.test(text) ? 'Apache 2.0' : /ubuntu font licen/i.test(text) ? 'Ubuntu Font Licence'
        : /\bmit license\b/i.test(text) ? 'MIT' : String(n[13] ?? n[14]).trim().split(/[.\n]/)[0].slice(0, 80);
    return { license: short, link: (n[14] ?? '').trim() || null, copyright: (n[0] ?? '').trim() || null };
  } catch { return null; }
}
