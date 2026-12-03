import os, io, time, collections
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
ud=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'
exts=('.onnx','.ort','.model','.param','.tflite','.engine','.weights','.pb','.mlmodel','.bin','.dat','.pt','.pth','.caffemodel','.ncnn','.rknn','.mnn')
rows=[]
for root in (app, ud):
    for dp,dn,fn in os.walk(root):
        for f in fn:
            e=os.path.splitext(f)[1].lower()
            if e not in exts: continue
            p=os.path.join(dp,f)
            try: st=os.stat(p)
            except: continue
            rows.append((st.st_size, time.strftime('%Y-%m-%d %H:%M', time.localtime(st.st_mtime)), e, p))
rows.sort(key=lambda x:-x[0])
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\model-files.txt'
w=io.open(out,'w',encoding='utf-8')
w.write(f'# 模型/权重/算法包扫描  {len(rows)} 个文件\n')
for sz,mt,e,p in rows[:200]:
    w.write(f'{sz/1048576:9.2f} MB  {mt}  {e:10s} {p.replace(app,"<APP>").replace(ud,"<UD>")}\n')
w.close()
# 控制台摘要
print('总文件数', len(rows), '总大小 MB', round(sum(r[0] for r in rows)/1048576,1))
c=collections.Counter(r[2] for r in rows)
print('按扩展名:', dict(c))
print('Top 15:')
for sz,mt,e,p in rows[:15]:
    print(f'  {sz/1048576:8.2f} MB {mt} {p.replace(app,"<APP>").replace(ud,"<UD>")}')
