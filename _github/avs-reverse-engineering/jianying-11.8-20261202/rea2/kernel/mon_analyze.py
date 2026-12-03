import json, io, os, collections
p=r'C:\AI Video Studio工程参考\jianying_rea2\monitor.jsonl'
recs=[]
for line in open(p,encoding='utf-8',errors='ignore'):
    line=line.strip()
    if line:
        try: recs.append(json.loads(line))
        except: pass
print('记录 %d 条 / %s → %s' % (len(recs), recs[0]['t'], recs[-1]['t']))
# 文件变化按分钟聚合，看操作节奏
bymin=collections.Counter()
dirs=collections.Counter()
for r in recs:
    for f in r.get('files',[]) or []:
        bymin[r['t'][:5]] += 1
        dirs[os.path.dirname(f['path']) or '(root)'] += 1
print('\n=== 每分钟文件变更数（操作节奏）===')
for k in sorted(bymin): print('  %s  %s' % (k, '#'*min(60,bymin[k])))
print('\n=== 变化目录 Top 20 ===')
for d,c in dirs.most_common(20): print('  %-56s %d' % (d,c))
