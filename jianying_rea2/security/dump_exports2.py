import json, io, os, re
d=r'C:\AI Video Studio工程参考\jianying_rea2\security'
out=os.path.join(d,'SECURITY-API.md')
w=io.open(out,'w',encoding='utf-8')
for n in ('gp','gpShell','gpHackerProc','metasecml','VESafeGuard','ttheif_dec'):
    p=os.path.join(d,f'exports-{n}.json')
    if not os.path.exists(p): continue
    j=json.load(open(p,encoding='utf-8-sig'))
    ex=j.get('normalized_result',{}).get('exports') or []
    named=[]; unnamed=0
    for x in ex:
        if isinstance(x,dict):
            nm=x.get('name')
            if nm: named.append(nm)
            else: unnamed+=1
        else:
            s=str(x)
            if re.match(r'^[A-Za-z]', s): named.append(s)
            else: unnamed+=1
    real=[x for x in named if not x.startswith('_')]
    w.write(f'\n## {n}  导出总数 {len(ex)}  (有名 {len(named)}, 仅序号 {unnamed})\n')
    w.write(f'### 非下划线开头（真实 API）{len(real)} 个\n```\n')
    for x in real[:300]: w.write(x+'\n')
    w.write('```\n')
w.close()
print(open(out,encoding='utf-8').read()[:4000])
