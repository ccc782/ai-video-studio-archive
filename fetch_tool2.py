import urllib.request, os, zipfile, io
base = r'C:\AI Video Studio工程参考'
targets = {
    'inno7-unpack': 'https://github.com/bahlaivlad/inno7-unpack/archive/refs/heads/main.zip',
}
for name, url in targets.items():
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        data = urllib.request.urlopen(req, timeout=60).read()
        z = zipfile.ZipFile(io.BytesIO(data))
        out = os.path.join(base, name)
        z.extractall(out)
        print(name, 'OK', len(data))
        for n in z.namelist():
            print('  ', n)
    except Exception as e:
        print(name, 'ERR', e)
