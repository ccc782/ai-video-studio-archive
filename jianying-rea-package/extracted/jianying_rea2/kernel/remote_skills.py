import os, io, json, time
ud=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'
base=os.path.join(ud,'custom_agent','user-data','remote-skills')
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\remote-skills.txt'
w=io.open(out,'w',encoding='utf-8')
for ch in ('current','next'):
    d=os.path.join(base,ch,'skills')
    w.write(f'\n########## remote-skills/{ch}/skills  存在={os.path.isdir(d)}\n')
    if not os.path.isdir(d): continue
    for name in sorted(os.listdir(d)):
        p=os.path.join(d,name)
        if not os.path.isdir(p): continue
        st=os.stat(p)
        mt=time.strftime('%Y-%m-%d %H:%M', time.localtime(st.st_mtime))
        files=sum(len(f) for _,_,f in os.walk(p))
        size=sum(os.path.getsize(os.path.join(dp,f)) for dp,_,fn in os.walk(p) for f in fn)
        # SKILL.md 头两行
        head=''
        for cand in ('SKILL.md','skill.md','README.md'):
            fp=os.path.join(p,cand)
            if os.path.exists(fp):
                t=open(fp,encoding='utf-8',errors='ignore').read()[:600]
                head=' | '.join(x.strip() for x in t.split('\n') if x.strip())[:220]
                break
        w.write(f'  - {name:52s} {files:4d} files {size/1048576:7.2f} MB  {mt}\n      {head}\n')
w.close()
print('ok', os.path.getsize(out))
