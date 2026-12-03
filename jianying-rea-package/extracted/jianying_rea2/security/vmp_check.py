import os, io, struct
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\security\VMProtect.md'
w=io.open(out,'w',encoding='utf-8')
w.write('# 加壳与 hook 层（PE 段表实测）\n\n')
for t in ('VECreator.dll','cccreator.dll','videoeditor.dll','lens.dll','JianyingPro.exe','avcodec-61.dll'):
    p=os.path.join(app,t)
    if not os.path.exists(p): continue
    h=open(p,'rb').read(0x40)
    e=struct.unpack_from('<I',h,0x3c)[0]
    h2=open(p,'rb').read(e+0x1000)
    if h2[e:e+4]!=b'PE\x00\x00': continue
    coff=e+4
    nsec=struct.unpack_from('<H',h2,coff+2)[0]
    opt=coff+20
    sectab=opt+struct.unpack_from('<H',h2,coff+16)[0]
    h3=open(p,'rb').read(sectab+nsec*40+32)
    names=[]
    for i in range(nsec):
        off=sectab+i*40
        nm=h3[off:off+8].rstrip(b'\x00').decode('ascii','replace')
        vs=struct.unpack_from('<I',h3,off+8)[0]
        names.append((nm,vs))
    vmp=[n for n,_ in names if n.lower().startswith('.vmp')]
    det=[n for n,_ in names if 'detour' in n.lower()]
    w.write('## %s  (%d 段)\n\n段: `%s`\n\n- VMProtect: **%s**\n- Detours: **%s**\n\n' % (
        t, len(names), ' '.join(n for n,_ in names), (', '.join(vmp) or '无'), (', '.join(det) or '无')))
w.close()
print('ok')
