import os, io, re
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent\app\static\js'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\cefquery-context.md'
w=io.open(out,'w',encoding='utf-8')
hits=[]
for dp,dn,fn in os.walk(base):
    for f in fn:
        if not f.endswith('.js'): continue
        p=os.path.join(dp,f)
        b=open(p,'rb').read()
        for kw in (b'cefQuery', b'messageHandlers'):
            i=0
            while True:
                i=b.find(kw,i)
                if i<0: break
                s=max(0,i-400); e=min(len(b),i+700)
                txt=b[s:e].decode('utf-8','replace')
                hits.append((f,kw.decode(),txt))
                i+=1
                if len(hits)>12: break
            if len(hits)>12: break
w.write('# CEF bridge 上下文（cefQuery / messageHandlers）\n\n')
for f,k,t in hits[:8]:
    w.write('\n## %s  [%s]\n```js\n%s\n```\n' % (f,k,t))
w.close()
print('hits', len(hits))
print(hits[0][2][:1500] if hits else 'none')
