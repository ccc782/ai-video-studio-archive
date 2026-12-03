import ctypes, time
u=ctypes.windll.user32
# 输入注入
class MOUSEINPUT(ctypes.Structure):
    _fields_=[('dx',ctypes.c_long),('dy',ctypes.c_long),('mouseData',ctypes.c_ulong),('dwFlags',ctypes.c_ulong),('time',ctypes.c_ulong),('dwExtraInfo',ctypes.POINTER(ctypes.c_ulong))]
class INPUT(ctypes.Structure):
    _fields_=[('type',ctypes.c_ulong),('mi',MOUSEINPUT),('padding',ctypes.c_ubyte*8)]
def click(x,y,double=False):
    u.SetCursorPos(x,y); time.sleep(0.3)
    def ev(flags):
        inp=INPUT(); inp.type=0
        inp.mi=MOUSEINPUT(0,0,0,flags,0,None)
        u.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))
    ev(0x0002); time.sleep(0.05); ev(0x0004); time.sleep(0.1)
    if double:
        ev(0x0002); time.sleep(0.05); ev(0x0004)
# 等价图像坐标 (650,700) -> 屏幕 (642,692)
print('双击 (642,692)')
click(642,692,True)
time.sleep(4)
import subprocess
