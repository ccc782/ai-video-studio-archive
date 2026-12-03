import os, io, json, codecs
d=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\12月2日'
p=os.path.join(d,'Resources','asr','958503627128bcf740b258016baba7cc_0_2405966666.json')
b=open(p,'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\asr-probe.txt'
w=io.open(out,'w',encoding='utf-8')
w.write('大小 %d B\nhead64: %s\n' % (len(b), b[:64].hex()))
for enc in ('utf-8','utf-16-le','utf-16-be','gbk'):
    try:
        t=b.decode(enc)
        w.write('\n[%s] OK 前 400 字符:\n%s\n' % (enc, t[:400]))
        try:
            j=json.loads(t)
            w.write('JSON 顶层键: %s\n' % list(j)[:12])
        except Exception as e:
            w.write('非 JSON: %s\n' % e)
        break
    except Exception as e:
        w.write('[%s] 失败 %s\n' % (enc, str(e)[:60]))
# 检查是否 base64
import base64, re
if re.match(rb'^[A-Za-z0-9+/=\r\n]+$', b[:200]):
    raw=base64.b64decode(b[:4000]+b'='*4)
    w.write('\nbase64 解码前 32: %s\n' % raw[:32].hex())
w.close()
print(open(out,encoding='utf-8').read()[:1500])
