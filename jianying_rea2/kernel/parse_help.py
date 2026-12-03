import os, re, glob
d=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-help'
for f in sorted(glob.glob(os.path.join(d,'*.txt'))):
    name=os.path.splitext(os.path.basename(f))[0]
    if name.startswith('_'): continue
    t=open(f,encoding='utf-8-sig').read()
    # 抓 SUBCOMMANDS 区块
    m=re.search(r'SUBCOMMANDS:(.*?)(?:\n\n|\n[A-Z][A-Z ]{3,}:)', t, re.S)
    print('\n########', name, '########')
    if m:
        block=m.group(1).strip()
        # 合并续行：行首两空格+名称，后续缩进行是描述
        lines=block.split('\n')
        cur=None; out=[]
        for ln in lines:
            if re.match(r'^  \S', ln) and not ln.startswith('    '):
                if cur: out.append(cur)
                cur=ln.strip()
            elif cur is not None and ln.strip():
                cur += ' ' + ln.strip()
        if cur: out.append(cur)
        for o in out: print('  -', o[:220])
    else:
        print('  (无 SUBCOMMANDS 区块)')
