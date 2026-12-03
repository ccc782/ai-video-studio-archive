import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\vefileverify-xor.txt'
b=open(os.path.join(app,'VEFileVerify.dat'),'rb').read()
w=io.open(out,'w',encoding='utf-8')
w.write('size %d\n' % len(b))
best=[]
for k in range(1,256):
    d=bytes(c^k for c in b[:2048])
    printable=sum(1 for c in d if 32<=c<127 or c in (9,10,13))
    best.append((printable/len(d), k, d[:64]))
best.sort(reverse=True)
for ratio,k,sample in best[:5]:
    try: txt=sample.decode('ascii','replace')
    except: txt=''
    w.write(f'\nkey=0x{k:02x} printable={ratio:.2%}\n  {txt!r}\n')
# 用最佳 key 全文解，看结构
ratio,k,_=best[0]
d=bytes(c^k for c in b)
txt=d.decode('ascii','replace')
printable=sum(1 for c in d if 32<=c<127 or c in (9,10,13))/len(d)
w.write(f'\n=== best key 0x{k:02x} printable={printable:.2%} ===\n')
w.write(txt[:3000])
w.close()
print('best key 0x%02x  printable=%.2f%%  size=%d' % (k, printable*100, len(b)))
print(txt[:600])
