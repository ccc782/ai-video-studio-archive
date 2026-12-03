import re, os
f = r'C:\Users\xinwang\Downloads\Edigent-Setup-1.0.0.exe'
pats = [b'Nullsoft', b'NSIS', b'nsis', b'Inno Setup', b'InnoSetup', b'Electron',
        b'electron', b'7-Zip', b'7z', b'WiX', b'MSI', b'InstallShield', b'WixSharp',
        b'Squirrel', b'app.asar', b'$PLUGINSDIR', b'Edigent', b'.NET', b'python.exe',
        b'python3', b'PyInstaller', b'MEI', b'AutoIt', b'Banner', b'=!CS', b'!<arch>']
hits = {p: 0 for p in pats}
first = {}
size = 0
with open(f, 'rb') as fh:
    while True:
        chunk = fh.read(4 * 1024 * 1024)
        if not chunk:
            break
        size += len(chunk)
        for p in pats:
            c = chunk.count(p)
            if c:
                hits[p] += c
                if p not in first:
                    first[p] = size - len(chunk) + chunk.find(p)
print('size', size)
for p in pats:
    if hits[p]:
        print('%-18r %8d  first@%d' % (p, hits[p], first.get(p, 0)))
