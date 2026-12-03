import os, io, re, zlib, hashlib, time
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
t0=time.time()
res=[]
def try_stream(i, wbits):
    data=b[i:i+16*1024*1024]
    try:
        d=zlib.decompressobj(wbits)
        out=d.decompress(data)
        if not d.eof:
            out+=d.flush()
        if not d.eof: return None
        consumed=len(data)-len(d.unused_data) if d.unused_data else 0
        return out, consumed
    except Exception:
        return None
starts_gz=[m.start() for m in re.finditer(rb'\x1f\x8b\x08', b)]
starts_zl=[m.start() for m in re.finditer(rb'\x78(?:\x9c|\x01|\xda|\x5e)', b)]
print('gzip 候选 %d, zlib 候选 %d' % (len(starts_gz), len(starts_zl)))
ok=0; qml=0; total=0; samples=[]
for i in starts_gz:
    r=try_stream(i, 31)
    if not r: continue
    out,cons=r
    ok+=1; total+=len(out)
    if b'import QtQuick' in out or b'import Qt' in out:
        qml+=1
        if len(samples)<5: samples.append(('gzip',i,len(out),out[:80]))
print('gzip 解压成功 %d，其中含 import 的 %d，解出 %.1f MB，用时 %.1fs' % (ok,qml,total/1048576,time.time()-t0))
for s in samples: print('  ', s[0], hex(s[1]), s[2], s[3])
