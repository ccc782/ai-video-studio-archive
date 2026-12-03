import os, io, binascii
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
samples=[
 r'Resources\models\models\skinunified_v1.0_size1.bytenn',
 r'Resources\models\models\jy_compressShotDetectBackbone_v1.0_size0.bytenn',
 r'Resources\models\noise_reduction\nn_denoise.bytenn',
 r'Resources\models\mattingmodel\tt_matting_video_v1.0.model',
 r'Resources\models\facebeautifymodel\tt_facebeautify_v2.0.model',
 r'Resources\models\interpolation\lens_vfi_v1.0.model',
 r'Resources\models\object_tracking\bingo_objectTracking_v1.0.dat',
]
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\model-headers.txt'
w=io.open(out,'w',encoding='utf-8')
for s in samples:
    p=os.path.join(app,s)
    if not os.path.exists(p):
        w.write('\n--- %s: MISSING\n' % s); continue
    b=open(p,'rb').read(96)
    asc=''.join(chr(c) if 32<=c<127 else '.' for c in b)
    w.write('\n--- %s  %d B\n' % (os.path.basename(s), os.path.getsize(p)))
    w.write('hex  : '+binascii.hexlify(b[:48]).decode()+'\n')
    w.write('ascii: '+asc[:48]+'\n')
w.close()
print('written')
