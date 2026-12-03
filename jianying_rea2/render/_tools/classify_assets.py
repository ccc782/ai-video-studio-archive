#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Classify every render-asset file by leading bytes / textual-ness."""
import os, sys, collections

ROOT = r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
EXTS = ('.material', '.xshader', '.scene', '.mesh', '.rt', '.frag', '.vert', '.lua')

def sig(d):
    if d.startswith(b'%SerializedFormat%@'):
        return 'SerializedFormat v%d' % int.from_bytes(d[24:28], 'little')
    h = d[:8].hex()
    if d[:1] in (b'{', b'['):
        return 'JSON'
    if d[:4] == b'\x7fELF':
        return 'ELF'
    if d[:2] == b'PK':
        return 'ZIP'
    # printable ratio
    printable = sum(1 for b in d[:512] if 32 <= b < 127 or b in (9, 10, 13))
    if printable > 500:
        return 'TEXT'
    return 'BIN ' + h

stat = collections.Counter()
per_ext = collections.defaultdict(collections.Counter)
for dp, dn, fn in os.walk(ROOT):
    for f in fn:
        if f.lower().endswith(EXTS):
            p = os.path.join(dp, f)
            d = open(p, 'rb').read(4096)
            s = sig(d)
            stat[s] += 1
            per_ext[os.path.splitext(f)[1].lower()][s] += 1

for e, c in sorted(per_ext.items()):
    print('==', e)
    for s, n in c.most_common():
        print('   %5d  %s' % (n, s))