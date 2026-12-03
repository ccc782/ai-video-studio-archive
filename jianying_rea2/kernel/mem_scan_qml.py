import ctypes, ctypes.wintypes as wt, re
k32=ctypes.windll.kernel32
pid=34880
h=k32.OpenProcess(0x0010|0x0400, False, pid)
print('handle', h)
class MBI(ctypes.Structure):
    _fields_=[('BaseAddress',ctypes.c_void_p),('AllocationBase',ctypes.c_void_p),
              ('AllocationProtect',wt.DWORD),('RegionSize',ctypes.c_size_t),
              ('State',wt.DWORD),('Protect',wt.DWORD),('Type',wt.DWORD)]
MEM_COMMIT=0x1000
READABLE={0x02,0x04,0x20,0x40,0x80}
VEC_BASE=0x7fffac940000
addr=VEC_BASE; end=VEC_BASE+0x11000000
chunks=[]; total=0
while addr < end:
    mbi=MBI()
    if not k32.VirtualQueryEx(ctypes.c_void_p(h), ctypes.c_void_p(addr), ctypes.byref(mbi), ctypes.sizeof(mbi)):
        break
    if mbi.State==MEM_COMMIT and (mbi.Protect & 0xFF) in READABLE:
        size=min(mbi.RegionSize, 64*1024*1024)
        buf=ctypes.create_string_buffer(size)
        n=ctypes.c_size_t()
        if k32.ReadProcessMemory(ctypes.c_void_p(h), ctypes.c_void_p(mbi.BaseAddress), buf, size, ctypes.byref(n)):
            data=buf.raw[:n.value]
            if b'Adsorb' in data:
                chunks.append((mbi.BaseAddress, data)); total+=len(data)
    nxt=(mbi.BaseAddress or addr)+mbi.RegionSize
    if nxt<=addr: break
    addr=nxt
print('chunks with Adsorb: %d, %.1f MB' % (len(chunks), total/1048576))
k32.CloseHandle(h)
found=0
for base,data in chunks:
    for m in re.finditer(rb'Adsorb', data):
        s=max(0,m.start()-700); e=min(len(data), m.start()+700)
        ctx=data[s:e]
        if b'property' in ctx or b'import QtQuick' in ctx or b'function' in ctx:
            txt=''.join(chr(c) if 32<=c<127 else '.' for c in ctx)
            print('\n=== base 0x%x off 0x%x ===' % (base, m.start()))
            print(txt[:800])
            found+=1
            if found>=4: break
    if found>=4: break
print('\nQML-form hits:', found)
