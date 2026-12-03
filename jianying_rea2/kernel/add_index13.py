p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `SPEAKER-CUT.md` | **智能剪口播全链路**：面板 QML 路径、技能包结构、10 个 LLM 任务、cleanup.mjs 九阶段管线、三个核心 prompt 规则、完整数据流 | 9 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'SPEAKER-CUT.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
