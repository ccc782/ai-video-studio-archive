import os
d=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-help'
for n in ('timeline','config','deform','history','adjust'):
    p=os.path.join(d,n+'.txt')
    t=open(p,encoding='utf-8-sig').read()
    print('\n' + '='*20, n, '='*20)
    print(t[:1800])
