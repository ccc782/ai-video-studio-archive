import re,sys
d=open(sys.argv[1],'rb').read()
kw=['剪辑','片段','音效','花字','字幕','画面','时间','素材','图层','导出','节奏','转场','音乐','识别','台词','包装','镜头','声音','用户','视频','步骤','操作','必须','不要','应该','因为','原因','目的','效果']
seen=set()
for off in (0,1):
    s=d[off:].decode('utf-16le',errors='ignore')
    for m in re.finditer(r'[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\n\r\t ，。！？、：；·]{10,}',s):
        t=m.group().strip()
        if len(t)<10 or t in seen: continue
        if sum(1 for k in kw if k in t)>=1:
            seen.add(t)
            print('---',len(t))
            print(t[:1200])
