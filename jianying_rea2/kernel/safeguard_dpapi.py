import os, io, ctypes
from ctypes import wintypes
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config\safe_guard.dat'
b=open(p,'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\safeguard-dpapi.txt'
w=io.open(out,'w',encoding='utf-8')
w.write('size %d\nhead %s\n' % (len(b), b[:32].hex()))
class DATA_BLOB(ctypes.Structure):
    _fields_=[('cbData',wintypes.DWORD),('pbData',ctypes.POINTER(ctypes.c_char))]
crypt32=ctypes.windll.crypt32
kernel32=ctypes.windll.kernel32
bin_blob=DATA_BLOB(len(b), ctypes.cast(ctypes.create_string_buffer(b,len(b)), ctypes.POINTER(ctypes.c_char)))
out_blob=DATA_BLOB()
ok=crypt32.CryptUnprotectData(ctypes.byref(bin_blob), None, None, None, None, 0, ctypes.byref(out_blob))
w.write('CryptUnprotectData -> %s  err=%s\n' % (bool(ok), ctypes.GetLastError()))
if ok:
    data=ctypes.string_at(out_blob.pbData, out_blob.cbData)
    w.write('decrypted %d bytes\nhex: %s\n' % (len(data), data[:200].hex()))
    try: w.write('text: %r\n' % data[:600])
    except: pass
    kernel32.LocalFree(out_blob.pbData)
w.close()
print(open(out,encoding='utf-8').read()[:1200])
