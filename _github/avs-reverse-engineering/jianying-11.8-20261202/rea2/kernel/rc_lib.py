import os, io, re
lib=r'C:\AI Video Studio工程参考\jianying_rea2\skill-source\studioagent\skills\_lib'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\roughcut-lib.txt'
w=io.open(out,'w',encoding='utf-8')
for f in sorted(os.listdir(lib)):
    if not f.endswith('.mjs'): continue
    src=open(os.path.join(lib,f),encoding='utf-8',errors='ignore').read()
    w.write('\n'+'='*22+' '+f+' ('+str(len(src))+' B) '+'='*22+'\n')
    for m in re.finditer(r'export\s+(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)', src):
        w.write('  export function %s(%s)\n' % (m.group(1), m.group(2)[:80]))
    for m in re.finditer(r'export\s+const\s+(\w+)', src):
        w.write('  export const %s\n' % m.group(1))
    head=src[:600].replace('\n','\n  ')
    w.write('  --- head ---\n  '+head+'\n')
w.close()
print('written', os.path.getsize(out))
