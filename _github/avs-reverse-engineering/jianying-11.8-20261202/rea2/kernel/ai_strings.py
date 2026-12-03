import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ai-feature-strings.txt'
kw=['smart_relight','relight','outpaint','expand_frame','camera_move','eye_','eye_fix','background_fill','remove_object','motion_blur','video_mask_ai','intelligent_crop','auto_reframe','track_','corner_pin','round_corner','mix_mode','stroke_ref']
targets=['videoeditor.dll','VECreator.dll','cccreator.dll','lens.dll']
w=io.open(out,'w',encoding='utf-8')
for t in targets:
    p=os.path.join(app,t)
    if not os.path.exists(p): continue
    b=open(p,'rb').read()
    w.write(f'\n===== {t} ({len(b)} B) =====\n')
    for k in kw:
        hits=[]
        for m in re.finditer(re.escape(k.encode()), b):
            s=max(0,m.start()-40); e=min(len(b),m.end()+60)
            frag=b[s:e]
            txt=''.join(chr(c) if 32<=c<127 else '.' for c in frag)
            hits.append((m.start(), txt))
            if len(hits)>=3: break
        if hits:
            w.write(f'-- {k}: {len(hits)}+ hits\n')
            for off,txt in hits: w.write(f'   {off:#010x} {txt}\n')
w.close()
print('written')
