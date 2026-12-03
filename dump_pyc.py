import marshal, dis, sys, os, types

def load_pyc(path):
    with open(path, 'rb') as f:
        f.read(16)  # header: magic(4)+flags(4)+mtime(4)+size(4) for 3.7+
        return marshal.load(f)

def dump_code(co, out, indent=0, seen=None):
    if seen is None:
        seen = set()
    pad = '  ' * indent
    out.write(f'\n{pad}=== CODE {co.co_name} (args={co.co_argcount} varnames={co.co_varnames[:co.co_argcount]}) ===\n')
    # constants that are strings
    strs = [c for c in co.co_consts if isinstance(c, str)]
    if strs:
        out.write(pad + 'CONSTS:\n')
        for s in strs:
            out.write(pad + '  |' + s.replace('\n', '\\n')[:500] + '\n')
    nums = [c for c in co.co_consts if isinstance(c, (int, float, bool)) and not isinstance(c, bool)]
    if nums:
        out.write(pad + 'NUMS: ' + repr(nums)[:400] + '\n')
    out.write(pad + 'NAMES: ' + repr(co.co_names)[:600] + '\n')
    out.write(pad + 'DIS:\n')
    import io
    buf = io.StringIO()
    dis.dis(co, file=buf)
    for line in buf.getvalue().split('\n'):
        out.write(pad + '  ' + line + '\n')
    for c in co.co_consts:
        if isinstance(c, types.CodeType):
            dump_code(c, out, indent + 1, seen)

base = r'D:\Edigent\engine'
outdir = r'C:\AI Video Studio工程参考\decompiled'
os.makedirs(outdir, exist_ok=True)
for name in ['asr_worker','cutout','export','fx','matte','prepare','refpages','replay_sfx','separate','timemap','track','usage_report']:
    path = os.path.join(base, name + '.pyc')
    try:
        co = load_pyc(path)
        with open(os.path.join(outdir, name + '.dis.txt'), 'w', encoding='utf-8') as out:
            out.write(f'FILE {name}.pyc\n')
            dump_code(co, out)
        print(name, 'OK', os.path.getsize(os.path.join(outdir, name + '.dis.txt')))
    except Exception as e:
        print(name, 'ERR', e)
