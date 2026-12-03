"""提取 silence/filler 处理的具体实现，补齐粗剪逻辑。"""
import re

FRA = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\file-ref-args-DuLev8h5.js"
SK = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\skill-DDj7cNYA.js"
src = open(FRA, encoding="utf-8", errors="replace").read()
sk = open(SK, encoding="utf-8", errors="replace").read()

print("=== silence 上下文（file-ref-args）===")
for m in list(re.finditer(r"silence", src, re.IGNORECASE))[:5]:
    k = m.start()
    print("  ...", src[max(0,k-200):k+300].replace("\n"," ")[:480])
    print()

print("=== filler 上下文（skill）===")
for m in list(re.finditer(r"filler", sk, re.IGNORECASE))[:3]:
    k = m.start()
    print("  ...", sk[max(0,k-250):k+350].replace("\n"," ")[:560])
    print()

print("=== smooth_audio / isolate_voice ===")
for name in ["smooth_audio", "isolate_voice", "smoothAudio"]:
    for m in list(re.finditer(re.escape(name), src))[:1]:
        k = m.start()
        print("  %s: ...%s" % (name, src[max(0,k-150):k+400].replace("\n"," ")[:500]))
        print()
