import os, io, re
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent\app'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\cef-bridge.md'
kw=['ws://','wss://','postMessage','addEventListener','window.','nativeApi','native_','webkit','messageHandlers','external.','invokeHost','hostCall','bridge','__JY','JYNative','cefQuery','cefQuery','ipcRenderer','sendMessage','hostinvoke','callHost']
w=io.open(out,'w',encoding='utf-8')
files=[]
for dp,dn,fn in os.walk(base):
    for f in fn:
        if f.endswith('.js'): files.append(os.path.join(dp,f))
w.write('扫描 %d 个 js\n' % len(files))
found={}
for p in files:
    try: b=open(p,'rb').read()
    except: continue
    for k in kw:
        kb=k.encode()
        i=b.find(kb)
        if i>=0:
            found.setdefault(k,[]).append((os.path.basename(p), b.count(kb), i))
for k in kw:
    if k in found:
        tot=sum(c for _,c,_ in found[k])
        w.write('\n== %s  (x%d, %d 文件)\n' % (k, tot, len(found[k])))
        for n,c,i in found[k][:3]:
            w.write('   %s x%d\n' % (n,c))
w.close()
print(open(out,encoding='utf-8').read()[:2000])
