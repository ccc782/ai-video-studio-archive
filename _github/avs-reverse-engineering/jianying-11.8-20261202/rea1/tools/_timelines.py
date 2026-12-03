import glob, json, os, binascii
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'
for d in ['11月23日','cli_probe_a','11月21日','视频切片']:
    root=os.path.join(base,d)
    if not os.path.isdir(root): continue
    print('==', d)
    for p in [os.path.join(root,'draft_content.json')] + glob.glob(os.path.join(root,'Timelines','*','draft_content.json')):
        if not os.path.exists(p): continue
        b=open(p,'rb').read()
        head=''.join(chr(c) if 32<=c<127 else '.' for c in b[:14])
        kind='JSON' if b[:1]==b'{' else ('Abc?' if b[:3]==b'Abc' else 'other')
        print(f'   {os.path.relpath(p,root):50s} {len(b):9d}  {kind:5s} {head!r}')
