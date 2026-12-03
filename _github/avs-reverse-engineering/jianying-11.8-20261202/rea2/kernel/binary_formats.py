import os, io, binascii
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
ud=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'
draft=os.path.join(ud,'Projects','com.lveditor.draft')
targets=[
 ('VEFileVerify.dat', os.path.join(app,'VEFileVerify.dat')),
 ('safe_guard.dat', os.path.join(ud,'Config','safe_guard.dat')),
 ('draft.extra', os.path.join(draft,'11月24日','draft.extra')),
 ('draft.extra(批量)', os.path.join(draft,'批量剪辑视频','draft.extra')),
 ('deepagent.db', os.path.join(draft,'批量剪辑视频','deepagent','deepagent.db')),
 ('agent_adoption_ledger.db', os.path.join(draft,'批量剪辑视频','agent_adoption_ledger.db')),
 ('ptl_1.dat', os.path.join(app,'Resources','models','media_search','asr','ptl_1.dat')),
 ('ptl_2.idx', os.path.join(app,'Resources','models','media_search','asr','ptl_2.idx')),
 ('asr-cur-model/model', os.path.join(ud,'SupplysStore','local-asr-supplies','948AFCDD-8EA5-4B81-94E4-2D80DAF17E58','asr-cur-model','model')),
]
out=os.path.join(app,'..','..')
p_out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\binary-formats.txt'
w=io.open(p_out,'w',encoding='utf-8')
for label,p in targets:
    if not os.path.exists(p):
        w.write('\n### %s  MISSING %s\n' % (label,p)); continue
    sz=os.path.getsize(p)
    b=open(p,'rb').read(256)
    w.write('\n### %s  %d B\n' % (label, sz))
    w.write('hex   : '+binascii.hexlify(b[:64]).decode()+'\n')
    asc=''.join(chr(c) if 32<=c<127 else '.' for c in b[:64])
    w.write('ascii : '+asc+'\n')
    # 统计可打印字符串（前 4KB）
    bb=open(p,'rb').read(4096)
    import re
    strs=[m.group().decode('ascii') for m in re.finditer(rb'[\x20-\x7e]{5,}', bb)][:8]
    if strs: w.write('strings: '+' | '.join(strs)+'\n')
w.close()
print(open(p_out,encoding='utf-8').read()[:4000])
