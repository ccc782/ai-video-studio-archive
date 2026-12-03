import os, io
roots=[r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552',
       r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data']
kw=['粗剪素材','上下分屏','B-roll','轨道整理','抖音视频搜索','智能初剪','素材推荐']
encs=[('utf8',lambda s:s.encode('utf-8')), ('utf16',lambda s:s.encode('utf-16-le'))]
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ball-locate.txt'
w=io.open(out,'w',encoding='utf-8')
hits={}
scanned=0
for root in roots:
    for dp,dn,fn in os.walk(root):
        for f in fn:
            p=os.path.join(dp,f)
            try:
                if os.path.getsize(p)>80_000_000: continue
                b=open(p,'rb').read()
            except: continue
            scanned+=1
            for k in kw:
                for enc,tf in encs:
                    t=tf(k)
                    i=b.find(t)
                    if i>=0:
                        hits.setdefault((k,enc),[]).append((p,i))
w.write(f'扫描 {scanned} 个文件\n')
for (k,enc),lst in sorted(hits.items()):
    w.write(f'\n== {k} [{enc}]  {len(lst)} 处\n')
    for p,i in lst[:6]:
        rel=p.replace(roots[0],'<APP>').replace(roots[1],'<UD>')
        w.write(f'   {rel}  @0x{i:x}\n')
w.close()
print('scanned', scanned, '| hit groups', len(hits))
