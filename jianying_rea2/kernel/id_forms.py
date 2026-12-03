import os, io
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\effect'
ids=[d for d in os.listdir(base) if os.path.isdir(os.path.join(base,d)) and d!='model']
snow=[i for i in ids if i.isdigit() and len(i)>=15]
short=[i for i in ids if i.isdigit() and len(i)<15]
other=[i for i in ids if not i.isdigit()]
print('总 %d | snowflake %d | 短ID %d | 其它 %d' % (len(ids),len(snow),len(short),len(other)))
print('其它样例:', other[:10])
io.open(r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ids-snowflake.txt','w',encoding='ascii').write('\n'.join(sorted(snow)))
io.open(r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ids-short.txt','w',encoding='ascii').write('\n'.join(sorted(short)))
print('已写 ids-snowflake.txt (%d) 与 ids-short.txt (%d)' % (len(snow), len(short)))
