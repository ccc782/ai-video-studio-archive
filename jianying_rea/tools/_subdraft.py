import json, binascii, os
paths=[
 r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片\subdraft\697D288B-203F-4cef-8E40-F7742141E221\draft_content.json',
 r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片\subdraft\D15F83FA-D315-4d91-9DFE-9B3DF757A6B9\draft_content.json',
 r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片\Timelines\D20BB082-B607-4f8f-AAA9-9593944255CA\draft_content.json',
]
for p in paths:
    b=open(p,'rb').read()
    head=b[:32]
    printable=''.join(chr(c) if 32<=c<127 else '.' for c in head)
    print(os.path.relpath(p, r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'))
    print('  size', len(b), 'head', binascii.hexlify(head[:12]).decode(), repr(printable[:16]))
    try:
        j=json.loads(b.decode('utf-8'))
        print('  JSON OK  top keys:', len(j), 'has tracks:', 'tracks' in j, 'segments:', sum(len(t.get('segments') or []) for t in j.get('tracks') or []))
    except Exception as e:
        print('  not json:', str(e)[:80])
