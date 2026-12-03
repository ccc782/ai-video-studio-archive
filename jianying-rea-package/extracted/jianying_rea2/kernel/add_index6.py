p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `STATIC-4-ITEMS.md` | **JSBridge 协议完整规格**、preSign 放行式校验、QML 不存在结论、deepagent.db 加密容器 | 6 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'STATIC-4-ITEMS.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
