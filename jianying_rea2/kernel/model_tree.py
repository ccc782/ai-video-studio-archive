import os, io, time
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
ud=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\model-tree.txt'
w=io.open(out,'w',encoding='utf-8')

def tree(base, label, maxdepth=3):
    w.write(f'\n########## {label}  {base}\n')
    if not os.path.isdir(base): w.write('  (missing)\n'); return
    for dp,dn,fn in os.walk(base):
        rel=os.path.relpath(dp, base)
        depth=0 if rel=='.' else rel.count(os.sep)+1
        if depth>maxdepth: dn[:]=[]; continue
        files=[(os.path.getsize(os.path.join(dp,f)), f) for f in fn]
        tot=sum(s for s,_ in files)
        if not files and not dn: continue
        w.write(f'{"  "*depth}{os.path.basename(dp) or "."}/  [{len(files)} files, {tot/1048576:.1f} MB]\n')
        for s,f in sorted(files, reverse=True)[:6]:
            mt=time.strftime('%Y-%m-%d', time.localtime(os.path.getmtime(os.path.join(dp,f))))
            w.write(f'{"  "*(depth+1)}{f}  {s/1048576:.2f} MB  {mt}\n')
        if len(files)>6: w.write(f'{"  "*(depth+1)}... +{len(files)-6} more\n')

tree(os.path.join(app,'Resources','models'), 'APP/Resources/models')
tree(os.path.join(ud,'SupplysStore'), 'UD/SupplysStore', 3)
tree(os.path.join(ud,'Cache','effect','model'), 'UD/Cache/effect/model', 1)
tree(os.path.join(ud,'Cache','DynamicDownloader'), 'UD/Cache/DynamicDownloader', 2)
w.close()
print('ok', os.path.getsize(out))
