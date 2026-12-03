import ctypes, ctypes.wintypes as wt, re, time
k32=ctypes.windll.kernel32
pid=10012
h=k32.OpenProcess(0x0010|0x0400, False, pid)
print('handle', h)
if not h: raise SystemExit('OpenProcess failed')
class MBI(ctypes.Structure):
    _fields_=[('BaseAddress',ctypes.c_void_p),('AllocationBase',ctypes.c_void_p),
              ('AllocationProtect',wt.DWORD),('RegionSize',ctypes.c_size_t),
              ('State',wt.DWORD),('Protect',wt.DWORD),('Type',wt.DWORD)]
MEM_COMMIT=0x1000
READABLE={0x02,0x04,0x20,0x40,0x80}
addr=0; end=0x7fffffffffff
hits_import=[]; hits_main=[]; total=0; regions=0
t0=time.time()
while addr < end:
    mbi=MBI()
    if not k32.VirtualQueryEx(ctypes.c_void_p(h), ctypes.c_void_p(addr), ctypes.byref(mbi), ctypes.sizeof(mbi)):
        break
    if mbi.State==MEM_COMMIT and (mbi.Protect & 0xFF) in READABLE and mbi.Type in (0x20000, 0x40000, 0x1000000):
        size=min(mbi.RegionSize, 32*1024*1024)
        buf=ctypes.create_string_buffer(size)
        n=ctypes.c_size_t()
        if k32.ReadProcessMemory(ctypes.c_void_p(h), ctypes.c_void_p(mbi.BaseAddress), buf, size, ctypes.byref(n)):
            data=buf.raw[:n.value]; regions+=1; total+=len(data)
            if b'import QtQuick' in data:
                for m in re.finditer(rb'import QtQuick', data):
                    hits_import.append((mbi.BaseAddress, m.start()))
            if b'MainTimeLine' in data:
                for m in re.finditer(rb'MainTimeLine', data):
                    hits_main.append((mbi.BaseAddress, m.start()))
    nxt=(mbi.BaseAddress or addr)+mbi.RegionSize
    if nxt<=addr: break
    addr=nxt
k32.CloseHandle(h)
print('扫描 %d 个区域 / %.1f MB / %.0fs' % (regions, total/1048576, time.time()-t0))
print('"import QtQuick" 命中 %d 处' % len(hits_import))
print('"MainTimeLine" 命中 %d 处' % len(hits_main))
for b,o in hits_import[:5]: print('  import @ base 0x%x +0x%x' % (b,o))
for b,o in hits_main[:5]: print('  MainTimeLine @ base 0x%x +0x%x' % (b,o))
