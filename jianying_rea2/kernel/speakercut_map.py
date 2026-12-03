import os, io, re
sk=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\custom_agent\user-data\remote-skills\current\skills\studio.edit.speaker_cut'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\speakercut-map.md'
w=io.open(out,'w',encoding='utf-8')
# SKILL.md 结构
t=open(os.path.join(sk,'SKILL.md'),encoding='utf-8').read()
w.write('# SKILL.md 结构（%d B）\n\n' % len(t))
for ln in t.split('\n'):
    if re.match(r'^#{1,3} ', ln): w.write(ln+'\n')
# model 目录
w.write('\n# model/ 任务资产\n\n')
md=os.path.join(sk,'model')
if os.path.isdir(md):
    for f in sorted(os.listdir(md)):
        w.write('  %-46s %7d B\n' % (f, os.path.getsize(os.path.join(md,f))))
# cleanup.mjs 的函数/导出
w.write('\n# cleanup.mjs 导出与主要函数\n\n')
p=os.path.join(sk,'scripts','lib','cleanup.mjs')
src=open(p,encoding='utf-8',errors='ignore').read()
w.write('文件 %d B\n\n' % len(src))
for m in re.finditer(r'export\s+(?:async\s+)?function\s+(\w+)', src):
    w.write('  export function %s\n' % m.group(1))
fns=re.findall(r'(?:async\s+)?function\s+(\w+)\s*\(', src)
w.write('\n普通函数（前 40）: %s\n' % ', '.join(fns[:40]))
# semantic-pipeline 目录
sp=os.path.join(sk,'scripts','semantic-pipeline')
if os.path.isdir(sp):
    w.write('\n# semantic-pipeline/\n')
    for f in sorted(os.listdir(sp)):
        fp=os.path.join(sp,f)
        w.write('  %-46s %7d B\n' % (f, os.path.getsize(fp) if os.path.isfile(fp) else 0))
w.close()
print(open(out,encoding='utf-8').read()[:3000])
