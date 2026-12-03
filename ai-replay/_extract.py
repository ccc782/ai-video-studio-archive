import re
s=open(r'C:\AI Video Studio工程参考\ai-replay\index.html',encoding='utf-8').read()
m=re.search(r'<script>(.*?)</script>',s,re.S)
open(r'C:\AI Video Studio工程参考\ai-replay\_check.js','w',encoding='utf-8').write(m.group(1))
print('script chars',len(m.group(1)))
