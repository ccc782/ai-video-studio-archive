import ctypes, ctypes.wintypes as wt
k32=ctypes.windll.kernel32
PROCESS_QUERY_INFORMATION=0x0400
PROCESS_VM_READ=0x0010
pid=34880
h=k32.OpenProcess(PROCESS_QUERY_INFORMATION|PROCESS_VM_READ, False, pid)
print('OpenProcess ->', h, 'err', ctypes.GetLastError())
if not h:
    print('读内存被拒（可能句柄保护）')
else:
    # 枚举模块找 VECreator 基址
    psapi=ctypes.windll.psapi
    arr=(ctypes.c_void_p*1024)()
    need=wt.DWORD()
    ok=psapi.EnumProcessModules(h, arr, ctypes.sizeof(arr), ctypes.byref(need))
    print('EnumProcessModules', ok, 'modules', need.value//ctypes.sizeof(ctypes.c_void_p))
    n=need.value//ctypes.sizeof(ctypes.c_void_p)
    for i in range(min(n,1024)):
        base=arr[i]
        buf=ctypes.create_unicode_buffer(260)
        psapi.GetModuleBaseNameW(h, ctypes.c_void_p(base), buf, 260)
        if 'VECreator' in buf.value:
            print('VECreator base = 0x%x  (%s)' % (base, buf.value))
            # 读 .rdata 里 kSegmentAdsorbedDistance 附近（RVA 0x9848ece）
            addr=base+0x9848ece-0x40
            nread=ctypes.c_size_t()
            rbuf=ctypes.create_string_buffer(128)
            ok2=k32.ReadProcessMemory(h, ctypes.c_void_p(addr), rbuf, 128, ctypes.byref(nread))
            print('ReadProcessMemory', ok2, 'read', nread.value, 'err', ctypes.GetLastError())
            if ok2:
                data=rbuf.raw[:nread.value]
                print('内容前 120 字节(ascii):')
                print(''.join(chr(c) if 32<=c<127 else '.' for c in data))
            break
    k32.CloseHandle(h)
