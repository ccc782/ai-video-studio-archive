import os, re, glob
def opts(path):
    t=open(path,encoding='utf-8-sig').read()
    # 抓 OPTIONS 区块里以 -- 开头的行 + 续行描述
    lines=t.split('\n')
    out=[]; i=0
    while i<len(lines):
        ln=lines[i]
        m=re.match(r'^\s{2,}(--[A-Za-z0-9\-\.]+(?:,\s*--[A-Za-z0-9\-\.]+)*)(\s+<[^>]*>)?(.*)$', ln)
        if m:
            name=m.group(1); typ=(m.group(2) or '').strip(); rest=m.group(3).strip()
            desc=rest
            j=i+1
            while j<len(lines) and lines[j].strip() and not re.match(r'^\s{2,}--', lines[j]) and not re.match(r'^\s*[A-Z]{4,}', lines[j]):
                desc += ' ' + lines[j].strip(); j+=1
            out.append((name, typ, re.sub(r'\s+',' ',desc)[:150]))
            i=j; continue
        i+=1
    return out

for d in (r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-video',
          r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-algo'):
    for f in sorted(glob.glob(os.path.join(d,'*.txt'))):
        name=os.path.basename(f)[:-4]
        o=opts(f)
        # 只打印非通用参数
        generic={'--help','--version','--jq','--ref','--seg-id','--seg-type','--target-track','--seg-index','--time-window'}
        o=[x for x in o if x[0].split(',')[0].strip() not in generic]
        if not o: continue
        print(f'\n### {name}')
        for n,t,desc in o:
            print(f'  {n} {t}  —  {desc}')
