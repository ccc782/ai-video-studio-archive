import json, io, os, collections
p=r'C:\AI Video Studio工程参考\jianying_rea2\monitor.jsonl'
if not os.path.exists(p): raise SystemExit('日志不存在')
recs=[]
for line in open(p,encoding='utf-8',errors='ignore'):
    line=line.strip()
    if not line: continue
    try: recs.append(json.loads(line))
    except: pass
print('记录 %d 条，时间 %s → %s' % (len(recs), recs[0]['t'], recs[-1]['t']))
# 1) 窗口变化序列
print('\n=== 界面切换序列 ===')
prev=None
for r in recs:
    sig=[(w.get('pid'),w.get('class'),w.get('title')) for w in r.get('windows',[])]
    key=tuple((c,t) for _,c,t in sig)
    if key!=prev:
        print('  %s  %s' % (r['t'], [(c,t[:24]) for _,c,t in sig if 'QMLTYPE' in (c or '') or '剪映' in (t or '')]))
        prev=key
# 2) 模块数变化
print('\n=== 模块数变化 ===')
for r in recs:
    for d in r.get('mod_delta',[]) or []: print('  %s  %s' % (r['t'], d))
# 3) 新进程
print('\n=== 新进程 ===')
seen=set()
for r in recs:
    for n in r.get('new_proc',[]) or []:
        if n not in seen: seen.add(n); print('  %s  %s' % (r['t'], n))
# 4) 文件变化按目录聚合
print('\n=== 文件变化（按目录聚合）===')
dirs=collections.Counter(); files=collections.Counter()
for r in recs:
    for f in r.get('files',[]) or []:
        path=f['path']; d=os.path.dirname(path) or '(root)'
        dirs[d]+=1; files[path]+=1
for d,c in dirs.most_common(25): print('  %-52s %d 次' % (d, c))
print('\n=== 变化最频繁的文件 ===')
for f,c in files.most_common(20): print('  %-64s %d 次' % (f, c))
