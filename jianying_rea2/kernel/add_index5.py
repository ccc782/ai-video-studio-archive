p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `security\\BINARY-FORMATS.md` | 二进制容器攻坚：**safe_guard.dat DPAPI 已解出策略 JSON**、agent 台账 7 表 schema、draft.extra TLV、ptl/VEFileVerify 排除 | 7 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'BINARY-FORMATS.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
