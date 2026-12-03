import json, io, os
d=r'C:\AI Video Studio工程参考\jianying_rea2\security'
out=os.path.join(d,'EXPORT-NAMES.md')
w=io.open(out,'w',encoding='utf-8')
order=['gp','gpShell','gpHackerProc','metasecml','VESafeGuard','ttheif_dec']
for n in order:
    p=os.path.join(d,f'exports-{n}.json')
    if not os.path.exists(p): continue
    j=json.load(open(p,encoding='utf-8-sig'))
    ex=j.get('normalized_result',{}).get('exports') or []
    names=[]
    for x in ex:
        if isinstance(x,dict):
            names.append(x.get('name') or x.get('function') or x.get('symbol') or str(x)[:60])
        else: names.append(str(x))
    names=[x for x in names if x]
    w.write(f'\n## {n}.dll  导出 {len(names)} 个\n\n```\n')
    for x in names[:400]: w.write(x+'\n')
    if len(names)>400: w.write(f'... 共 {len(names)}\n')
    w.write('```\n')
w.close()
print('written', os.path.getsize(out))
