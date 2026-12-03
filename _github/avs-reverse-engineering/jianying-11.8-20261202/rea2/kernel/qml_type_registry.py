import ctypes, ctypes.wintypes as wt, re, io
k32=ctypes.windll.kernel32
pid=10012
h=k32.OpenProcess(0x0010|0x0400, False, pid)
class MBI(ctypes.Structure):
    _fields_=[('BaseAddress',ctypes.c_void_p),('AllocationBase',ctypes.c_void_p),
              ('AllocationProtect',wt.DWORD),('RegionSize',ctypes.c_size_t),
              ('State',wt.DWORD),('Protect',wt.DWORD),('Type',wt.DWORD)]
MEM_COMMIT=0x1000; READABLE={0x02,0x04,0x20,0x40,0x80}
addr=0; chunks=[]
small_type=set()
lst_prop=set()
tl_names=set()
while True:
    mbi=MBI()
    if not k32.VirtualQueryEx(ctypes.c_void_p(h), ctypes.c_void_p(addr), ctypes.byref(mbi), ctypes.sizeof(mbi)): break
    if mbi.State==MEM_COMMIT and (mbi.Protect & 0xFF) in READABLE and mbi.Type in (0x20000,0x40000,0x1000000,0x4000000):
        size=min(mbi.RegionSize, 32*1024*1024)
        buf=ctypes.create_string_buffer(size); n=ctypes.c_size_t()
        if k32.ReadProcessMemory(ctypes.c_void_p(h), ctypes.c_void_p(mbi.BaseAddress), buf, size, ctypes.byref(n)):
            d=buf.raw[:n.value]
            for m in re.finditer(rb'QQmlListProperty<([A-Za-z0-9_:]{2,60})>', d):
                lst_prop.add(m.group(1).decode())
            # TimeLine/XXX 形式（UTF-16 与 ascii 都试）
            for m in re.finditer(rb'T(?:\x00)?i(?:\x00)?m(?:\x00)?e(?:\x00)?[Ll](?:\x00)?i(?:\x00)?n(?:\x00)?e(?:\x00)?/(?:[A-Za-z0-9_](?:\x00)?){2,50}', d):
                try:
                    t=m.group().decode('utf-16-le' if b'\x00' in m.group() else 'ascii')
                    tl_names.add(t)
                except: pass
    nxt=(mbi.BaseAddress or addr)+mbi.RegionSize
    if nxt<=addr: break
    addr=nxt
k32.CloseHandle(h)
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-type-registry.txt'
w=io.open(out,'w',encoding='utf-8')
w.write('# 运行时 QML 类型注册表（从进程内存提取）\n\n')
w.write('## QQmlListProperty<T> 共 %d 个\n\n```\n' % len(lst_prop))
for t in sorted(lst_prop): w.write(t+'\n')
w.write('```\n\n## TimeLine/ 类型名 共 %d 个\n\n```\n' % len(tl_names))
for t in sorted(tl_names): w.write(t+'\n')
w.write('```\n')
w.close()
print('QQmlListProperty %d 个，TimeLine/ 类型 %d 个' % (len(lst_prop), len(tl_names)))
print('\n时间线相关 ViewModel/组件（含 TimeLine 关键字）:')
for t in sorted(lst_prop):
    if 'Time' in t or 'Timeline' in t or 'Track' in t or 'Segment' in t or 'Cursor' in t:
        print('  ', t)
print('\nTimeLine/ 样例:')
for t in sorted(tl_names)[:25]: print('  ', t)
