import os, io
base=r'C:\AI Video Studio工程参考\jianying_rea2\skill-source\studioagent\skills'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\roughcut-src-1.txt'
w=io.open(out,'w',encoding='utf-8')
def dump(rel, limit=4000):
    p=os.path.join(base,rel)
    if not os.path.exists(p): w.write('\n[MISSING] %s\n' % rel); return
    t=open(p,encoding='utf-8',errors='ignore').read()
    w.write('\n'+'='*22+' '+rel+' ('+str(len(t))+' B) '+'='*22+'\n')
    w.write(t[:limit]+'\n')
for f in ('jianying.studio.spoken_video_cut/SKILL.md',
          'jianying.studio.timeline_prepare/SKILL.md',
          'jianying.studio.spoken_video_packaging/SKILL.md',
          'jianying.studio.spoken_video_packaging/references/tool-handoff.md'):
    dump(f)
w.close()
print('written', os.path.getsize(out))
