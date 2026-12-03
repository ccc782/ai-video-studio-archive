import os, io
sk=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\custom_agent\user-data\remote-skills\current\skills\studio.edit.speaker_cut\model'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\speakercut-prompts.txt'
w=io.open(out,'w',encoding='utf-8')
for f,limit in (('review-deletions.md',3500),('organize-semantic-units.md',2200),('review-fillers-pauses.md',1800)):
    p=os.path.join(sk,f)
    if not os.path.exists(p): continue
    t=open(p,encoding='utf-8').read()
    w.write('\n'+'='*24+' '+f+' ('+str(len(t))+' B) '+'='*24+'\n')
    w.write(t[:limit])
    w.write('\n...\n')
w.close()
print('written', os.path.getsize(out))
