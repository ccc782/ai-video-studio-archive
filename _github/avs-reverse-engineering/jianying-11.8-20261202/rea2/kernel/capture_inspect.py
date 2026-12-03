import os, io, json
d=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\12月2日'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\capture-1220.md'
w=io.open(out,'w',encoding='utf-8')
p=os.path.join(d,'Resources','asr')
for f in os.listdir(p):
    fp=os.path.join(p,f)
    w.write('\n## ASR %s (%.1f KB)\n\n' % (f, os.path.getsize(fp)/1024))
    try:
        j=json.load(open(fp,encoding='utf-8'))
        w.write('顶层键: %s\n\n' % list(j)[:12])
        w.write(json.dumps(j, ensure_ascii=False)[:1200]+'\n')
    except Exception as e:
        w.write('解析失败 %s\n' % e)
sd=os.path.join(d,'subdraft','EC043DF1-DBC3-4705-8ABD-E5881AE9D98F')
fp=os.path.join(sd,'draft_content.json')
if os.path.exists(fp):
    j=json.load(open(fp,encoding='utf-8'))
    w.write('\n## 子草稿（明文）顶层键 %d 个\n\n%s\n\n' % (len(j), list(j)[:36]))
    for k in ('id','duration','fps','canvas_config'):
        w.write('%s: %s\n' % (k, j.get(k)))
    tr=j.get('tracks') or []
    w.write('tracks: %s\n' % [(t.get('type'),len(t.get('segments') or [])) for t in tr])
    mats=j.get('materials') or {}
    w.write('materials 非空: %s\n' % {kk:len(vv) for kk,vv in mats.items() if isinstance(vv,list) and vv})
    cfg=os.path.join(sd,'sub_draft_config.json')
    if os.path.exists(cfg): w.write('sub_draft_config: %s\n' % open(cfg,encoding='utf-8').read()[:300])
fp=os.path.join(d,'draft_content.json')
b=open(fp,'rb').read(16)
w.write('\n## 主草稿 draft_content.json\n%.1f KB  head=%s  ascii=%r\n' % (
 os.path.getsize(fp)/1024, b.hex(), ''.join(chr(c) if 32<=c<127 else '.' for c in b)))
w.close()
print('written', os.path.getsize(out))
