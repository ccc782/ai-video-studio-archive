p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `UI-MENU-ENUMS.md` | **右键菜单 70 项 + 参数面板全量枚举**：混合模式 13 值、蒙版 11 种、描边 4 类映射、四角变形、AI 特性 key 全表、抠像三类、美颜原子项 | 12 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'UI-MENU-ENUMS.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok', len(t))
