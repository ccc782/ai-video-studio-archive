import os, io, re, collections
ud=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\onnx-ops.txt'
w=io.open(out,'w',encoding='utf-8')
ops=['Conv','ConvTranspose','MatMul','Gemm','LSTM','GRU','RNN','Attention','LayerNormalization','BatchNormalization','LayerNorm','Relu','Sigmoid','Tanh','Softmax','MaxPool','AveragePool','Resize','Concat','Add','Mul','Transpose','Reshape','Slice','Gather','Einsum','MultiHeadAttention','Pad','Clip','LeakyRelu','PRelu','DepthToSpace','SpaceToDepth','Upsample','ConvInteger','QLinearConv','DynamicQuantizeLinear']
d=os.path.join(ud,'SupplysStore','local-asr-supplies','948AFCDD-8EA5-4B81-94E4-2D80DAF17E58')
files=[f for f in os.listdir(d) if f.endswith('.onnx')]
for f in files:
    p=os.path.join(d,f)
    b=open(p,'rb').read()
    c={op:len(re.findall(op.encode(), b)) for op in ops}
    c={k:v for k,v in c.items() if v}
    w.write(f'\n=== {f}  {len(b)/1048576:.1f} MB\n')
    for k,v in sorted(c.items(), key=lambda x:-x[1]):
        w.write(f'   {k:24s} {v}\n')
    # 输入输出名
    names=set()
    for m in re.finditer(rb'[a-zA-Z_][a-zA-Z0-9_\.:]{3,40}', b):
        s=m.group().decode('ascii')
        if s in ('input','output','encoder','decoder','mel','fbank','feats','speech','tokens','logits','text') : names.add(s)
    if names: w.write('   名字命中: '+', '.join(sorted(names))+'\n')
# CLIP
clip=os.path.join(r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552','Resources','canvas_agent','models','chinese-clip-vit-base-patch16','onnx','model_quantized.onnx')
if os.path.exists(clip):
    b=open(clip,'rb').read()
    c={op:len(re.findall(op.encode(), b)) for op in ops}
    c={k:v for k,v in c.items() if v}
    w.write(f'\n=== CLIP model_quantized.onnx  {len(b)/1048576:.1f} MB\n')
    for k,v in sorted(c.items(), key=lambda x:-x[1]): w.write(f'   {k:24s} {v}\n')
w.close()
print(open(out,encoding='utf-8').read()[:3500])
