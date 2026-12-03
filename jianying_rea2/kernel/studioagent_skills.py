import os, io, time
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\custom_agent\user-data\remote-skills'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\studioagent-skills.txt'
w=io.open(out,'w',encoding='utf-8')
for ch in ('current','next'):
    d=os.path.join(base,ch,'studioagent','skills')
    w.write('\n########## %s/studioagent/skills exists=%s\n' % (ch, os.path.isdir(d)))
    if not os.path.isdir(d): continue
    for name in sorted(os.listdir(d)):
        p=os.path.join(d,name)
        if not os.path.isdir(p): continue
        n=0; tot=0; files=[]
        for dp,dn,fn in os.walk(p):
            for f in fn:
                fp=os.path.join(dp,f)
                try: s=os.path.getsize(fp)
                except: continue
                n+=1; tot+=s; files.append((s,os.path.relpath(fp,p)))
        w.write('\n=== %s  %d files / %.2f MB\n' % (name, n, tot/1048576))
        for s,rel in sorted(files, reverse=True)[:25]:
            w.write('   %8d B  %s\n' % (s, rel))
w.close()
print(open(out,encoding='utf-8').read()[:3000])
