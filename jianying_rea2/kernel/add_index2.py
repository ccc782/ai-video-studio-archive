p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `MODELS-AND-LOCALIZATION.md` | **191 个本地模型全账 + 时间线 + 纯本地化三档转换方案**（ONNX 直跑 / byteNN 三条路 / 必须云） | 14 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'MODELS-AND-LOCALIZATION.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok', len(t))
