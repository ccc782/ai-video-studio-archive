import os, io
root=r'C:\AI Video Studio工程参考'
targets=['jianying_rea','jianying_rea2','jianying-rea-package']
out=io.open(os.path.join(root,'jianying_rea2','kernel','_scratch','paths.txt'),'w',encoding='utf-8')
for t in targets:
    p=os.path.join(root,t)
    if not os.path.isdir(p): 
        print(t,'缺失'); continue
    n=0; tot=0; subs=[]
    for d in sorted(os.listdir(p)):
        dp=os.path.join(p,d)
        if os.path.isdir(dp):
            c=sum(len(f) for _,_,f in os.walk(dp))
            s=sum(os.path.getsize(os.path.join(dp2,f)) for dp2,_,fn in os.walk(dp) for f in fn)
            subs.append((d,c,s))
            n+=c; tot+=s
        elif os.path.isfile(dp):
            n+=1; tot+=os.path.getsize(dp)
    print('\n=== %s  %d 文件  %.1f MB' % (t, n, tot/1048576))
    for d,c,s in sorted(subs, key=lambda x:-x[2])[:14]:
        print('   %-34s %5d files %8.1f MB' % (d,c,s/1048576))
    out.write('%s %d %d\n' % (t,n,tot))
out.close()
