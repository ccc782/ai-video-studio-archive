import os, io, re, time
base=r'C:\AI Video Studio工程参考\jianying_rea2'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\proof-manifest.md'
w=io.open(out,'w',encoding='utf-8')
w.write('# 本轮落盘产物清单（按修改时间倒序）\n\n')
rows=[]
for dp,dn,fn in os.walk(base):
    for f in fn:
        p=os.path.join(dp,f)
        try: st=os.stat(p)
        except: continue
        if st.st_size<200: continue
        rows.append((st.st_mtime, st.st_size, p.replace(base+'\\','')))
rows.sort(reverse=True)
w.write('| 时间 | 大小 | 文件 |\n|---|---|---|\n')
for mt,sz,p in rows[:45]:
    w.write('| %s | %s | %s |\n' % (time.strftime('%m-%d %H:%M:%S', time.localtime(mt)),
        ('%.1f KB'%(sz/1024)) if sz<1048576 else ('%.1f MB'%(sz/1048576)), p))
w.write('\n共 %d 个文件 ≥200B\n' % len(rows))
w.close()
print('manifest ok, files=%d' % len(rows))
