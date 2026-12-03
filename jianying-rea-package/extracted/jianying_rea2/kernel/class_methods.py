import json, collections
p=r'C:\AI Video Studio工程参考\jianying_rea\rea\native-exports-videoeditor.json'
j=json.load(open(p,encoding='utf-8-sig'))
names=[ (x.get('name') or '') for x in j['normalized_result']['exports'] if isinstance(x,dict)]
names=[n for n in names if n]
def methods_of(cls):
    out=[]
    for n in names:
        q=n.lstrip('?').split('@@')[0].split('@')
        if len(q)>=2 and q[1]==cls: out.append(q[0])
    return sorted(set(out))
for cls in ('VeTimelineWrapper','MultiChoiceClient','DraftQuery','PlayerWin','MultiTimelineContext','MultiTimelineCommonResult','Draft'):
    ms=methods_of(cls)
    print(f'\n=== {cls} ({len(ms)} 方法) ===')
    for m in ms[:40]: print('   ', m)
