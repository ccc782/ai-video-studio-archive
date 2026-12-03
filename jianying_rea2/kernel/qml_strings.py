import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-strings.md'
w=io.open(out,'w',encoding='utf-8')
kws=[b'qrc:/', b'HomePage', b'.qml', b'QQuickItem', b'qmlRegisterType', b'QQmlApplicationEngine']
for n in ('JianyingPro.exe','videoeditor.dll','cccreator.dll','VECreator.dll','lynx.dll'):
    p=os.path.join(app,n)
    if not os.path.exists(p): continue
    b=open(p,'rb').read()
    w.write('\n## %s  %.1f MB\n' % (n, len(b)/1048576))
    for k in kws:
        w.write('  %-22s %d\n' % (k.decode(), b.count(k)))
    ms=re.findall(rb'[A-Za-z0-9_/\.:\\\-]{4,80}\.qml', b)
    if ms:
        w.write('  .qml samples:\n')
        for m in list(dict.fromkeys(ms))[:12]:
            w.write('    ' + m.decode('ascii','replace') + '\n')
    ms2=re.findall(rb'qrc:/[A-Za-z0-9_/\.\-]{2,80}', b)
    if ms2:
        w.write('  qrc samples:\n')
        for m in list(dict.fromkeys(ms2))[:15]:
            w.write('    ' + m.decode('ascii','replace') + '\n')
w.close()
print(open(out,encoding='utf-8').read()[:2600])
