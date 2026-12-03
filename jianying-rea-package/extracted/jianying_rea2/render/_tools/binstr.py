#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Grep ASCII/UTF16 strings across binaries in a directory. Usage: binstr.py <dir> <regex> [--utf16] [--ctx N]"""
import os, re, sys, argparse

ap = argparse.ArgumentParser()
ap.add_argument('dir')
ap.add_argument('pattern')
ap.add_argument('--utf16', action='store_true')
ap.add_argument('--ext', default='.dll,.exe,.node,.js,.lua,.bin,.dat,.so')
ap.add_argument('--max', type=int, default=200)
a = ap.parse_args()

exts = tuple(x.strip().lower() for x in a.ext.split(',') if x.strip())
rx = re.compile(a.pattern.encode())
asc = re.compile(rb'[\x20-\x7e]{4,}')
uni = re.compile((r'[\x20-\x7e]\x00{4,}').encode() if False else rb'(?:[\x20-\x7e]\x00){4,}')

hits = 0
for dp, dn, fn in os.walk(a.dir):
    for f in fn:
        if exts and not f.lower().endswith(exts):
            continue
        p = os.path.join(dp, f)
        try:
            d = open(p, 'rb').read()
        except Exception:
            continue
        found = []
        for m in asc.finditer(d):
            if rx.search(m.group()):
                found.append((m.start(), m.group().decode('ascii', 'replace')))
        if a.utf16:
            for m in uni.finditer(d):
                s = m.group().decode('utf-16-le', 'replace')
                if rx.search(s.encode()):
                    found.append((m.start(), 'U16:' + s))
        if found:
            print('##', os.path.relpath(p, a.dir), '(%d hits)' % len(found))
            for off, s in found[:a.max]:
                print('   %08x  %s' % (off, s[:200]))
            hits += 1