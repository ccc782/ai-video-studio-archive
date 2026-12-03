import re
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\u16_cn_long.txt','w',encoding='utf-8')
def cjk(c): return '\u4e00'<=c<='\u9fff'
allow=set('，。！？、：；（）【】“”‘’·—…《》～,.!?;:()[]{}"\'/\\-_+=@#%&* \n\t0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')
res=set()
for off in (0,1):
    i=off
    while i+1<len(d):
        cp=d[i]|(d[i+1]<<8); c=chr(cp)
        if cjk(c):
            j=i; s=''
            while j+1<len(d):
                cp2=d[j]|(d[j+1]<<8); c2=chr(cp2)
                if cjk(c2) or c2 in allow:
                    s+=c2; j+=2
                else: break
            n=sum(1 for x in s if cjk(x))
            if n>=6: res.add(s.strip())
            i=j if j>i else i+1
        else: i+=1
for t in sorted(res,key=lambda x:-sum(1 for c in x if cjk(c))): f.write(t+'\n')
f.close(); print('count',len(res))
