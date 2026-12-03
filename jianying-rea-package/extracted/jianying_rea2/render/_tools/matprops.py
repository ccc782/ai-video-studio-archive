#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Extract uniform/property tables and asset references from .material / .xshader files.

Material object record (tag 0x0b880763 'materialProperty'):
    [tag][recLen u32][type u32][nameLen u16][name bytes][value...]
Type ids observed: 4=float, 5=?, 6=?, 9=?
"""
import sys, struct, re

TAGS = {
    0xcc4bb974: 'Material',
    0x42f187f4: 'XShader',
    0xcb05c9c3: 'PropertySheet',
    0x0b880763: 'materialProperty',
    0x7c9b0c46: 'name:String',
    0x7c978a2e: 'guid',
}

def scan(path):
    d = open(path, 'rb').read()
    print('== %s (%d B)' % (path.split('Resources')[-1], len(d)))
    # asset path references
    for m in re.finditer(rb'(xshader|material|mesh|rt|lua|shaders)/[\x20-\x7e]{3,80}', d):
        print('   ref ->', m.group().decode('ascii', 'replace'))
    # property records
    i = 0
    seen = []
    while True:
        j = d.find(b'\x63\x07\x88\x0b', i)
        if j < 0:
            break
        i = j + 1
        if j + 12 > len(d):
            break
        rec, typ = struct.unpack_from('<II', d, j + 4)
        nl = struct.unpack_from('<H', d, j + 12)[0]
        name = d[j + 14:j + 14 + nl]
        if 1 <= nl <= 64 and all(32 <= c < 127 for c in name):
            seen.append((typ, rec, name.decode()))
    if seen:
        print('   properties (type, recLen, name):')
        for t, r, n in seen:
            print('      type=%-2d recLen=%-3d %s' % (t, r, n))

for p in sys.argv[1:]:
    scan(p)