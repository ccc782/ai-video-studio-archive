p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `MATERIAL-LIBRARY.md` | **素材库落地实录**：361 包 / 19,010 文件 / 305 MB 已落地；下载器用法；包结构完整清单 | 6 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'MATERIAL-LIBRARY.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
