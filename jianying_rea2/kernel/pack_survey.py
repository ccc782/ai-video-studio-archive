import os, collections
roots={
 'jianying_rea (第一轮)': r'C:\AI Video Studio工程参考\jianying_rea',
 'jianying_rea2 (第二轮)': r'C:\AI Video Studio工程参考\jianying_rea2',
}
for label,root in roots.items():
    if not os.path.isdir(root): 
        print(label,'missing'); continue
    n=0; total=0; byext=collections.Counter(); big=[]
    for dp,dn,fn in os.walk(root):
        for f in fn:
            p=os.path.join(dp,f)
            try: s=os.path.getsize(p)
            except: continue
            n+=1; total+=s
            e=os.path.splitext(f)[1].lower() or '(noext)'
            byext[e]+=s
            if s>3*1024*1024: big.append((s,p.replace(root+'\\','')))
    print('\n=== %s ===' % label)
    print('文件 %d 个，总计 %.1f MB' % (n, total/1048576))
    print('按类型 MB:', {k: round(v/1048576,1) for k,v in byext.most_common(8)})
    print('大文件(>3MB):')
    for s,p in sorted(big, reverse=True)[:12]:
        print('   %7.1f MB  %s' % (s/1048576, p))
