import os, io, re, collections
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
p=os.path.join(app,'VECreator.dll')
b=open(p,'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qrc-inventory.md'
paths=sorted(set(m.group().decode('ascii','replace') for m in re.finditer(rb'qrc:/[A-Za-z0-9_/\.\-]{3,120}', b)))
w=io.open(out,'w',encoding='utf-8')
w.write('# VECreator.dll 内 QML 资源清单（qrc 路径）\n\n共 %d 条唯一路径\n\n' % len(paths))
top=collections.Counter(p.split('/')[2] if len(p.split('/'))>2 else '(root)' for p in paths)
w.write('## 一级目录分布\n\n| 目录 | 条数 |\n|---|---|\n')
for k,v in top.most_common(30): w.write('| %s | %d |\n' % (k,v))
qml=[x for x in paths if x.endswith('.qml')]
w.write('\n## QML 文件（%d 个）\n\n```\n' % len(qml))
for x in qml: w.write(x+'\n')
w.write('```\n')
w.close()
print('paths=%d qml=%d' % (len(paths), len(qml)))
print('顶层目录:', dict(top.most_common(12)))
print('\n吸附/时间线相关 QML:')
for x in qml:
    if re.search(r'snap|magnet|adher|timeline|track|ruler|align|吸附|磁', x, re.I): print('  ', x)
