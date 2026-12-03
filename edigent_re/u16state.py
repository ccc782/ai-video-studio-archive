d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\u16_strings.txt','w',encoding='utf-8')
good=set('，。！？、：；（）【】“”‘’·—…《》〈〉・ ～,.!?;:()[]{}"\'/\\-_+=@#%&*')
res=set()
for start in (0,1):
    i=start; cur=''
    while i+1<len(d):
        cp=d[i]|(d[i+1]<<8)
        c=chr(cp)
        if '\u4e00'<=c<='\u9fff' or c in good or (c.isascii() and (c.isalnum() or c in ' ')):
            cur+=c; i+=2
        else:
            if len(cur)>=3 and sum(1 for x in cur if '\u4e00'<=x<='\u9fff')>=2:
                res.add(cur.strip())
            cur=''; i+=1
    if len(cur)>=3 and sum(1 for x in cur if '\u4e00'<=x<='\u9fff')>=2: res.add(cur.strip())
for t in sorted(res,key=lambda x:-len(x)):
    f.write(t+'\n')
f.close()
print('unique',len(res))
