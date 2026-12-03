#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Parser for the AmazingFeature/cccreator '%SerializedFormat%@' container.

Layout (empirical, validated in verify_all()):
  0x00  20B  b'%SerializedFormat%@\n'
  0x14  u32  version
  0x18  u32  objectCount
  0x1C  32B  reserved (zeros in every sample seen)
  0x3C  count * { u32 id, u32 typeMark, u32 payloadLen }
  then  payloads back to back, in directory order
  (file may end with 4B trailing value)

Payload = typed value stream: { u32 typeMark, u32 valueLen, value } ...
  string value:  u32 typeMark=0xd1ee9bdc, u32 0, u32 strlen, bytes
"""
import sys, struct, os

MAGIC = b'%SerializedFormat%@\n'
STR_MARK = 0xd1ee9bdc


def parse(path):
    d = open(path, 'rb').read()
    assert d[:20] == MAGIC, 'bad magic'
    ver, cnt = struct.unpack_from('<II', d, 20)
    off = 0x40  # magic(20) + version(4) + objectCount(4) + 36B reserved
    dirs = []
    for _ in range(cnt):
        oid, mark, ln = struct.unpack_from('<III', d, off)
        dirs.append((oid, mark, ln))
        off += 12
    ok = off + sum(x[2] for x in dirs) == len(d) or off + sum(x[2] for x in dirs) + 4 == len(d)
    out = []
    for oid, mark, ln in dirs:
        out.append((oid, mark, d[off:off + ln]))
        off += ln
    return dict(version=ver, count=cnt, dir_ok=ok, size=len(d), objs=out,
                trailer=d[off:])


def walk(buf, depth=0, lim=120):
    """Best-effort recursive dump of a typed value stream."""
    lines = []
    i = 0
    n = len(buf)
    while i + 8 <= n and len(lines) < lim:
        mark, ln = struct.unpack_from('<II', buf, i)
        if ln > n - i - 8:
            lines.append('  ' * depth + '!%08x ?? len=%d @%x' % (mark, ln, i))
            break
        val = buf[i + 8:i + 8 + ln]
        tag = '%08x len=%-5d' % (mark, ln)
        if mark == STR_MARK and len(val) >= 8:
            sl = struct.unpack_from('<I', val, 4)[0]
            if sl <= len(val) - 8:
                lines.append('  ' * depth + tag + ' STR ' + repr(val[8:8 + sl].decode('utf-8', 'replace')))
                i += 8 + ln
                continue
        asc = val[:24]
        pr = ''.join(chr(c) if 32 <= c < 127 else '.' for c in asc)
        lines.append('  ' * depth + tag + ' |' + pr + '|')
        i += 8 + ln
    return lines


def verify_all(roots):
    tot = ok = 0
    bad = []
    for root in roots:
        for dp, dn, fn in os.walk(root):
            for f in fn:
                p = os.path.join(dp, f)
                with open(p, 'rb') as fh:
                    if fh.read(20) != MAGIC:
                        continue
                tot += 1
                try:
                    r = parse(p)
                    if r['dir_ok']:
                        ok += 1
                    else:
                        bad.append((p, r['size'], r['version'], r['count']))
                except Exception as e:
                    bad.append((p, 'ERR', str(e)))
    print('total serialized files: %d, directory layout verified: %d' % (tot, ok))
    for b in bad[:20]:
        print('  MISMATCH', b)


if __name__ == '__main__':
    if sys.argv[1] == 'verify':
        verify_all(sys.argv[2:])
    else:
        r = parse(sys.argv[1])
        print('version=%d count=%d size=%d dir_ok=%s trailer=%s' % (
            r['version'], r['count'], r['size'], r['dir_ok'], r['trailer'].hex()))
        for oid, mark, buf in r['objs']:
            print('\n--- object id=%d typeMark=%08x len=%d' % (oid, mark, len(buf)))
            for l in walk(buf):
                print(l)