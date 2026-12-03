p=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll'
f=open(p,'rb')
f.seek(0x31e6780); b=f.read(0x2c0)
for i in range(0,len(b),16):
    row=b[i:i+16]
    hexs=' '.join(f'{c:02x}' for c in row)
    asc=''.join(chr(c) if 32<=c<127 else '.' for c in row)
    print(f'{0x31e6780+i:08x}  {hexs:<47}  {asc}')
