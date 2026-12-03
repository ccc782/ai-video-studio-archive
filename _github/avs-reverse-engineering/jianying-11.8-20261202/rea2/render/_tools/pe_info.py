#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PE forensics for the Jianying render stack: imports / delay-imports / exports filter."""
import sys, re, pefile

KEY_IMP = re.compile(r'(d3d11|d3d12|dxgi|dxva|dcomp|dwrite|opengl|glu32|egl|vulkan|metal|'
                     r'cuda|nvcuda|nvenc|nvjpeg|mf|mfx|qsv|va|vaapi|drm|mediacodec|'
                     r'x264|x265|avcodec|avformat|avfilter|swscale|swresample|onnx|openvino|'
                     r'onnxruntime|bytenn|lens|vecreator|cccreator|videoeditor|amazing|coreml|nnapi)', re.I)


def dll_imports(path):
    pe = pefile.PE(path, fast_load=True)
    pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_IMPORT'],
                                           pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_DELAY_IMPORT']])
    out = []
    for attr in ('DIRECTORY_ENTRY_IMPORT', 'DIRECTORY_ENTRY_DELAY_IMPORT'):
        for e in getattr(pe, attr, []) or []:
            fns = [(i.name or b'#%d' % i.ordinal).decode('ascii', 'replace') for i in e.imports]
            out.append((e.dll.decode('ascii', 'replace'), fns, attr))
    return pe, out


def main():
    path = sys.argv[1]
    mode = sys.argv[2] if len(sys.argv) > 2 else 'imports'
    pat = re.compile(sys.argv[3], re.I) if len(sys.argv) > 3 else None
    pe, imps = dll_imports(path)
    if mode == 'imports':
        for dll, fns, kind in sorted(imps):
            flag = 'KEY ' if KEY_IMP.search(dll) else '    '
            print('%s%-46s %4d fns  %s' % (flag, dll, len(fns), kind.replace('DIRECTORY_ENTRY_', '')))
            if KEY_IMP.search(dll):
                print('        ' + ', '.join(fns[:60]))
    elif mode == 'exports':
        pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXPORT']])
        exp = getattr(pe, 'DIRECTORY_ENTRY_EXPORT', None)
        names = [s.name.decode('ascii', 'replace') for s in exp.symbols if s.name] if exp else []
        print('total named exports: %d' % len(names))
        hits = [n for n in names if pat.search(n)]
        print('matched %d' % len(hits))
        for n in hits[:400]:
            print('   ', n)


if __name__ == '__main__':
    main()