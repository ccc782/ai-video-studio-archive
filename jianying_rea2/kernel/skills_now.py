import os, io, time
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\custom_agent\user-data\remote-skills'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\skills-now.txt'
w=io.open(out,'w',encoding='utf-8')
for ch in ('current','next'):
    d=os.path.join(base,ch,'skills')
    w.write('\n########## %s  exists=%s\n' % (ch, os.path.isdir(d)))
    if not os.path.isdir(d): continue
    for name in sorted(os.listdir(d)):
        p=os.path.join(d,name)
        if not os.path.isdir(p): continue
        n=0; tot=0
        for dp,dn,fn in os.walk(p):
            for f in fn:
                try: tot+=os.path.getsize(os.path.join(dp,f)); n+=1
                except: pass
        mt=time.strftime('%m-%d %H:%M', time.localtime(os.path.getmtime(p)))
        w.write('  %-52s %4d files %8.2f MB  %s\n' % (name, n, tot/1048576, mt))
w.close()
print(open(out,encoding='utf-8').read()[:3000])
