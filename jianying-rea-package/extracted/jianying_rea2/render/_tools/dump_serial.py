#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Dump a Jianying/AmazingFeature '%SerializedFormat%@' container: annotated hex + string table."""
import sys, struct, re

def dump(path, maxlines=None):
    d = open(path, 'rb').read()
    print('FILE:', path, 'size', len(d))
    magic = d[:17]
    print('MAGIC:', magic)
    ver, cnt = struct.unpack_from('<II', d, 17)
    print('ver=%d count=%d' % (ver, cnt))
    body = d[25:]
    # annotated hex
    lines = []
    for off in range(0, len(body), 16):
        chunk = body[off:off+16]
        hexs = ' '.join('%02x' % b for b in chunk)
        asc = ''.join(chr(b) if 32 <= b < 127 else '.' for b in chunk)
        lines.append('%06x  %-47s  |%s|' % (off+25, hexs, asc))
    if maxlines:
        lines = lines[:maxlines]
    print('\n'.join(lines))
    print('--- STRINGS ---')
    for m in re.finditer(rb'[\x20-\x7e]{3,}', body):
        print('%08x  %s' % (m.start()+25, m.group().decode('ascii')))

if __name__ == '__main__':
    ml = int(sys.argv[2]) if len(sys.argv) > 2 else None
    dump(sys.argv[1], ml)