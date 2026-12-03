import re
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
# 严格: 连续 UTF-16LE CJK 串, 允许中文标点/常见ascii, 最少 15 个汉字
f=open(r'C:\AI Video Studio工程参考\edigent_re\u16_strict.txt','w',encoding='utf-8')
res=set()
allow=set('，。！？、：；（）“”‘’·—…,.!?;:()[]{}\'" \n\t-_/=+@#$%^&*0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')
for off in (0,1):
    i=off
    while i+1<len(d):
        c=chr(d[i]|(d[i+1]<<8))
        if '\u4e00'<=c<='\u9fff':
            j=i; s=''
            while j+1<len(d):
                c2=chr(d[j]|(d[j+1]<<8))
                if '\u4e00'<=c2<='\u9fff' or c2 in allow: s+=c2; j+=2
                else: break
            n=sum(1 for x in s if '\u4e00'<=x<='\u9fff')
            if n>=15: res.add(s.strip())
            i=j if j>i else i+2
        else: i+=2
for t in sorted(res,key=lambda x:-sum(1 for c in x if '\u4e00'<=c<='\u9fff')):
    f.write('[%d汉字] %s\n'%(sum(1 for c in t if '\u4e00'<=c<='\u9fff'),t))
f.close(); print('count',len(res))
