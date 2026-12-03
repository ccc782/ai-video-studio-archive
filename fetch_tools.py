import urllib.request, os
base = r'C:\AI Video Studio工程参考'
urls = {
    '7z.7z': 'https://www.7-zip.org/a/7z2407-extra.7z',
    '7z2.7z': 'https://www.7-zip.org/a/7z2301-extra.7z',
}
for name, url in urls.items():
    path = os.path.join(base, name)
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=90) as r, open(path, 'wb') as o:
            data = r.read()
            o.write(data)
        print(name, len(data), data[:8].hex())
    except Exception as e:
        print(name, 'ERR', e)
