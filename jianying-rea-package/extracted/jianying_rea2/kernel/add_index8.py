p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `TIMELINE-ADSORB.md` | **吸附机制类层次**（UI→VM→Model→Param→Req）+ 246 个时间线参数常量 + 80 个 Adsorb 标识符 + 工具栏动作 key | 7 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'TIMELINE-ADSORB.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
