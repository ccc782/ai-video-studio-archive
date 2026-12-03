import ctypes, time
u=ctypes.windll.user32
k=ctypes.windll.kernel32
# 找主窗口
EnumProc=ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.POINTER(ctypes.c_int))
found=[]
def cb(hwnd, lp):
    pid=ctypes.c_ulong()
    u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    import subprocess
    return True
# 用 GetForegroundWindow 看当前前台
fg=u.GetForegroundWindow()
buf=ctypes.create_unicode_buffer(300)
u.GetWindowTextW(fg, buf, 300)
print('当前前台:', buf.value)
pid=ctypes.c_ulong()
u.GetWindowThreadProcessId(fg, ctypes.byref(pid))
print('前台 pid', pid.value)
# 枚举所有顶层窗口找剪映
hwnds=[]
@ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
def enum_cb(hwnd, lp):
    if u.IsWindowVisible(hwnd):
        b=ctypes.create_unicode_buffer(300)
        u.GetWindowTextW(hwnd, b, 300)
        if '剪映' in b.value:
            hwnds.append((hwnd, b.value))
    return True
u.EnumWindows(enum_cb, None)
print('剪映窗口:', [(hex(h), t) for h,t in hwnds])
if hwnds:
    h=hwnds[0][0]
    u.ShowWindow(h, 9)   # SW_RESTORE
    u.SetForegroundWindow(h)
    time.sleep(1.5)
    print('已置前')
