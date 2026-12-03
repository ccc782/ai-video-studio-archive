import os, io
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\custom_agent\user-data\remote-skills\current\skills'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\new-skills-content.txt'
w=io.open(out,'w',encoding='utf-8')
for name in ('jianying.hub.spoken_video_cut_packaging','video-cut-craft','script-logic','editing-review'):
    p=os.path.join(base,name)
    if not os.path.isdir(p): continue
    w.write('\n'+'='*26+' '+name+' '+'='*26+'\n')
    for dp,dn,fn in os.walk(p):
        for f in sorted(fn):
            fp=os.path.join(dp,f)
            w.write('\n--- %s (%d B)\n' % (os.path.relpath(fp,p), os.path.getsize(fp)))
            try:
                t=open(fp,encoding='utf-8',errors='ignore').read()
                w.write(t[:3000]+'\n')
            except: w.write('(binary)\n')
w.close()
print('written', os.path.getsize(out))
