import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
models=os.path.join(app,'Resources','models')
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\bytenn-layers.txt'
toks=['conv','Conv','resnet','ResNet','gru','GRU','lstm','LSTM','unet','UNet','encoder','decoder','backbone','head','downsample','upsample','bottleneck','se_block','SEBlock','transpose','depthwise','dilated','mobilenet','shufflenet','vit','ViT','patch_embed','attn','attention','norm','fc','logits','softmax','sigmoid','seg','matting','alpha','mask']
w=io.open(out,'w',encoding='utf-8')
# 选代表性的模型文件
picks=[
 ('mattingmodel/tt_matting_video_v1.0.model','抠像-视频'),
 ('mattingmodel/saliency_matting_v1.0.model','抠像-显著性'),
 ('tt_mobilevos/mobilevos_v1.1.model','对象分割'),
 ('tt_interactive_matting/tt_interactive_matting_v1.0.model','交互抠像'),
 ('facebeautifymodel/tt_facebeautify_v2.0.model','美颜'),
 ('humanparsingmodel/tt_human_parsing_for_jianying_v1.0.model','人体解析'),
 ('interpolation/lens_vfi_v1.0.model','补帧'),
 ('depthmodel/tt_depth_estimation_v3.0.model','深度'),
 ('facefitting/tt_facefitting1256_v2.0.model','人脸关键点'),
 ('handmodel/tt_hand_kp_v6.0.model','手部关键点'),
 ('idream/tt_eyegrad_v1.0.model','眼神'),
 ('freidmodel/tt_freid_v2.0.model','人脸特征'),
 ('noise_reduction/nn_denoise.bytenn','降噪'),
 ('object_tracking/bingo_objectTracking_v1.0.dat','追踪'),
 ('segment_placeholder','-'),
]
for rel,label in picks:
    p=os.path.join(models,rel)
    if not os.path.exists(p): continue
    b=open(p,'rb').read()
    c={t:b.count(t.encode()) for t in toks}
    c={k:v for k,v in c.items() if v}
    top=sorted(c.items(), key=lambda x:-x[1])[:12]
    w.write(f'\n=== {label}  {os.path.basename(rel)}  {len(b)/1048576:.2f} MB\n')
    w.write('   '+', '.join(f'{k}×{v}' for k,v in top)+'\n')
w.close()
print(open(out,encoding='utf-8').read()[:4000])
