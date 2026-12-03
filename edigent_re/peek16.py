import sys
d=open(sys.argv[1],'rb').read()
for pos in (981917,871767):
    print('POS',pos,repr(d[pos:pos+300].decode('utf-16le',errors='replace')))
