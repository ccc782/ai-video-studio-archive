import os, json, io
d=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\draft-sidecars.txt'
w=io.open(out,'w',encoding='utf-8')
for f in ('key_value.json','draft_agency_config.json','draft_biz_config.json','performance_opt_info.json','draft_settings','draft.extra','draft_meta_info.json','timeline_layout.json','draft_virtual_store.json'):
    p=os.path.join(d,f)
    if not os.path.exists(p):
        w.write(f'\n--- {f}: (missing)\n'); continue
    raw=open(p,'rb').read()
    w.write(f'\n--- {f}  {len(raw)} B  head={raw[:24]!r}\n')
    try: w.write(raw.decode('utf-8')[:900]+'\n')
    except: w.write('(binary)\n')
w.close()
print(open(out,encoding='utf-8').read()[:3000])
