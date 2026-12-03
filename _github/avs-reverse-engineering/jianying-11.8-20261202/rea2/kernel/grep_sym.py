import json, re, collections
p=r'C:\AI Video Studio工程参考\jianying_rea\rea\native-exports-videoeditor.json'
j=json.load(open(p,encoding='utf-8-sig'))
names=[]
for x in j['normalized_result']['exports']:
    if isinstance(x,dict): names.append(x.get('name') or '')
    else: names.append(str(x))
names=[n for n in names if n]
kw=['snap','magnet','adhere','align','ruler','timeline','tick','scale_time','pixel','zoom','track','playhead','cursor','marker','gap','ripple','insert','split','trim','drag','drop','hit','select','waveform','thumbnail','scroll','viewport','layout']
hit=collections.defaultdict(set)
for n in names:
    low=n.lower()
    for k in kw:
        if k in low:
            hit[k].add(n)
for k in kw:
    s=hit[k]
    if not s: continue
    print(f'\n=== {k} : {len(s)} 个符号 ===')
    for n in sorted(s)[:14]:
        print('  ', n[:150])
