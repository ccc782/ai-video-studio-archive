import io, re, collections
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-type-registry.txt'
t=open(p,encoding='utf-8').read()
m=re.search(r'## QQmlListProperty<T> 共 \d+ 个\n\n```\n(.*?)\n```', t, re.S)
types=[x.strip() for x in m.group(1).split('\n') if x.strip()] if m else []
print('类型总数', len(types))
# 按前缀分组（取前面的大写词）
def prefix(s):
    mm=re.match(r'([A-Z][a-zA-Z0-9]*?)(ViewModel|View|Model|Item|Panel|Dialog|Window|Page|Bar|Layer|Mgr|Data|Helper|Component|Control)$', s)
    return mm.group(1) if mm else s
cnt=collections.Counter()
for x in types:
    cnt[x.split('ViewModel')[0].split('View')[0] if ('ViewModel' in x or 'View' in x) else x]+=1
# 按主窗口/面板层级分组
groups={
 '主窗口/布局': r'(MainWindow|MainTab|Docker|Layout|Workspace|ToolBar|Menu|Tab)',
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
print('\n按功能域分组:')
for g,pat in groups.items():
    sel=[x for x in types if re.search(pat,x)]
    print('  %-12s %4d' % (g, len(sel)))
print('\n主窗口/布局类（前 40）:')
for x in [y for y in types if re.search(groups['主窗口/布局'],y)][:40]: print('  ',x)
