import os, zipfile, time
root=r'C:\AI Video Studio工程参考'
outdir=os.path.join(root,'jianying-rea-package')
os.makedirs(outdir, exist_ok=True)
stamp=time.strftime('%Y%m%d')
srcs=[os.path.join(root,'jianying_rea'), os.path.join(root,'jianying_rea2')]
BIG=3*1024*1024

def pack(zip_path, skip_big):
    n=0; total=0; compressed=0
    with zipfile.ZipFile(zip_path,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for src in srcs:
            base=os.path.basename(src)
            for dp,dn,fn in os.walk(src):
                for f in fn:
                    p=os.path.join(dp,f)
                    try: s=os.path.getsize(p)
                    except: continue
                    if skip_big and s>BIG: continue
                    arc=os.path.join(base, os.path.relpath(p,src))
                    z.write(p, arc)
                    n+=1; total+=s
    compressed=os.path.getsize(zip_path)
    return n,total,compressed

for name,skip in ((f'jianying-rea-full-{stamp}.zip',False), (f'jianying-rea-docs-{stamp}.zip',True)):
    zp=os.path.join(outdir,name)
    t0=time.time()
    n,tot,comp=pack(zp,skip)
    print('%-34s 文件 %5d  原始 %7.1f MB  压缩后 %6.1f MB  %.0fs' % (name, n, tot/1048576, comp/1048576, time.time()-t0))
print('\n输出目录:', outdir)
for f in sorted(os.listdir(outdir)):
    print('  %-36s %7.1f MB' % (f, os.path.getsize(os.path.join(outdir,f))/1048576))
