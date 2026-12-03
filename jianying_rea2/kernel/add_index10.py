p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `ADSORB-EXPERIMENT.md` | **吸附实机实验**：主轨 in 点被锁死（改 in 只改 duration）、后续段 ripple 自动前移、副轨完全自由、move 必须带 --track | 6 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'ADSORB-EXPERIMENT.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
