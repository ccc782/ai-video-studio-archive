import os, io, json, collections
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\effect'
out=r'C:\AI Video Studio工程参考\jianying_rea2\MATERIAL-INVENTORY.md'
rows=[]; errs=0
for rid in sorted(os.listdir(base)):
    p=os.path.join(base,rid)
    if not os.path.isdir(p): continue
    n=0; tot=0; cfg=None; idx=None
    for dp,dn,fn in os.walk(p):
        for f in fn:
            fp=os.path.join(dp,f)
            try: s=os.path.getsize(fp)
            except: continue
            n+=1; tot+=s
            if f=='config.json' and cfg is None: cfg=fp
            if f=='algorithmConfig.json' and idx is None: idx=fp
    info={}
    for fp in (cfg,idx):
        if not fp: continue
        try:
            j=json.load(open(fp,encoding='utf-8'))
            if isinstance(j,dict):
                info.update({k:v for k,v in j.items() if isinstance(v,(str,int,float,bool))})
        except: errs+=1
    rows.append((rid, n, tot, info.get('name') or info.get('title') or '', info.get('type') or info.get('effect_type') or ''))
rows.sort(key=lambda x:-x[2])
w=io.open(out,'w',encoding='utf-8')
w.write('# 本地素材库清单（Cache\\effect）\n\n')
w.write('素材包总数 **%d**，文件 **%d**，合计 **%.1f MB**\n\n' % (len(rows), sum(r[1] for r in rows), sum(r[2] for r in rows)/1048576))
w.write('| resource_id | 文件 | 大小 | 名称 | 类型 |\n|---|---|---|---|---|\n')
for rid,n,tot,name,typ in rows[:200]:
    w.write('| %s | %d | %.2f MB | %s | %s |\n' % (rid,n,tot/1048576,name,typ))
if len(rows)>200: w.write('\n（完整 %d 条见同目录 CSV）\n' % len(rows))
w.close()
# CSV 全量
import csv
with io.open(out.replace('.md','.csv'),'w',encoding='utf-8-sig',newline='') as f:
    cw=csv.writer(f); cw.writerow(['resource_id','files','bytes','name','type'])
    for r in rows: cw.writerow(r)
print('素材包 %d 个，文件 %d，%.1f MB，解析失败 %d' % (len(rows), sum(r[1] for r in rows), sum(r[2] for r in rows)/1048576, errs))
print('\nTop 10:')
for rid,n,tot,name,typ in rows[:10]:
    print('  %-16s %4d 文件 %7.2f MB  %s %s' % (rid,n,tot/1048576,name,typ))
