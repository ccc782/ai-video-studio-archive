import struct, zlib, io
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\screen.png'
# 用最小 PNG 解码（RGBA8/真彩色）
data=open(p,'rb').read()
pos=8; w=h=None; idat=b''
while pos < len(data):
    ln=struct.unpack('>I', data[pos:pos+4])[0]
    typ=data[pos+4:pos+8]
    chunk=data[pos+8:pos+8+ln]
    if typ==b'IHDR':
        w,h,bd,ct = struct.unpack('>IIBB', chunk[:10])
        print('IHDR', w, h, 'bitdepth', bd, 'colortype', ct)
    elif typ==b'IDAT':
        idat+=chunk
    pos+=12+ln
raw=zlib.decompress(idat)
bpp=4 if ct==6 else 3
stride=w*bpp
rows=[]
prev=bytearray(stride)
i=0
for y in range(h):
    f=raw[i]; i+=1
    line=bytearray(raw[i:i+stride]); i+=stride
    if f==1:
        for x in range(bpp,stride): line[x]=(line[x]+line[x-bpp])&0xff
    elif f==2:
        for x in range(stride): line[x]=(line[x]+prev[x])&0xff
    elif f==3:
        for x in range(stride):
            a=line[x-bpp] if x>=bpp else 0
            line[x]=(line[x]+((a+prev[x])>>1))&0xff
    elif f==4:
        for x in range(stride):
            a=line[x-bpp] if x>=bpp else 0
            b=prev[x]; c=prev[x-bpp] if x>=bpp else 0
            pp=a+b-c
            pa=abs(pp-a); pb=abs(pp-b); pc=abs(pp-c)
            pr=a if (pa<=pb and pa<=pc) else (b if pb<=pc else c)
            line[x]=(line[x]+pr)&0xff
    rows.append(bytes(line)); prev=line
# 分析每行平均亮度，找时间线（下部深色且亮度变化小）
print('\nrow-luma samples (每 40 行):')
for y in range(0,h,40):
    line=rows[y]
    s=0
    for x in range(0,w,20):
        o=x*bpp
        s+=line[o]*0.3+line[o+1]*0.59+line[o+2]*0.11
    print('  y=%4d luma=%.1f' % (y, s/(w//20)))
