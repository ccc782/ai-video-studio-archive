# full structured bytecode dump: constants, names, varnames, instructions
import marshal, dis, io, sys, os, json

ENGINE = r"C:\AI\engine"
OUT = r"C:\AI Video Studio工程参考\edigent_evidence\decomp"
os.makedirs(OUT, exist_ok=True)

def dump(code, out, depth=0, path="<module>"):
    ind = "  " * depth
    out.write(f"\n{ind}# ===== {path}  args={code.co_varnames[:code.co_argcount]}  stack={code.co_stacksize} flags={code.co_flags:#x}\n")
    consts = []
    for c in code.co_consts:
        if hasattr(c, "co_code"):
            consts.append(f"<code {c.co_name}>")
        else:
            consts.append(repr(c))
    out.write(f"{ind}# consts: {', '.join(consts)}\n")
    out.write(f"{ind}# names: {code.co_names}\n")
    out.write(f"{ind}# varnames: {code.co_varnames}\n")
    out.write(f"{ind}# freevars: {code.co_freevars}  cellvars: {code.co_cellvars}\n")
    buf = io.StringIO()
    dis.dis(code, file=buf, depth=0)
    for line in buf.getvalue().splitlines():
        out.write(ind + line + "\n")
    for c in code.co_consts:
        if hasattr(c, "co_code"):
            dump(c, out, depth + 1, f"{path}.{c.co_name}")

targets = sys.argv[1:] or ["cutsnap", "mediafx", "userpy", "timemap", "track", "cutout", "matte", "separate"]
for name in targets:
    p = os.path.join(ENGINE, name + ".pyc")
    if not os.path.exists(p):
        print("missing", p); continue
    data = open(p, "rb").read()
    code = marshal.loads(data[16:])
    with open(os.path.join(OUT, name + ".full.dis.txt"), "w", encoding="utf-8") as f:
        dump(code, f, 0, "<module>")
    print("ok", name, os.path.getsize(os.path.join(OUT, name + ".full.dis.txt")))
