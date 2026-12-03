import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\render\EXPORT-PARAMS.md'
kv=['-g ','-gop','gop_size','keyint','crf','qp','preset','profile','level','bit_rate','bitrate','rc_max_rate','rc_buffer_size','two_pass','maxrate','bufsize','b:v','b:a','ar ','abr','vbr','cbr','nvenc','qsv','amf','mf_','h264','hevc','av1','sbgif','gif','mp4','mov','m4a','aac','pcm','refs','bframes','b_frames','tune','level_idc','high_profile','main_profile']
w=io.open(out,'w',encoding='utf-8')
w.write('# 导出参数面（静态字符串实证）\n\n')
files=['cccreator.dll','VECreator.dll','videoeditor.dll','ffmpeg.exe','avcodec-61.dll']
for f in files:
    p=os.path.join(app,f)
    if not os.path.exists(p): continue
    b=open(p,'rb').read()
    w.write(f'\n## {f}  {len(b)/1048576:.1f} MB\n')
    seen=set()
    for k in kv:
        kb=k.strip().encode()
        if not kb: continue
        cnt=0
        for m in re.finditer(re.escape(kb), b):
            s=max(0,m.start()-50); e=min(len(b),m.end()+70)
            frag=b[s:e]
            txt=''.join(chr(c) if 32<=c<127 else '.' for c in frag)
            key=txt[40:110]
            if key in seen: continue
            seen.add(key)
            w.write(f'  [{k.strip():12s}] {txt}\n')
            cnt+=1
            if cnt>=3: break
w.close()
print('written', os.path.getsize(out))
