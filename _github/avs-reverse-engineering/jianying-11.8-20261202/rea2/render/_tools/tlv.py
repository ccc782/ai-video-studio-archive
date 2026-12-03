#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Decode the payload of a '%SerializedFormat%' object: [mark][ver][nFields] then TLV fields.

Usage: tlv.py <file> [file...]
Each field: [u32 fieldMark][u32 len][value bytes]; value shown as int/float/string/nested.
"""
import sys, struct

STR_MARK = 0xd1ee9bdc
MAGIC = b'%SerializedFormat%@\n'


def fmt_val(mark, body):
    if mark == STR_MARK and len(body) >= 8:
        sl = struct.unpack_from('<I', body, 4)[0]
        if sl <= len(body) - 8:
            return 'STR %r' % body[8:8 + sl].decode('utf-8', 'replace')
    if len(body) == 4:
        u = struct.unpack('<I', body)[0]
        f = struct.unpack('<f', body)[0]
        return 'u32=%d f=%g' % (u, f)
    if len(body) == 8:
        return 'vec2/2u32 ' + str(struct.unpack('<II', body))
    if len(body) == 12:
        return 'vec3 f=' + str(struct.unpack('<fff', body))
    if len(body) == 16:
        return 'vec4 f=' + str(struct.unpack('<ffff', body))
    # try nested object
    if len(body) >= 12:
        m, v, n = struct.unpack_from('<III', body, 0)
        if n < 64 and m != STR_MARK:
            inner = []
            i = 12
            ok = True
            for _ in range(n):
                if i + 8 > len(body):
                    ok = False
                    break
                fm, fl = struct.unpack_from('<II', body, i)
                if i + 8 + fl > len(body):
                    ok = False
                    break
                inner.append('%08x=%s' % (fm, fmt_val(fm, body[i + 8:i + 8 + fl])))
                i += 8 + fl
            if ok and i == len(body):
                return 'OBJ{%08x v%d}[' % (m, v) + ', '.join(inner) + ']'
    return 'raw len=%d %s' % (len(body), body[:24].hex())


def tlv(buf, depth=0, indent=''):
    if len(buf) < 12:
        print(indent + 'too short')
        return
    m, v, n = struct.unpack_from('<III', buf, 0)
    print(indent + 'OBJ mark=%08x ver=%d fields=%d len=%d' % (m, v, n, len(buf)))
    i = 12
    for k in range(n):
        if i + 8 > len(buf):
            print(indent + '  truncated at field %d' % k)
            return
        fm, fl = struct.unpack_from('<II', buf, i)
        body = buf[i + 8:i + 8 + fl]
        print(indent + '  [%2d] @%04x mark=%08x len=%-4d %s' % (k, i, fm, fl, fmt_val(fm, body)))
        i += 8 + fl
    if i != len(buf):
        print(indent + '  !! consumed %d of %d' % (i, len(buf)))


def main():
    for path in sys.argv[1:]:
        d = open(path, 'rb').read()
        print('\n==== %s (%d bytes)' % (path, len(d)))
        assert d[:20] == MAGIC
        ver, cnt = struct.unpack_from('<II', d, 20)
        print('container ver=%d objects=%d' % (ver, cnt))
        off = 0x40
        for oid in range(cnt):
            oid_, mark, ln = struct.unpack_from('<III', d, off)
            print('-- object id=%d mark=%08x len=%d' % (oid_, mark, ln))
            tlv(d[off + 12:off + 12 + ln], indent='   ')
            off += 12 + ln


if __name__ == '__main__':
    main()