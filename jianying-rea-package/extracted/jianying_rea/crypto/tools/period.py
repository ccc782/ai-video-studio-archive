import base64, os
BASE = r"C:\AI Video Studio工程参考\jianying_rea\crypto\samples"

def dec(p):
    b = open(p, "rb").read().strip()
    return base64.b64decode(b)

files = {
 "plr_content": os.path.join(BASE, "1.飘柔直接宣告倒闭_八卦线", "draft_content.json"),
 "sp_content":  os.path.join(BASE, "视频切片", "draft_content.json"),
 "1123":        os.path.join(BASE, "11月23日", "draft_content.json"),
 "1121":        os.path.join(BASE, "11月21日", "draft_content.json"),
}
def printable(b):
    return sum(1 for c in b if 32 <= c < 127 or c in (9,10,13))/max(1,len(b))

for name, p in files.items():
    c = dec(p)
    print(f"== {name} len={len(c)}")
    res = []
    maxp = min(2048, len(c)//4)
    for per in range(1, maxp):
        n = min(len(c)-per, 20000)
        x = bytes(a ^ b for a, b in zip(c[:n], c[per:per+n]))
        res.append((printable(x), per))
    res.sort(reverse=True)
    print("   top periods:", [(f"{pr:.3f}", per) for pr, per in res[:8]])
    # also single-shift printable baseline
    print("   mean printable:", sum(r[0] for r in res)/len(res))