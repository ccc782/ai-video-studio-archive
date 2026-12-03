d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\around_huazi.txt','w',encoding='utf-8')
for pos in (981917,871767):
    f.write('=== %d before bytes ===\n'%pos)
    f.write(d[pos-24:pos].hex()+'\n')
    for off in range(0,4):
        s=d[pos-24+off:pos+400].decode('utf-16le',errors='replace')
        good=''.join(c for c in s if ('\u4e00'<=c<='\u9fff') or c in ' \n,.!?/\\-_:;\'"()[]' or c.isascii() and c.isprintable())
        f.write('off%d: %s\n'%(off,good[:600]))
f.close(); print('ok')
