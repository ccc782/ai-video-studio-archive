#!/usr/bin/env python3
"""Dump ASCII + UTF-16LE strings from a binary, with optional regex filter."""
import re, sys, io, os

def strings(data, min_len=5):
    out = []
    for m in re.finditer(rb'[\x20-\x7e]{%d,}' % min_len, data):
        out.append(('A', m.start(), m.group().decode('ascii', 'replace')))
    for m in re.finditer(rb'(?:[\x20-\x7e]\x00){%d,}' % min_len, data):
        out.append(('W', m.start(), m.group().decode('utf-16-le', 'replace')))
    out.sort(key=lambda x: x[1])
    return out

def main():
    path = sys.argv[1]
    pattern = sys.argv[2] if len(sys.argv) > 2 else None
    min_len = int(sys.argv[3]) if len(sys.argv) > 3 else 5
    limit = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    data = open(path, 'rb').read()
    rx = re.compile(pattern, re.I) if pattern else None
    n = 0
    w = sys.stdout
    w.reconfigure(encoding='utf-8', errors='replace')
    w.write(f'# {path}  {len(data)} bytes  minlen={min_len}  filter={pattern!r}\n')
    for kind, off, s in strings(data, min_len):
        if rx and not rx.search(s):
            continue
        w.write(f'{kind} {off:#010x} {s}\n')
        n += 1
        if limit and n >= limit:
            w.write(f'# truncated at {limit}\n')
            break
    w.write(f'# {n} strings\n')

if __name__ == '__main__':
    main()