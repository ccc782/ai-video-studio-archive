import base64, os, json, re
BASE = r"C:\AI Video Studio工程参考\jianying_rea\crypto\samples"
for root, dirs, files in os.walk(BASE):
    for f in sorted(files):
        if not f.endswith((".json", ".tmp")): continue
        p = os.path.join(root, f)
        b = open(p, "rb").read()
        rel = p[len(BASE)+1:]
        kind = "?"
        head = b[:40]
        if b[:1] == b"{":
            kind = "PLAINTEXT_JSON"
        else:
            s = b.strip()
            alpha = set(s.decode("latin1"))
            is_b64 = all(c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=\r\n" for c in alpha)
            kind = "B64CIPHER" if is_b64 else "OTHER:" + repr(head[:16])
            if is_b64:
                try:
                    raw = base64.b64decode(s)
                    kind += f" declen={len(raw)} mod16={len(raw)%16}"
                except Exception as e:
                    kind += " decodefail"
        print(f"{os.path.getsize(p):>9d} {kind:34s} {rel}")