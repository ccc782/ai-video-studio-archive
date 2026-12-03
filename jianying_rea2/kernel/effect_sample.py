import os, io, json, time
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\effect'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\effect-pack-sample.md'
w=io.open(out,'w',encoding='utf-8')
subs=[d for d in sorted(os.listdir(base)) if os.path.isdir(os.path.join(base,d))][:3]
for rid in subs:
    p=os.path.join(base,rid)
    w.write('\n## resource_id=%s\n\n' % rid)
    for dp,dn,fn in os.walk(p):
        rel=os.path.relpath(dp,p)
        w.write('  [%s] %d files\n' % (rel, len(fn)))
        for f in sorted(fn)[:10]:
            fp=os.path.join(dp,f)
            w.write('    %-40s %8d B\n' % (f, os.path.getsize(fp)))
    # 挑 json/meta 内容
    for f in sorted(os.listdir(p)):
        if f.endswith(('.json','.meta')) and os.path.getsize(os.path.join(p,f))<20000:
            try:
                t=open(os.path.join(p,f),encoding='utf-8',errors='ignore').read()
                w.write('\n  --- %s ---\n  %s\n' % (f, t[:600].replace('\n','\n  ')))
            except: pass
w.close()
print(open(out,encoding='utf-8').read()[:2500])
