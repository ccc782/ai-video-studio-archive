import ctypes, ctypes.wintypes as wt
k32=ctypes.windll.kernel32
pid=10012
h=k32.OpenProcess(0x0010|0x0400, False, pid)
def rd(addr, size):
    buf=ctypes.create_string_buffer(size); n=ctypes.c_size_t()
    if k32.ReadProcessMemory(ctypes.c_void_p(h), ctypes.c_void_p(addr), buf, size, ctypes.byref(n)):
        return buf.raw[:n.value]
    return None
targets=[(0x21a824b8000,0xdc100),(0x21a89134000,0x20c31),(0x21a89435000,0xa2061),(0x21a89435000,0xa2561)]
for base,off in targets:
    addr=base+off
    data=rd(addr-800, 2400)
    print('\n=== 0x%x (base 0x%x +0x%x) ===' % (addr, base, off))
    if not data: print('  read failed'); continue
    txt=''.join(chr(c) if 32<=c<127 or c in (9,10,13) else '.' for c in data)
    print(txt[:1400])
k32.CloseHandle(h)
