import os, io
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VEFileVerify.dat'),'rb').read()
d=bytes(c^0x5f for c in b)
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\vefileverify-decoded.md'
w=io.open(out,'w',encoding='utf-8')
w.write('# VEFileVerify.dat 解密（XOR 0x5F）\n\n')
w.write('原始大小 %d B\n\n```\n' % len(b))
# 逐字节转义不可打印
buf=[]
for c in d:
    if 32<=c<127: buf.append(chr(c))
    elif c==10: buf.append('\n')
    elif c==13: buf.append('')
    elif c==9: buf.append('\t')
    else: buf.append('.')
w.write(''.join(buf))
w.write('\n```\n')
w.close()
print('written', os.path.getsize(out))
