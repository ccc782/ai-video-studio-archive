import base64,sys
lines=[l.strip() for l in open(sys.argv[1],encoding='utf-8') if len(l.strip())>1000]
print('long lines:',len(lines),[len(x) for x in lines[:5]])
for i,s in enumerate(lines):
    if len(s)%4: s=s[:len(s)//4*4]
    try:
        d=base64.b64decode(s,validate=False)
    except Exception as e:
        print(i,'b64 err',e); continue
    print('---',i,'decoded bytes',len(d),'head',d[:24].hex())
    for enc in ('utf-8','utf-16le','gbk'):
        try:
            t=d.decode(enc)
            print('ENC',enc,repr(t[:1500]))
            break
        except Exception as e: pass
