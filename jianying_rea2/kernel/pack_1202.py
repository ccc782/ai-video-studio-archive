import os, zipfile, time
root=r'C:\AI Video Studio工程参考'
outdir=os.path.join(root,'jianying-rea-package')
stamp='20261202'
srcs=[os.path.join(root,'jianying_rea'), os.path.join(root,'jianying_rea2')]
EXCL_DIRS=('_scratch','out','samples','drafts','draft_scratch','__pycache__','materials-test')
EXCL_NAMES=('evidence-canvas-agent.json','evidence-app-server.json','native-exports-videoeditor.json')
ALLOW={'.md','.py','.qml','.frag','.vert','.xshader','.material','.mesh','.scene','.yaml','.txt','.json','.mjs','.csv'}
MAX=1024*1024
# lite：文档+脚本+源码
zp=os.path.join(outdir, f'jianying-rea-lite-{stamp}.zip')
n=0; tot=0
with zipfile.ZipFile(zp,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    z.write(os.path.join(root,'剪映逆向-INDEX.md'),'剪映逆向-INDEX.md')
    for src in srcs:
        base=os.path.basename(src)
        for dp,dn,fn in os.walk(src):
            dn[:]=[d for d in dn if d not in EXCL_DIRS and d!='materials']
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
print('lite: %d 文件 %.1f MB -> %.1f MB' % (n, tot/1048576, os.path.getsize(zp)/1048576))
# full：全部（除 materials-test）
zf=os.path.join(outdir, f'jianying-rea-full-{stamp}.zip')
n2=0; t2=0
with zipfile.ZipFile(zf,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    z.write(os.path.join(root,'剪映逆向-INDEX.md'),'剪映逆向-INDEX.md')
    for src in srcs:
        base=os.path.basename(src)
        for dp,dn,fn in os.walk(src):
            dn[:]=[d for d in dn if d!='materials-test']
            for f in fn:
                p=os.path.join(dp,f)
                try:
                    z.write(p, os.path.join(base, os.path.relpath(p,src))); n2+=1; t2+=os.path.getsize(p)
                except: pass
print('full: %d 文件 %.1f MB -> %.1f MB' % (n2, t2/1048576, os.path.getsize(zf)/1048576))
