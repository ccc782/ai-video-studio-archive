import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\draft_info.json'
j=json.load(open(p,encoding='utf-8'))
tracks={}
for t in j.get('tracks') or []:
    if t.get('segments'): tracks.setdefault(t.get('type'), []).append(t)
vid=[(s['target_timerange']['start'], s['target_timerange']['start']+s['target_timerange']['duration']) for s in tracks['video'][0]['segments']]
txt=[(s['target_timerange']['start'], s['target_timerange']['start']+s['target_timerange']['duration']) for s in tracks['text'][0]['segments']]
vset=set()
for a,b in vid:
    vset.add(a); vset.add(b)
def near(v,tol=2): return any(abs(v-x)<=tol for x in vset)
print('视频切点 %d 个' % len(vset))
print('字幕 %d 条 | start 落切点 %d | end 落切点 %d' % (len(txt), sum(1 for a,b in txt if near(a)), sum(1 for a,b in txt if near(b))))
for ty in ('audio',):
    for k,tl in enumerate(tracks.get(ty, [])):
        au=[(s['target_timerange']['start'], s['target_timerange']['start']+s['target_timerange']['duration']) for s in tl['segments']]
        print('%s 轨#%d 段 %d | start落切点 %d | end落切点 %d' % (ty,k,len(au), sum(1 for a,b in au if near(a)), sum(1 for a,b in au if near(b))))
frame=1e6/30
print('\n主轨前 8 段: target_start / frame号 / 时长 / 源区间')
for i,s in enumerate(tracks['video'][0]['segments'][:8]):
    tt=s['target_timerange']; sr=s.get('source_timerange') or {}
    print('  %2d  %9d  f=%8.3f  dur=%8d  src=%9s..%-9s speed=%s' % (
        i, tt['start'], tt['start']/frame, tt['duration'], sr.get('start'), (sr.get('start') or 0)+(sr.get('duration') or 0), s.get('speed')))
