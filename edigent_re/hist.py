import re
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
# 统计字节直方图, 看是否有 XOR 0x?? 把 E4-E9 中文映射成可打印 base64
from collections import Counter
c=Counter(d)
print('total',len(d),'top20',c.most_common(20))
# 看 E4-E9 出现次数
for b in range(0xE0,0xF0): print(hex(b),c.get(b,0))
