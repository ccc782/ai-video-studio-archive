import re
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll'
f=open(p,'rb')
start=0x031e6000; size=0x6000
f.seek(start); b=f.read(size)
for m in re.finditer(rb'[\x20-\x7e]{4,}', b):
    print(hex(start+m.start()), m.group().decode('ascii'))
