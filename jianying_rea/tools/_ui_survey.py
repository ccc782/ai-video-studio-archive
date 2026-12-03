import os, collections
roots=[r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552']
exts=collections.Counter(); size=collections.Counter(); big=[]
names=collections.Counter()
for root in roots:
    for dp,dn,fn in os.walk(root):
        for f in fn:
            p=os.path.join(dp,f)
            e=os.path.splitext(f)[1].lower() or '(noext)'
            try: s=os.path.getsize(p)
            except: s=0
            exts[e]+=1; size[e]+=s
            names[e]=names.get(e,0)
            if e in ('.qml','.qmlc','.rcc','.js','.html','.pak','.json') and s>200000:
                big.append((s,p))
print('=== 按扩展名（数量 / MB）===')
for e,c in exts.most_common(18):
    print(f'{e:10s} {c:7d}  {size[e]/1048576:9.2f} MB')
print('\n=== .qml/.qmlc/.rcc/.html 明细 ===')
for e in ('.qml','.qmlc','.rcc','.html'):
    print(f'{e}: {exts.get(e,0)} 个')
print('\n=== 大文件 (>200KB, js/html/pak/json) top 12 ===')
for s,p in sorted(big, reverse=True)[:12]:
    print(f'{s/1048576:8.2f} MB  {p[len(roots[0])+1:]}')
