import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\draft_info.json'
j=json.load(open(p,encoding='utf-8'))
fps=j.get('fps'); frame=1e6/fps
print('canvas=%s fps=%s frame=%.4f us duration=%s (%.3f s)' % (j.get('canvas_config'), fps, frame, j.get('duration'), (j.get('duration') or 0)/1e6))
print('top keys:', len(j), 'materials tables:', len(j.get('materials') or {}))
for t in j.get('tracks') or []:
    segs=t.get('segments') or []
    if not segs: continue
    st=sorted((s['target_timerange']['start'], s['target_timerange']['duration']) for s in segs)
    gaps=[st[i+1][0]-(st[i][0]+st[i][1]) for i in range(len(st)-1)]
    def off(v):
        f=round(v/frame); return v-f*frame
    bo=[abs(off(s)) for s,d in st]+[abs(off(s+d)) for s,d in st]
    do=[abs(d-round(d/frame)*frame) for s,d in st]
    print('\n track=%-7s segs=%3d' % (t.get('type'), len(segs)))
    print('   间隙: 非零 %d/%d  min=%s max=%s 样本=%s' % (sum(1 for g in gaps if g), len(gaps), min(gaps), max(gaps), gaps[:5]))
    print('   边界帧偏差 max=%.2f us  mean=%.3f  >1us: %d/%d' % (max(bo), sum(bo)/len(bo), sum(1 for x in bo if x>1), len(bo)))
    print('   时长帧偏差 max=%.2f us  >1us: %d' % (max(do), sum(1 for x in do if x>1)))
    print('   合计=%d us  draft.duration=%s' % (sum(d for s,d in st), j.get('duration')))
    print('   前4段:', st[:4])
# 源区间与速度
print('\n=== 源区间/速度抽样 ===')
for t in j.get('tracks') or []:
    if t.get('type')!='video': continue
    for s in (t.get('segments') or [])[:6]:
        sr=s.get('source_timerange') or {}
        sp=s.get('speed')
        print('  target=%s..%s  source=%s..%s  speed=%s' % (
          s['target_timerange']['start'], s['target_timerange']['start']+s['target_timerange']['duration'],
          sr.get('start'), (sr.get('start') or 0)+(sr.get('duration') or 0), sp))
