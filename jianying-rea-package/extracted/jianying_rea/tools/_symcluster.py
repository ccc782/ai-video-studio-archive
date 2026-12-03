import json, collections
p=r'C:\AI Video Studio工程参考\jianying_rea\rea\native-exports-videoeditor.json'
j=json.load(open(p,encoding='utf-8-sig'))
e=j['normalized_result']['exports']
names=[]
for x in e:
    if isinstance(x,dict):
        names.append(x.get('name') or x.get('function') or '')
    else:
        names.append(str(x))
names=[n for n in names if n]
print('exports total:', len(names))
def parse(n):
    parts=n.lstrip('?').split('@@')[0].split('@')
    return parts
ns=collections.Counter(); cls=collections.Counter(); meth=collections.Counter()
for n in names:
    q=parse(n)
    if len(q)>=3:
        ns['::'.join(reversed(q[2:]))]+=1
        cls[q[1]]+=1
    elif len(q)==2:
        cls[q[1]]+=1
    if q and q[0]: meth[q[0]]+=1
print('\n=== 命名空间 top 30 ===')
for k,v in ns.most_common(30): print(f'  {v:6d}  {k}')
print('\n=== 类名 top 30 ===')
for k,v in cls.most_common(30): print(f'  {v:6d}  {k}')
print('\n=== 方法名 top 15 ===')
for k,v in meth.most_common(15): print(f'  {v:6d}  {k}')
