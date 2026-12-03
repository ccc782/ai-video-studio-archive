import base64, os, json
BASE = r"C:\AI Video Studio工程参考\jianying_rea\crypto\samples"
for d in ["视频切片", "1.飘柔直接宣告倒闭_八卦线", "11月23日", "11月21日"]:
    p = os.path.join(BASE, d)
    print("=====", d)
    for f in sorted(os.listdir(p)):
        fp = os.path.join(p, f)
        if os.path.isfile(fp):
            print(f"  {os.path.getsize(fp):>9d}  {f}")
    for sub in ("Timelines", "subdraft"):
        sp = os.path.join(p, sub)
        if os.path.isdir(sp):
            for tid in os.listdir(sp):
                tp = os.path.join(sp, tid)
                if os.path.isdir(tp):
                    for f in sorted(os.listdir(tp)):
                        fp = os.path.join(tp, f)
                        if os.path.isfile(fp):
                            print(f"  [{sub}/{tid}] {os.path.getsize(fp):>9d}  {f}")