import re, base64
d = open(r'C:\AI Video Studio工程参考\unpacked\core.dec.bin', 'rb').read()
lines = open(r'C:\AI Video Studio工程参考\unpacked\core_strings.txt', encoding='utf-8').read().split('\n')

# locate known CJK words in various encodings
for w in ['视频', '理解', '剪辑', '镜头', '字幕', '分析', '判断', '用户', '系统', '任务']:
    for enc in ['utf-8', 'utf-16le', 'gbk']:
        b = w.encode(enc)
        idx = d.find(b)
        if idx >= 0:
            print('%-6s %-9s @%d  ctx=%r' % (w, enc, idx, d[idx-20:idx+40]))

# the big blob: decode and inspect bytes
blob = lines[2173].strip()
print('\nblob first 120:', blob[:120])
for pad in range(4):
    try:
        raw = base64.b64decode(blob + '=' * pad)
        print('pad', pad, 'decoded', len(raw), 'head', raw[:60].hex(), repr(raw[:60]))
        for enc in ['utf-8', 'utf-16le', 'gbk']:
            try:
                t = raw.decode(enc)
                print('   ', enc, 'ok, CJK:', sum('\u4e00'<=c<='\u9fff' for c in t), repr(t[:80]))
            except Exception as e:
                pass
    except Exception as e:
        print('pad', pad, 'ERR', e)
    break
