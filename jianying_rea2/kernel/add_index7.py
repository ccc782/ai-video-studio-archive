p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `UI-QML.md` | **界面 QML 在 VECreator.dll 里**：1451 条 qrc 路径、779 个 qml、时间线组件全清单（含 `MainTimeLineTrackAudioAdsorb.qml`）、已提取 319 个明文 QML | 9 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'UI-QML.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
