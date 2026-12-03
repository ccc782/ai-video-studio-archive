import io
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
provs=['CUDAExecutionProvider','TensorrtExecutionProvider','DmlExecutionProvider','OpenVINOExecutionProvider','QNNExecutionProvider','CoreMLExecutionProvider','CPUExecutionProvider']
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ort-providers.txt'
w=io.open(out,'w',encoding='utf-8')
for n in ('onnxruntime.dll','onnxruntime_providers_shared.dll','onnxruntime_providers_cuda.dll'):
    p=app+'\\'+n
    try: b=open(p,'rb').read()
    except: continue
    w.write(f'\n=== {n} {len(b)} B ===\n')
    for pr in provs:
        c=b.count(pr.encode())
        if c: w.write(f'  {pr}: {c}\n')
for n in ('openvino.dll','QnnHtp.dll'):
    p=app+'\\'+n
    try: b=open(p,'rb').read(3_000_000)
    except: continue
    w.write(f'\n=== {n} (head 3MB) ===\n')
    for pr in ('CPU','GPU','NPU','HTP','AUTO'):
        c=b.count(pr.encode())
        if c: w.write(f'  token {pr}: {c}\n')
w.close()
print(open(out,encoding='utf-8').read())
