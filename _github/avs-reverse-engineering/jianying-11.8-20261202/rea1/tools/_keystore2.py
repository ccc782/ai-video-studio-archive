import zlib, re, binascii
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config\crypto_key_store.dat'
b=open(p,'rb').read()
d=zlib.decompress(b[4:])
print('decompressed', len(d), 'bytes')
# extract uris: b'uri\x00' + 4-byte LE length + data
uris=[]
for m in re.finditer(rb'uri\x00', d):
    off=m.end()
    if off+4>len(d): continue
    ln=int.from_bytes(d[off:off+4],'little')
    if 0<ln<512 and off+4+ln<=len(d):
        s=d[off+4:off+4+ln]
        try: uris.append(s.decode('utf-8'))
        except: pass
print('uris:', len(uris))
for u in uris: print(' ', u)
# keys
keys=[]
for m in re.finditer(rb'cipher_key\x00', d):
    off=m.end()
    if off+5+16<=len(d):
        ln=int.from_bytes(d[off+1:off+5],'little')
        if ln==16:
            keys.append(d[off+5:off+21].hex())
print('keys:', len(keys))
for i,k in enumerate(keys): print(' ', i, k)
