import io, re
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-type-registry.txt'
t=open(p,encoding='utf-8').read()
m=re.search(r'## QQmlListProperty<T> 共 \d+ 个\n\n```\n(.*?)\n```', t, re.S)
types=[x.strip() for x in m.group(1).split('\n') if x.strip()]
groups={
 '主窗口/布局': r'(MainWindow|MainTab|Docker|Layout|Workspace|ToolBar|Tab|Menu)',
 '时间线核心': r'(MainTimeLine|MainTimeline|TimeLine|Timeline)',
 '片段/轨道': r'(Segment|Track)',
 '面板/参数': r'(FunctionPanel|Inspector|Panel|Dialog|Setting|Window|Popup)',
 '媒体/素材': r'(Material|Media|Asset|Library|Browser)',
 '预览/播放': r'(Player|Preview|Play|Ruler|Cursor|Seek)',
 '关键帧/动画': r'(Keyframe|KeyFrame|Animation|Curve)',
 'Agent/AI': r'(Agent|Chat|Skill|AI|Aigc)',
 '转写/字幕': r'(Transcript|Subtitle|Caption|Lyric|Text)',
 '粗剪/模板': r'(RoughCut|Template|Creator|Publish)',
}
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-types-group.txt'
w=io.open(out,'w',encoding='utf-8')
w.write('QML 类型总数 %d\n' % len(types))
for g,pat in groups.items():
    sel=sorted(set(x for x in types if re.search(pat,x)))
    w.write('\n## %s (%d)\n```\n%s\n```\n' % (g, len(sel), '\n'.join(sel)))
w.close()
print('written', out)
# README 索引
p2=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t2=open(p2,encoding='utf-8').read()
row='| `UI-SOURCE.md` | **主窗口 + 时间线组件树**（11.8 实测）：1767 个 QML 类型、136 个时间线类、QML 源码可得性边界 | 8 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'UI-SOURCE.md' not in t2 and anchor in t2:
    t2=t2.replace(anchor, row+anchor, 1)
open(p2,'w',encoding='utf-8').write(t2)
print('README indexed')
