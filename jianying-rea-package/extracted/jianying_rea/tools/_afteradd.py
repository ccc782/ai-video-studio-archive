p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\plain_probe_tp\Timelines\D20BB082-B607-4f8f-AAA9-9593944255CA\draft_content.json'
b=open(p,'rb').read()
print('head:', repr(''.join(chr(c) if 32<=c<127 else '.' for c in b[:16])))
import json
try:
    j=json.loads(b.decode('utf-8')); print('STILL PLAINTEXT JSON, top keys', len(j), 'tracks', len(j.get('tracks') or []))
except Exception as e:
    print('now encrypted/binary:', str(e)[:60])
