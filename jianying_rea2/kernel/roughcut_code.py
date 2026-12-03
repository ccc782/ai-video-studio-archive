import os, io, re
base=r'C:\AI Video Studio工程参考\jianying_rea2\skill-source\studioagent\skills'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\roughcut-code.txt'
w=io.open(out,'w',encoding='utf-8')
# spoken_video_cut 全文
p=os.path.join(base,'jianying.studio.spoken_video_cut','SKILL.md')
w.write('='*24+' jianying.studio.spoken_video_cut/SKILL.md '+'='*24+'\n')
w.write(open(p,encoding='utf-8').read())
# _lib 每个 mjs 的导出与函数名
lib=os.path.join(base,'_lib')
w.write('\n\n'+'='*24+' _lib 模型绑定层 '+'='*24+'\n')
for f in sorted(os.listdir(lib)):
    if not f.endswith('.mjs'): continue
    src=open(os.path.join(lib,f),encoding='utf-8',errors='ignore').read()
    exps=[m.group(1) for m in re.finditer(r'export\s+(?:async\s+)?function\s+(\w+)', src)]
    exps+= [m.group(1) for m in re.finditer(r'export\s+const\s+(\w+)', src)]
    w.write('\n## %s (%d B)\n  exports: %s\n' % (f, len(src), ', '.join(exps) or '(none)'))
# editing-guidance 的标题结构
eg=os.path.join(base,'jianying.studio.editing-guidance')
w.write('\n\n'+'='*24+' editing-guidance 文件标题 '+'='*24+'\n')
for dp,dn,fn in os.walk(eg):
    for f in sorted(fn):
        if not f.endswith('.md'): continue
        fp=os.path.join(dp,f)
        t=open(fp,encoding='utf-8',errors='ignore').read()
        heads=[l for l in t.split('\n') if re.match(r'^#{1,2} ',l)][:12]
        w.write('\n### %s (%d B)\n%s\n' % (os.path.relpath(fp,eg), len(t), '\n'.join(heads)))
w.close()
print(open(out,encoding='utf-8').read()[:3500])
