#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Dump exports / imports / strings of the Jianying binaries into _tools\\out\\ for fast grepping."""
import os, re, sys, pefile

ROOT = r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
TARGETS = ['videoeditor.dll', 'VECreator.dll', 'cccreator.dll', 'lens.dll',
           'avcodec-61.dll', 'avformat-61.dll', 'avfilter-10.dll', 'ByteVC1_dec.dll',
           'libvpl.dll', 'nvjpeg64_12.dll', 'onnxruntime.dll', 'SvtAv1Enc.dll',
           'VEAngle\\libGLESv2.dll', 'opengl32sw.dll', 'ffmpeg.exe', 'videoeditor_addon.node']
os.makedirs(OUT, exist_ok=True)

asc = re.compile(rb'[\x20-\x7e]{5,}')


def dump_strings(path, tag):
    d = open(path, 'rb').read()
    with open(os.path.join(OUT, tag + '.strings.txt'), 'w', encoding='utf-8') as f:
        for m in asc.finditer(d):
            try:
                f.write(m.group().decode('ascii') + '\n')
            except Exception:
                pass


for t in TARGETS:
    p = os.path.join(ROOT, t)
    if not os.path.exists(p):
        print('SKIP', t)
        continue
    tag = t.replace('\\', '_').replace('.', '_')
    print('...', t, os.path.getsize(p) // 1024 // 1024, 'MB')
    try:
        pe = pefile.PE(p, fast_load=True)
        pe.parse_data_directories(directories=[
            pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXPORT'],
            pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_IMPORT']])
        exp = getattr(pe, 'DIRECTORY_ENTRY_EXPORT', None)
        names = [s.name.decode('ascii', 'replace') for s in exp.symbols if s.name] if exp else []
        with open(os.path.join(OUT, tag + '.exports.txt'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(names))
        lines = []
        for e in getattr(pe, 'DIRECTORY_ENTRY_IMPORT', []) or []:
            lines.append('## ' + e.dll.decode('ascii', 'replace'))
            for i in e.imports:
                lines.append('   ' + (i.name or b'#%d' % i.ordinal).decode('ascii', 'replace'))
        with open(os.path.join(OUT, tag + '.imports.txt'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))
        print('    exports=%d imports_dlls=%d' % (len(names), len(getattr(pe, 'DIRECTORY_ENTRY_IMPORT', []) or [])))
        pe.close()
    except Exception as ex:
        print('    PE parse failed:', ex)
    dump_strings(p, tag)
print('done ->', OUT)