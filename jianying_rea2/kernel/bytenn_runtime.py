import os, io, re, collections, time
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\bytenn-runtime.txt'
w=io.open(out,'w',encoding='utf-8')
# 1) 哪些 DLL 名字跟推理有关
cands=[f for f in os.listdir(app) if f.lower().endswith('.dll')]
rel=[f for f in cands if re.search(r'bytenn|nuro|infer|nn_|tensor|onnx|mnn|ncnn|openvino|qnn', f, re.I)]
w.write('=== 推理相关 DLL ===\n')
for f in sorted(rel):
    p=os.path.join(app,f); w.write(f'  {f:45s} {os.path.getsize(p)/1048576:8.2f} MB\n')
# 2) bytenn_dsp.dll 里找模型格式/算子线索
for f in ('bytenn_dsp.dll','bytenn_openvinowrapper.dll','nuro.dll'):
    p=os.path.join(app,f)
    if not os.path.exists(p): continue
    b=open(p,'rb').read()
    w.write(f'\n=== {f} {len(b)} B ===\n')
    for kw in ('bytenn','\.model','\.bytenn','\.nnet','float16','fp16','quant','int8','OpenVINO','DSP','HVX','NPU','converter','ByteNN'):
        c=len(re.findall(kw.encode(), b))
        if c: w.write(f'  {kw}: {c}\n')
    # 找可打印的前 20 个 "xxx.model/bytenn" 片段
    hits=set()
    for m in re.finditer(rb'[A-Za-z0-9_\.\-]{4,40}\.(?:model|bytenn|nnet|dat)', b):
        hits.add(m.group().decode('ascii'))
        if len(hits)>=15: break
    if hits: w.write('  样例文件名: '+', '.join(sorted(hits)[:15])+'\n')
w.close()
print('written')

# 3) 模型 mtime 分桶
rows=[]
for root in (app, r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'):
    for dp,dn,fn in os.walk(root):
        for f in fn:
            if os.path.splitext(f)[1].lower() not in ('.model','.bytenn','.nnet','.onnx','.dat'): continue
            p=os.path.join(dp,f)
            try: st=os.stat(p)
            except: continue
            rows.append((time.strftime('%Y-%m',time.localtime(st.st_mtime)), st.st_size))
c=collections.Counter(); s=collections.Counter()
for k,v in rows: c[k]+=1; s[k]+=v
print('\n=== 按月份 ===')
for k in sorted(c): print(f'  {k}: {c[k]:3d} 个, {s[k]/1048576:8.1f} MB')
