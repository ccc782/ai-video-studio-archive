import os, io, time, collections
ud=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data'
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\material-cache.md'
w=io.open(out,'w',encoding='utf-8')
# 1) 本地素材缓存目录
dirs=[
 ('Cache\\effect', os.path.join(ud,'Cache','effect')),
 ('Cache\\DynamicDownloader', os.path.join(ud,'Cache','DynamicDownloader')),
 ('Cache\\onlineMaterial', os.path.join(ud,'Cache','onlineMaterial')),
 ('Resources\\template_sticker', os.path.join(app,'Resources','template_sticker')),
 ('Resources\\lumi_js_resources', os.path.join(app,'Resources','lumi_js_resources')),
 ('Resources\\DefaultAdjustBundle', os.path.join(app,'Resources','DefaultAdjustBundle')),
 ('Resources\\CloudMaterial', os.path.join(app,'Resources','CloudMaterial')),
]
w.write('# 本地素材缓存盘点\n\n')
for label,p in dirs:
    if not os.path.isdir(p):
        w.write('## %s  (缺失)\n\n' % label); continue
    n=0; tot=0; ext=collections.Counter()
    newest=0
    for dp,dn,fn in os.walk(p):
        for f in fn:
            fp=os.path.join(dp,f)
            try: s=os.path.getsize(fp); m=os.path.getmtime(fp)
            except: continue
            n+=1; tot+=s; ext[os.path.splitext(f)[1].lower()]+=1
            newest=max(newest,m)
    w.write('## %s\n\n文件 %d，%.1f MB，最近修改 %s\n\n扩展名: %s\n\n' % (
        label, n, tot/1048576, time.strftime('%Y-%m-%d %H:%M', time.localtime(newest)) if newest else '-',
        dict(ext.most_common(8))))
    # 抽样目录结构（前 12 个一级子项）
    subs=sorted(os.listdir(p))[:12]
    w.write('一级子项样例: %s\n\n' % ', '.join(subs))
w.close()
print(open(out,encoding='utf-8').read()[:2200])
