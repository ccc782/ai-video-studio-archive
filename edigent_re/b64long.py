import re,base64
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
B=set(b'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=')
# 找出所有 400+ 的连续 base64 段
for m in re.finditer(rb'[A-Za-z0-9+/]{400,}={0,2}',d):
    seg=m.group()
    print('=== seg',m.start(),len(seg),'===')
    # 试各种解码
    for ph in range(4):
        s=seg[ph:]; s=s[:len(s)//4*4]
        try: raw=base64.b64decode(s)
        except Exception as e: continue
        # 检查是否像 XOR 加密的 UTF-8/utf16 中文: 统计字节分布
        head=raw[:32]
        print(' ph',ph,'head',head.hex())
