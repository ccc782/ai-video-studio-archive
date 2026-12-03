import os, io, struct
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
path=os.path.join(app,'VECreator.dll')
b=open(path,'rb').read()
# --- PE 解析 ---
e_lfanew=struct.unpack_from('<I', b, 0x3c)[0]
assert b[e_lfanew:e_lfanew+4]==b'PE\x00\x00'
coff=e_lfanew+4
nsec=struct.unpack_from('<H', b, coff+2)[0]
opt=coff+20
magic=struct.unpack_from('<H', b, opt)[0]
imgbase=struct.unpack_from('<Q', b, opt+24)[0] if magic==0x20b else struct.unpack_from('<I', b, opt+24)[0]
sectab=opt+struct.unpack_from('<H', b, coff+16)[0]
secs=[]
for i in range(nsec):
    off=sectab+i*40
    name=b[off:off+8].rstrip(b'\x00').decode('ascii','replace')
    vsize,va,rawsize,rawptr=struct.unpack_from('<IIII', b, off+8)
    secs.append((name,va,vsize,rawptr,rawsize))
print('ImageBase 0x%x, sections %d' % (imgbase, len(secs)))
text=[s for s in secs if s[0]=='.text'][0]
print('.text va=0x%x size=0x%x raw=0x%x' % (text[1],text[2],text[3]))
def off2va(fo):
    for n,va,vs,rp,rs in secs:
        if rp<=fo<rp+rs: return va+(fo-rp)
    return None
def va2off(va):
    for n,v,vs,rp,rs in secs:
        if v<=va<v+vs: return rp+(va-v)
    return None
# --- 定位字符串 ---
target=b'kSegmentAdsorbedDistance\x00'
fo=b.find(target)
print('字符串文件偏移 0x%x' % fo)
sva=off2va(fo)
print('字符串 VA 0x%x (RVA 0x%x)' % (sva, sva-imgbase))
# 另一个：kAdsorbLineHeight
fo2=b.find(b'kAdsorbLineHeight\x00')
sva2=off2va(fo2)
print('kAdsorbLineHeight VA 0x%x' % sva2)
# --- 扫 .text 找 lea rip-relative 引用 ---
tn,tva,tvs,trp,trs=text
tstart=trp; tend=trp+trs
hits=[]
i=tstart
data=b
while True:
    i=data.find(b'\x48\x8d', i, tend)
    if i<0: break
    if i+7<=tend:
        modrm=data[i+2]
        # mod=00, rm=101 -> rip-relative
        if (modrm & 0xC7)==0x05:
            disp=struct.unpack_from('<i', data, i+3)[0]
            insn_va=tva+(i-trp)
            tgt=insn_va+7+disp
            if tgt in (sva, sva2):
                hits.append((i, insn_va, tgt, 'kSegmentAdsorbedDistance' if tgt==sva else 'kAdsorbLineHeight'))
    i+=1
print('\nxref 命中 %d' % len(hits))
for h in hits[:20]:
    print('  file=0x%08x va=0x%08x -> %s' % (h[0],h[1],h[3]))
