p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `MODEL-ORIGINAL-VS-OPEN.md` | **原生方案对照**：每项能力剪映用什么模型（格式/大小/后端/架构证据），开源替代放备选列（AIGC 除外） | 10 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'MODEL-ORIGINAL-VS-OPEN.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
