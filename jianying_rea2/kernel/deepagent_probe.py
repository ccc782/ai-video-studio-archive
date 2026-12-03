import os, io, zlib, lzma, bz2, math, collections
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\deepagent\deepagent.db'
b=open(p,'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\deepagent-probe.md'
w=io.open(out,'w',encoding='utf-8')
w.write('# deepagent.db 探测\n\n')
w.write('size %d\n' % len(b))
w.write('head32 %s\n\n' % b[:32].hex())
w.write('| 尝试 | 结果 |\n|---|---|\n')
for name,fn in (('zlib',zlib.decompress),('lzma',lzma.decompress),('bz2',bz2.decompress)):
    try:
        d=fn(b); w.write('| %s(whole) | OK %d B |\n' % (name,len(d)))
    except Exception as e:
        w.write('| %s(whole) | fail %s |\n' % (name, str(e)[:40]))
for skip in (1,2,4,8,16,32,64,256,1024,4096,8192):
    try:
        d=zlib.decompress(b[skip:]); w.write('| zlib(skip=%d) | OK %d B |\n' % (skip, len(d)))
    except Exception: pass
w.write('| has SQLite header | %s |\n' % str(b.find(b'SQLite format 3')>=0))
c=collections.Counter(b); H=-sum(v/len(b)*math.log2(v/len(b)) for v in c.values())
w.write('| entropy | %.3f |\n' % H)
w.write('| size mod 4096 | %d |\n' % (len(b)%4096))
w.write('| size mod 1024 | %d |\n' % (len(b)%1024))
w.write('\n## head 256 hex\n```\n')
for i in range(0,min(256,len(b)),32):
    w.write('%06x  %s  %s\n' % (i, b[i:i+32].hex(), ''.join(chr(x) if 32<=x<127 else '.' for x in b[i:i+32])))
w.write('```\n')
w.close()
print(open(out,encoding='utf-8').read()[:2000])
