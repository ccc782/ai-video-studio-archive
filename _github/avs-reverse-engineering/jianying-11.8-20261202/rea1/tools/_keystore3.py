import zlib, re
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config\crypto_key_store.dat'
d=zlib.decompress(open(p,'rb').read()[4:])
uris=[]
for m in re.finditer(rb'uri\x00', d):
    off=m.end()
    if off+4>len(d): continue
    ln=int.from_bytes(d[off:off+4],'little')
    if 0<ln<512 and off+4+ln<=len(d):
        try: uris.append(d[off+4:off+4+ln].decode('utf-8'))
        except: pass
print('total uris', len(uris))
print('draft-related:', [u for u in uris if 'draft' in u.lower() or 'project' in u.lower()])
import collections
print('prefixes:', collections.Counter(u.split('/')[2] if u.count('/')>2 else u.split('/')[1] for u in uris))
print('all non-cache uris:')
for u in uris:
    if '/Cache/' not in u: print('  ', u)
