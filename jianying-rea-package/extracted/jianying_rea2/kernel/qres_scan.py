import os, io, struct
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qres-scan.md'
w=io.open(out,'w',encoding='utf-8')
hits=[]
for dp,dn,fn in os.walk(app):
    for f in fn:
        if not f.lower().endswith(('.exe','.dll','.node','.pak')): continue
        p=os.path.join(dp,f)
        try:
            if os.path.getsize(p)<10000: continue
            b=open(p,'rb').read()
        except: continue
        i=b.find(b'qres')
        if i<0: continue
        # 读版本号（紧随 magic 的 4 字节大端）
        ver=None
        if i+8<=len(b):
            ver=struct.unpack('>I', b[i+4:i+8])[0]
        hits.append((os.path.relpath(p,app), len(b), i, ver, b.count(b'qres')))
w.write('# qres（Qt 资源）魔数扫描\n\n| 文件 | 大小 | 首个 qres 偏移 | 版本 | qres 出现次数 |\n|---|---|---|---|---|\n')
for r,sz,i,ver,c in hits:
    w.write('| %s | %.1f MB | 0x%x | %s | %d |\n' % (r, sz/1048576, i, ver, c))
w.write('\n无命中则说明 UI 不是 Qt 资源包形式。\n')
w.close()
print('hits=%d' % len(hits))
for r,sz,i,ver,c in hits: print('%-40s %8.1fMB off=0x%x ver=%s count=%d' % (r, sz/1048576, i, ver, c))
