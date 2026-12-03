import os, collections
root=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
# lua
top=collections.Counter()
for dp,dn,fn in os.walk(root):
    for f in fn:
        if f.lower().endswith('.lua'):
            top['/'.join(os.path.relpath(os.path.join(dp,f),root).split(os.sep)[:3])]+=1
print('=== lua 分布 top 8 ==='); [print(f'  {v:4d} {k}') for k,v in top.most_common(8)]
# h5 面板（有 static/js 的资源目录）
print('\n=== Resources 下自带 web 前端的目录（有 static/js 或 index.html）===')
rows=[]
for d in sorted(os.listdir(os.path.join(root,'Resources'))):
    p=os.path.join(root,'Resources',d)
    if not os.path.isdir(p): continue
    js=0; total=0; html=0
    for dp,dn,fn in os.walk(p):
        for f in fn:
            fp=os.path.join(dp,f); s=os.path.getsize(fp)
            if f.endswith('.js'): js+=1; total+=s
            if f.endswith('.html'): html+=1
    if js: rows.append((total,js,html,d))
for total,js,html,d in sorted(rows, reverse=True)[:14]:
    print(f'  {total/1048576:6.2f} MB  js={js:3d} html={html:2d}  {d}')
