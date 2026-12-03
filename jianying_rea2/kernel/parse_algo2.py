import os, re, glob
def opts(path):
    t=open(path,encoding='utf-8-sig').read()
    lines=t.split('\n'); out=[]; i=0
    while i<len(lines):
        ln=lines[i]
        m=re.match(r'^\s{2,}(--[A-Za-z0-9\-\.]+)(\s+<[^>]*>)?\s*(.*)$', ln)
        if m:
            name=m.group(1); typ=(m.group(2) or '').strip(); desc=m.group(3).strip()
            j=i+1
            while j<len(lines) and lines[j].strip() and not re.match(r'^\s{2,}--', lines[j]) and not re.match(r'^\s*[A-Z]{4,}', lines[j]):
                desc+=' '+lines[j].strip(); j+=1
            out.append((name,typ,re.sub(r'\s+',' ',desc)[:170])); i=j; continue
        i+=1
    return out
d=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-algo'
want=['quality-enhance','upscale-resolution','denoise','video-deflicker','tts','lip-sync','object-matting','sound-separation','loudness-normalize','video-stabilize','material-understand','subtitle-recognize','subtitle-keywords','music-beats','reverse','voice-enhance','custom-matting','video-tracking','text-add-tone']
generic={'--help','--version','--jq','--ref','--seg-id','--seg-type','--target-track','--seg-index','--time-window','--wait','--timeout','--task-id'}
for n in want:
    f=os.path.join(d,f'algo-{n}.txt')
    if not os.path.exists(f): continue
    o=[x for x in opts(f) if x[0] not in generic]
    if not o: continue
    print(f'\n### algo {n}')
    for nm,t,desc in o: print(f'  {nm} {t} — {desc}')
