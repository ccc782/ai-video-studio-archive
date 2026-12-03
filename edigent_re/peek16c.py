import unicodedata
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\u16_peek2.txt','w',encoding='utf-8')
for pos in (981917,871767):
    s=d[pos:pos+1600].decode('utf-16le',errors='ignore')
    clean=''.join(c for c in s if ('\u4e00'<=c<='\u9fff') or ('\u3000'<=c<='\u303f') or ('\uff00'<=c<='\uffef') or c in ' \n\t.,:;!?/-_()[]{}"' or c.isascii() and c.isprintable())
    f.write('=== POS %d ===\n'%pos+clean+'\n\n')
f.close()
print('ok')
