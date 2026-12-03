import zlib, json, binascii
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config\crypto_key_store.dat'
b=open(p,'rb').read()
print('size', len(b), 'head', binascii.hexlify(b[:8]).decode())
for off in (0,4,8):
    try:
        d=zlib.decompress(b[off:])
        print('== zlib ok at offset', off, 'len', len(d))
        try:
            j=json.loads(d.decode('utf-8'))
            print('JSON keys:', list(j)[:40] if isinstance(j,dict) else type(j))
            print(json.dumps(j, ensure_ascii=False)[:3000])
        except Exception as e:
            print('not json:', e); print(d[:800])
        break
    except Exception as e:
        print('zlib fail at', off, e)
