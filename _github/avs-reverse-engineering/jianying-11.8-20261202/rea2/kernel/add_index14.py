p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `CAPTURE-1220.md` | **运行时抓取实录**（12-02 实机 14 分钟）：操作时间线、产物清单、11.8 四条新发现、操作指纹表 | 7 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'CAPTURE-1220.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
