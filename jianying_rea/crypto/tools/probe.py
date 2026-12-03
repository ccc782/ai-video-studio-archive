import base64, os, sys, json, binascii

BASE = r"C:\AI Video Studio工程参考\jianying_rea\crypto\samples"
targets = []
for root, dirs, files in os.walk(BASE):
    for f in files:
        if f in ("draft_content.json", "draft_meta_info.json", "template-2.tmp", "draft_info.json"):
            p = os.path.join(root, f)
            ln = os.path.getsize(p)
            if ln > 500:
                targets.append((p, ln))
targets.sort(key=lambda x: x[1])

for p, ln in targets[:40]:
    b = open(p, "rb").read()
    rel = p[len(BASE)+1:]
    head = b[:12]
    print(f"=== {rel}  size={ln}")
    print("   head:", head)
    print("   tail:", b[-12:])
    printable = sum(1 for c in b[:4000] if 32 <= c < 127 or c in (9, 10, 13))
    print(f"   printable_ratio(first4k)={printable/min(len(b),4000):.3f}")
    if b[:3] == b"Abc":
        body = b[3:]
        rest = body.rstrip(b"\r\n")
        print(f"   after Abc len={len(body)} rstrip len={len(rest)} len%4={len(rest)%4}")
        try:
            raw = base64.b64decode(rest, validate=False)
            print(f"   b64dec len={len(raw)} len%16={len(raw)%16}")
            print("   dec head hex:", raw[:32].hex())
            print("   dec head asc:", raw[:32])
        except Exception as e:
            print("   b64 fail", e)
    elif b[:1] in b'{[ "' or b[:1] == b'{':
        print("   PLAINTEXT json")
    else:
        rest = b.rstrip(b"\r\n")
        print(f"   no Abc, len%4={len(rest)%4}")
        try:
            raw = base64.b64decode(rest)
            print(f"   b64dec len={len(raw)} len%16={len(raw)%16} head={raw[:32].hex()}")
        except Exception as e:
            print("   b64 fail", e)