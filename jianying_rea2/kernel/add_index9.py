p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `security\\VMProtect.md` | **VECreator 被 VMProtect 虚拟化**（.vmp0/1/2 共 19MB）+ Detours；静态反汇编无效的硬边界；内存可读实测 + 实现级日志串 | 7 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'VMProtect.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
