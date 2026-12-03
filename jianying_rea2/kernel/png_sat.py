import struct, zlib
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\home.png'
data=open(p,'rb').read(); pos=8; w=h=None; idat=b''; ct=None
while pos<len(data):
    ln=struct.unpack('>I',data[pos:pos+4])[0]; typ=data[pos+4:pos+8]; ch=data[pos+8:pos+8+ln]
    if typ==b'IHDR': w,h,bd,ct=struct.unpack('>IIBB',ch[:10])
    elif typ==b'IDAT': idat+=ch
    pos+=12+ln
raw=zlib.decompress(idat); bpp=4 if ct==6 else 3; stride=w*bpp
rows=[]; prev=bytearray(stride); i=0
for y in range(h):
    f=raw[i]; i+=1; line=bytearray(raw[i:i+stride]); i+=stride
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
            a=line[x-bpp] if x>=bpp else 0; b=prev[x]; c=prev[x-bpp] if x>=bpp else 0
            pp=a+b-c; pa=abs(pp-a); pb=abs(pp-b); pc=abs(pp-c)
            pr=a if (pa<=pb and pa<=pc) else (b if pb<=pc else c)
            line[x]=(line[x]+pr)&0xff
    rows.append(line); prev=line
def sat_at(y,x):
    o=x*bpp; r,g,bl=rows[y][o],rows[y][o+1],rows[y][o+2]
    mx=max(r,g,bl); mn=min(r,g,bl)
    return (mx-mn)/mx if mx else 0
print('饱和度剖面：找彩色缩略图块')
for y in range(300, 800, 50):
    runs=[]; inrun=False; start=0
    for x in range(0,w,4):
        s=sat_at(y,x)
        if s>0.25:
            if not inrun: inrun=True; start=x
        else:
            if inrun:
                if x-start>40: runs.append((start,x))
                inrun=False
    if runs: print('  y=%4d  彩色区段: %s' % (y, [(a,b) for a,b in runs][:8]))
