import os, hashlib, io, time, zipfile
outdir=r'C:\AI Video Studio工程参考\jianying-rea-package'
lines=[]
lines.append('剪映 11.6.0.14552 逆向交付包  MANIFEST')
lines.append('生成时间: %s' % time.strftime('%Y-%m-%d %H:%M:%S'))
lines.append('')
for f in sorted(os.listdir(outdir)):
    p=os.path.join(outdir,f)
    if not f.endswith('.zip'): continue
    h=hashlib.sha256(open(p,'rb').read()).hexdigest()
    with zipfile.ZipFile(p) as z:
        n=len(z.namelist())
    lines.append('%s' % f)
    lines.append('  size    : %.1f MB' % (os.path.getsize(p)/1048576))
    lines.append('  entries : %d' % n)
    lines.append('  sha256  : %s' % h)
    lines.append('')
# 包内文档清单（从 full 包里读）
with zipfile.ZipFile(os.path.join(outdir,[x for x in os.listdir(outdir) if x.startswith('jianying-rea-lite')][0])) as z:
    mds=[n for n in z.namelist() if n.endswith('.md')]
lines.append('lite 包内文档 %d 份：' % len(mds))
for m in sorted(mds): lines.append('  '+m)
io.open(os.path.join(outdir,'MANIFEST.txt'),'w',encoding='utf-8').write('\n'.join(lines))
print('\n'.join(lines[:22]))
