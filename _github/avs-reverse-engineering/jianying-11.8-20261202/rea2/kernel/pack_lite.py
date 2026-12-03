import os, zipfile, time
root=r'C:\AI Video Studio工程参考'
outdir=os.path.join(root,'jianying-rea-package')
stamp=time.strftime('%Y%m%d')
srcs=[os.path.join(root,'jianying_rea'), os.path.join(root,'jianying_rea2')]
EXCL_DIRS=('_scratch','out','samples','drafts','draft_scratch','__pycache__','qml-extracted')
EXCL_NAMES=('evidence-canvas-agent.json','evidence-app-server.json','native-exports-videoeditor.json')
ALLOW={'.md','.py','.qml','.frag','.vert','.xshader','.material','.mesh','.scene','.yaml','.txt','.json'}
MAX=1024*1024
zp=os.path.join(outdir, f'jianying-rea-lite-{stamp}.zip')
n=0; tot=0
with zipfile.ZipFile(zp,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for src in srcs:
        base=os.path.basename(src)
        for dp,dn,fn in os.walk(src):
            dn[:]=[d for d in dn if d not in EXCL_DIRS]
            for f in fn:
                if f in EXCL_NAMES: continue
                e=os.path.splitext(f)[1].lower()
                if e not in ALLOW: continue
                p=os.path.join(dp,f)
                try: s=os.path.getsize(p)
                except: continue
                if s>MAX: continue
                z.write(p, os.path.join(base, os.path.relpath(p,src)))
                n+=1; tot+=s
print('%-34s 文件 %5d  原始 %6.1f MB  压缩后 %5.1f MB' % (os.path.basename(zp), n, tot/1048576, os.path.getsize(zp)/1048576))
# 校验三个包
for f in sorted(os.listdir(outdir)):
    p=os.path.join(outdir,f)
    try:
        with zipfile.ZipFile(p) as z:
            bad=z.testzip()
            print('  %-36s %7.1f MB  %5d 条目  %s' % (f, os.path.getsize(p)/1048576, len(z.namelist()), 'OK' if bad is None else 'BAD:'+str(bad)))
    except Exception as ex:
        print('  %-36s 校验失败 %s' % (f, ex))
