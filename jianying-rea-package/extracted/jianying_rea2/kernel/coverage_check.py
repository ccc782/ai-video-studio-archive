import os, io, re, glob
root=r'C:\AI Video Studio工程参考'
docs=[]
for base in (os.path.join(root,'jianying_rea'), os.path.join(root,'jianying_rea2')):
    for dp,dn,fn in os.walk(base):
        for f in fn:
            if f.endswith('.md'): docs.append(os.path.join(dp,f))
out=io.open(os.path.join(root,'jianying_rea2','kernel','_scratch','coverage-check.txt'),'w',encoding='utf-8')
topics={
 '关键帧/插值':['keyframe','KFType','bezier','插值'],
 '导出参数/GOP/码率':['GOP','码率','bitrate','export_range','导出参数','CRF','QP'],
 '反调试/完整性':['VESafeGuard','preSign','VEFileVerify','lv_safe_guard','反调试','完整性校验'],
 'QML资源/qrc':['qrc','QML','enableQtTrackQml'],
 'vimo资源体系':['vimo://','resource_id','素材ID','resource-id'],
 '子草稿/subdraft':['subdraft','子草稿'],
 '多机位':['多机位','multicam','MultiTimeline'],
 '命名管道帧协议':['pipe','管道','external-video-source','帧头'],
 'mojo接口':['mojo','.mojom','DeepAgentService'],
 'CEF bridge':['CEF','bridge','postMessage','bindings'],
 'byteNN容器':['bytenn','BM 魔数','byteNN'],
 '向量索引':['ptl_','向量索引','faiss'],
 '音频引擎/混音':['audioeffect','混音','总线','loudness'],
 '插件体系':['plugin','插件','Resources\\po'],
 '云侧协议':['sscronet','登录态','Cookie','AIGC 任务'],
 '色彩管理/HDR':['color_space','HDR','ACES','色彩管理'],
 '字体/文本排版':['字体子集','富文本','text_template','字形'],
 '吸附阈值算法':['阈值','候选集','吸附阈值'],
}
out.write(f'文档数 {len(docs)}\n')
for name,kws in topics.items():
    hits=[]
    for d in docs:
        t=open(d,encoding='utf-8',errors='ignore').read()
        c=sum(t.lower().count(k.lower()) for k in kws)
        if c: hits.append((c,os.path.basename(d)))
    hits.sort(reverse=True)
    out.write(f'\n== {name}: 总命中 {sum(c for c,_ in hits)}  文件 {len(hits)}\n')
    for c,f in hits[:4]: out.write(f'   {f}  x{c}\n')
out.close()
print('ok')
