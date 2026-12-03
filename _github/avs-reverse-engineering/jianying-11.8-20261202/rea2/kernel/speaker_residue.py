import os, io
roots=[r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data']
hits=[]
for root in roots:
    for dp,dn,fn in os.walk(root):
        for d in dn:
            if 'speaker' in d.lower() or 'spoken_video_cut' in d.lower():
                hits.append(os.path.join(dp,d))
        for f in fn:
            if 'speaker' in f.lower() and f.endswith(('.js','.mjs','.json','.md')):
                hits.append(os.path.join(dp,f))
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\speaker-residue.txt'
io.open(out,'w',encoding='utf-8').write('\n'.join(hits[:200]))
print('命中 %d 个路径，前 30:' % len(hits))
for h in hits[:30]: print(' ', h.replace(roots[0],'<UD>'))
