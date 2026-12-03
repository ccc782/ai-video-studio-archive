import base64,sys
d=open(sys.argv[1],'rb').read()
i=d.find(b'jCoLpUIKIEMJRowNKEwiR')
print('found at',i)
print('context before:',d[max(0,i-60):i].hex())
# 尝试所有起点偏移
for off in range(0,8):
    p=i-off
    if p<0: continue
    seg=d[p:]
    # 只取连续 base64 字符
    j=0
    while j<len(seg) and chr(seg[j]) in 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=': j+=1
    s=seg[:j]
    if len(s)<100: continue
    try:
        raw=base64.b64decode(s[:len(s)//4*4])
    except Exception as e:
        continue
    for enc in ('utf-8','gbk','utf-16le'):
        try:
            t=raw.decode(enc)
            if any('\u4e00'<=c<='\u9fff' for c in t[:200]):
                print('OFFSET',off,'ENC',enc,'LEN',len(t))
                print(t[:1500]); break
        except Exception: pass
