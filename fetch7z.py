import urllib.request, os
base = r'C:\AI Video Studio工程参考'
urls = {
    '7z2606-extra.7z': 'https://github.com/ip7z/7zip/releases/download/26.06/7z2606-extra.7z',
}
for name, url in urls.items():
    path = os.path.join(base, name)
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as o:
            data = r.read()
            o.write(data)
        print(name, len(data), data[:8].hex())
    except Exception as e:
        print(name, 'ERR', e)
