import re, io, os
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qrc-inventory.md'
t=open(p,encoding='utf-8').read()
kw=re.compile(r'(speaker|talk|speech|asr|recogni|subtitle|transcri|koubo|voice|audio.?text|lyric)', re.I)
hits=[l for l in t.split('\n') if kw.search(l) and 'qrc:' in l]
print('QRC 清单里相关组件 %d 个：' % len(hits))
for h in hits[:40]: print(' ', h.strip())
