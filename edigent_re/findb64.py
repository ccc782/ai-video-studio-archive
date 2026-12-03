import base64,sys
d=open(sys.argv[1],'rb').read()
for w in ['花字','音效','剪辑','字幕','为什么','因为','片段','视频','包装','节奏','转场','镜头','用户','步骤','操作','音乐','识别','台词','导出']:
    u=w.encode('utf-8'); b=base64.b64encode(u)
    print(w,'utf8@',d.find(u),'b64',b.decode(),'@',d.find(b))
