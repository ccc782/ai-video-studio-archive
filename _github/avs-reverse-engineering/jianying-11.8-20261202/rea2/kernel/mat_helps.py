import re
d=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-material'
for f,anchor in (('material-search.txt','SUPPORTED'),('material-download.txt','OPTIONS'),('material-query.txt','OPTIONS'),('material-topic.txt','OPTIONS')):
    p=d+'\\'+f
    try: t=open(p,encoding='utf-8-sig').read()
    except: continue
    print('\n'+'='*18, f, '='*18)
    if anchor=='SUPPORTED':
        i=t.find('SUPPORTED')
        print(t[i:i+1600] if i>=0 else t[:800])
    else:
        i=t.find('OPTIONS:')
        print(t[i:i+1200] if i>=0 else t[:800])
