import base64,sys
d=open(sys.argv[1],'rb').read()
B=set(b'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=')
i=d.find(b'jCoLpUIKIEMJRowNKEwiR')
a=i
while a>0 and d[a-1] in B: a-=1
e=i
while e<len(d) and d[e] in B: e+=1
print('segment',a,e,'len',e-a)
print('before',d[a-16:a].hex(),'after',d[e:e+8].hex())
s=d[a:e]
for pad in range(4):
    try:
        raw=base64.b64decode(s+b'='*pad)
    except Exception as ex:
        continue
    for enc in ('utf-8','gbk','utf-16le','latin1'):
        try:
            t=raw.decode(enc)
            cn=sum(1 for c in t if '\u4e00'<=c<='\u9fff')
            print('pad',pad,'enc',enc,'bytes',len(raw),'cn',cn)
            if cn>20:
                print(t[:3000]); sys.exit()
        except Exception: pass
print('HEAD RAW',s[:80],raw[:80].hex())
