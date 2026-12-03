import os, io, json, time
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\agentCache'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\agentcache-tree.txt'
w=io.open(out,'w',encoding='utf-8')
if not os.path.isdir(base):
    w.write('missing\n')
else:
    for dp,dn,fn in os.walk(base):
        rel=os.path.relpath(dp, base)
        w.write(f'\n[{rel}]  {len(fn)} files\n')
        for f in sorted(fn):
            p=os.path.join(dp,f)
            st=os.stat(p)
            w.write(f'  {f:60s} {st.st_size:9d}  {time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(st.st_mtime))}\n')
w.close()
print(open(out,encoding='utf-8').read()[:3000])
