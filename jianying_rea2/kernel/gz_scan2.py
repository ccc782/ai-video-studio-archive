import os, zlib, time, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
print('count 1f8b =', b.count(b'\x1f\x8b'))
def try_stream(i, wbits, cap=12*1024*1024):
    data=b[i:i+cap]
    try:
        d=zlib.decompressobj(wbits)
        out=d.decompress(data)
        if not d.eof:
            out += d.flush()
        return (out, d.eof)
    except Exception:
        return None
gz=[m.start() for m in re.finditer(rb'\x1f\x8b', b)]
t0=time.time(); okg=0; feas=[]
for i in gz:
    r=try_stream(i,31)
    if r and r[1]:
        okg+=1
        if b'import Qt' in r[0] or len(r[0])>2000: feas.append((i,len(r[0])))
print('gzip 段 %d / 完整解出 %d / 候选 %d / %.1fs' % (len(gz), okg, len(feas), time.time()-t0))
for i,l in feas[:8]: print('   0x%08x %d' % (i,l))
zl=[m.start() for m in re.finditer(rb'\x78(?:\x9c|\xda|\x01)', b)]
print('zlib 候选', len(zl))
t0=time.time(); okz=0; fz=[]
for i in zl[:3000]:
    r=try_stream(i,15)
    if r and r[1]:
        okz+=1
        if b'import Qt' in r[0] or len(r[0])>2000: fz.append((i,len(r[0])))
print('抽样3000: 完整解出 %d / 候选 %d / %.1fs' % (okz, len(fz), time.time()-t0))
for i,l in fz[:8]: print('   0x%08x %d' % (i,l))
