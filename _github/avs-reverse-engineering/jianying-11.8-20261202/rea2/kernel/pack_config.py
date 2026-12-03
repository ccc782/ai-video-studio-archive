import os, io
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\effect'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\pack-config.txt'
w=io.open(out,'w',encoding='utf-8')
cnt=0
for rid in sorted(os.listdir(base)):
    p=os.path.join(base,rid)
    if not os.path.isdir(p) or rid=='model': continue
    for dp,dn,fn in os.walk(p):
        for f in fn:
            if f in ('config.json','algorithmConfig.json','content.json','scene.config','sticker.config'):
                fp=os.path.join(dp,f)
                if os.path.getsize(fp)>8000: continue
                w.write('\n=== %s / %s / %s (%d B)\n' % (rid, os.path.relpath(dp,p), f, os.path.getsize(fp)))
                try: w.write(open(fp,encoding='utf-8',errors='ignore').read()[:1200]+'\n')
                except: pass
                cnt+=1
        if cnt>8: break
    if cnt>8: break
# 一个 .meta
for dp,dn,fn in os.walk(base):
    for f in fn:
        if f.endswith('.meta'):
            fp=os.path.join(dp,f)
            w.write('\n=== .meta 样例: %s (%d B)\n' % (f, os.path.getsize(fp)))
            b=open(fp,'rb').read()
            w.write(repr(b[:200])+'\n')
            cnt+=1; break
    if cnt>10: break
w.close()
print(open(out,encoding='utf-8').read()[:2500])
