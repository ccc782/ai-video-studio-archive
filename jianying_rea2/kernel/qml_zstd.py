import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
print('zstd 魔数 28 b5 2f fd 出现次数:', b.count(b'\x28\xb5\x2f\xfd'))
print('lz4  魔数 04 22 4d 18 出现次数:', b.count(b'\x04\x22\x4d\x18'))
print('gzip 1f 8b 出现次数:', b.count(b'\x1f\x8b'))
print('zlib 78 9c 出现次数:', b.count(b'\x78\x9c'))
# 时间线 QML 的注册名在不在（qmltypes 里会有）
for n in ('MainTimeLine.qml','MainTimeLineTrackAudioAdsorb.qml','MainTimeLineTrack.qml'):
    for enc in ('utf-8','utf-16-le'):
        c=b.count(n.encode(enc))
        if c: print('%-38s [%s] x%d' % (n, enc, c))
# 明文 qml 区内是否含 timeline 关键字
seg=b[0x7e00000:0x9800000]
for k in (b'MainTimeLine', b'Adsorb', b'timeLine', b'Timeline'):
    print('QML 区含 %-14s : %d' % (k.decode(), seg.count(k)))
