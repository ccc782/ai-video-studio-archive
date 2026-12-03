d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\u16_peek.txt','w',encoding='utf-8')
for pos in (981917,871767):
    f.write('=== POS %d ===\n'%pos)
    f.write(d[pos:pos+1200].decode('utf-16le',errors='replace'))
    f.write('\n\n')
f.close()
print('ok')
