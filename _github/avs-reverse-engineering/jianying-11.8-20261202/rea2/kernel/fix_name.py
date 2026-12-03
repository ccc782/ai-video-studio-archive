p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
t=t.replace('批量剪辑用户视频','批量剪辑视频')
open(p,'w',encoding='utf-8').write(t)
print('fixed; size', len(t))
