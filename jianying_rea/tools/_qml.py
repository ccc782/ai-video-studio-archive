import os, collections
root=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
d=collections.Counter(); total=0; files=[]
for dp,dn,fn in os.walk(root):
    for f in fn:
        if f.lower().endswith('.qml'):
            rel=os.path.relpath(os.path.join(dp,f), root)
            top='/'.join(rel.split(os.sep)[:2])
            s=os.path.getsize(os.path.join(dp,f))
            d[top]+=1; total+=s; files.append((s,rel))
print('qml 文件', sum(d.values()), '总计 %.2f MB'%(total/1048576))
for k,v in d.most_common(20): print(f'  {v:4d}  {k}')
print('\n=== 最大的 12 个 ===')
for s,r in sorted(files, reverse=True)[:12]: print(f'  {s:7d}  {r}')
