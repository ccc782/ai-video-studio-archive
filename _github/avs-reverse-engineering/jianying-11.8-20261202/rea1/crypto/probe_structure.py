import os, collections, json
S = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
samples = ["视频切片","11月21日","11月23日","1.飘柔直接宣告倒闭_八卦线"]
for s in samples:
    p = os.path.join(S, s, "draft_content.json")
    if not os.path.exists(p): print(s,"MISSING"); continue
    d = open(p,"rb").read()
    print("="*70)
    print(s, "size", len(d))
    print("head80:", d[:80])
    print("tail40:", d[-40:])
    c = collections.Counter(d)
    print("unique bytes:", len(c), "distinct chars:", len(set(d)))
    print("charset:", "".join(chr(b) for b in sorted(c) if 32 <= b < 127)[:120])
    nonprint = sum(1 for b in d if b < 32 or b > 126)
    print("nonprintable bytes:", nonprint)
    # Abc-stripped
    body = d[3:]
    print("body len", len(body), "mod4 =", len(body)%4)
    print("body head60:", body[:60])
