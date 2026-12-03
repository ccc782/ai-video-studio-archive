import struct,sys
d=open(sys.argv[1],'rb').read()
# 搜索 UTF8 字节模式: E4-E9 开头的中文, 连续出现
import re
m=[x.start() for x in re.finditer(rb'[\xe4-\xe9][\x80-\xbf]{2}',d)]
print('utf8-cn-like seq count',len(m),'first20',m[:20])
# 打印每个位置附近是否连续中文
cnt=0
for p in m:
    seg=d[p:p+60]
    try: t=seg.decode('utf-8')
    except: continue
    n=sum(1 for c in t if '\u4e00'<=c<='\u9fff')
    if n>=8:
        print('@',p,repr(t)); cnt+=1
        if cnt>=15: break
