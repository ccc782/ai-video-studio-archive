import re
paths=[r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\agent_runtime_addon.node']
target=b'debug_encrypt_draft_enable'
for p in paths:
    b=open(p,'rb').read()
    for m in re.finditer(re.escape(target), b):
        s=max(0,m.start()-600); e=min(len(b), m.start()+600)
        chunk=b[s:e]
        print('=== hit at', hex(m.start()))
        for t in re.finditer(rb'[\x20-\x7e]{5,}', chunk):
            print(' ', hex(s+t.start()), t.group().decode('ascii'))
