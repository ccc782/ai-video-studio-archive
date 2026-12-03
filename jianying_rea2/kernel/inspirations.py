import os, io, json
d=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\agentCache\inspirations'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\inspirations-dump.txt'
w=io.open(out,'w',encoding='utf-8')
if not os.path.isdir(d):
    w.write('missing\n')
else:
    for f in sorted(os.listdir(d)):
        p=os.path.join(d,f)
        st=os.stat(p)
        import time
        w.write(f'\n===== {f}  {st.st_size} B  mtime={time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(st.st_mtime))}\n')
        try:
            j=json.load(open(p,encoding='utf-8'))
            w.write('JSON ok, type=%s\n' % type(j).__name__)
            w.write(json.dumps(j, ensure_ascii=False, indent=1)[:6000])
        except Exception as e:
            w.write('parse fail: %s\n' % e)
            w.write(open(p,encoding='utf-8',errors='ignore').read()[:2000])
w.close()
print('size', os.path.getsize(out))
