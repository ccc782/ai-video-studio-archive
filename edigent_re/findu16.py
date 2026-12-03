import sys
d=open(sys.argv[1],'rb').read()
for w in ['花字','音效','剪辑','字幕','为什么','因为','片段','视频','读台词','看画面','参考','风格','加东西','在这','这秒','这一']:
    b=w.encode('utf-16le')
    print(w,'utf16le@',d.find(b))
