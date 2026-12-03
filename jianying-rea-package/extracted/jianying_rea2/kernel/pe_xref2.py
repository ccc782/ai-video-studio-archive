import os, struct
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
path=os.path.join(app,'VECreator.dll')
b=open(path,'rb').read()
e_lfanew=struct.unpack_from('<I', b, 0x3c)[0]
coff=e_lfanew+4
nsec=struct.unpack_from('<H', b, coff+2)[0]
opt=coff+20
magic=struct.unpack_from('<H', b, opt)[0]
imgbase=struct.unpack_from('<Q', b, opt+24)[0]
sectab=opt+struct.unpack_from('<H', b, coff+16)[0]
secs=[]
for i in range(nsec):
    off=sectab+i*40
    name=b[off:off+8].rstrip(b'\x00').decode('ascii','replace')
    vsize,va,rawsize,rawptr=struct.unpack_from('<IIII', b, off+8)
    secs.append((name,va,vsize,rawptr,rawsize))
def fo2rva(fo):
    for n,va,vs,rp,rs in secs:
        if rp<=fo<rp+rs: return va+(fo-rp), n
    return None,None
def rva2fo(rva):
    for n,va,vs,rp,rs in secs:
        if va<=rva<va+vs: return rp+(rva-va)
    return None
print('imgbase 0x%x  sections:' % imgbase)
for s in secs: print('   %-8s rva=0x%08x vsize=0x%08x raw@0x%08x' % s)
fo=b.find(b'kSegmentAdsorbedDistance\x00'); rva,secname=fo2rva(fo)
print('\n字符串 文件0x%x -> 段%s RVA0x%x VA0x%x' % (fo,secname,rva,imgbase+rva))
fo2=b.find(b'kAdsorbLineHeight\x00'); rva2,_=fo2rva(fo2)
print('kAdsorbLineHeight RVA0x%x VA0x%x' % (rva2, imgbase+rva2))
tn,tva,tvs,trp,trs=[s for s in secs if s[0]=='.text'][0]
tend=trp+trs
targets={imgbase+rva:'kSegmentAdsorbedDistance', imgbase+rva2:'kAdsorbLineHeight'}
hits=[]
i=trp
while True:
    i=b.find(b'\x48\x8d', i, tend)
    if i<0: break
    if i+7<=tend and (b[i+2] & 0xC7)==0x05:
        disp=struct.unpack_from('<i', b, i+3)[0]
        insn_va=imgbase+tva+(i-trp)
        tgt=insn_va+7+disp
        if tgt in targets:
            hits.append((i, insn_va, targets[tgt]))
    i+=1
print('\nxref 命中 %d' % len(hits))
for f,v,name in hits[:20]: print('   file=0x%08x va=0x%08x -> %s' % (f,v,name))
