p=r'C:\AI Video Studio工程参考\jianying_rea2\TIMELINE-KERNEL.md'
t=open(p,encoding='utf-8').read()
t=t.replace('## 2.5 三条反直觉的存储机制', '### 2.5 三条反直觉的存储机制')
needle='### 3.1 API 面证据：引擎**没有**吸附参数'
if needle in t and '## 3. 吸附' not in t:
    t=t.replace(needle, '## 3. 吸附（snapping）：两级，职责分离\n\n' + needle, 1)
open(p,'w',encoding='utf-8').write(t)
for i,ln in enumerate(t.split('\n'),1):
    if ln.startswith('## ') or ln.startswith('### 2.5') or ln.startswith('### 3.1'):
        print(i, ln[:60])
