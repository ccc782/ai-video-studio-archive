import struct, os

f = r'C:\Users\xinwang\Downloads\Edigent-Setup-1.0.0.exe'

# dump context around each "Inno Setup"
needle = b'Inno Setup'
with open(f, 'rb') as fh:
    data_head = fh.read(2 * 1024 * 1024)  # first 2MB likely holds stub/version strings

print('=== Inno Setup string contexts (first 2MB) ===')
pos = 0
while True:
    i = data_head.find(needle, pos)
    if i < 0:
        break
    print('@%d: %r' % (i, data_head[max(0, i-80):i+120]))
    pos = i + 1

# PE header parse
print('\n=== PE headers ===')
pe = data_head.find(b'PE\0\0')
print('PE offset', pe)
machine, nsec, timestamp = struct.unpack_from('<HHI', data_head, pe+4)
opt_size = struct.unpack_from('<H', data_head, pe+20)[0]
print('machine %04x sections %d timestamp %d opt_size %d' % (machine, nsec, timestamp, opt_size))
opt_off = pe + 24
magic = struct.unpack_from('<H', data_head, opt_off)[0]
print('magic', hex(magic))
sec_off = opt_off + opt_size
for s in range(nsec):
    name = data_head[sec_off+s*40:sec_off+s*40+8].rstrip(b'\0')
    vsize, vaddr, rsize, raddr = struct.unpack_from('<IIII', data_head, sec_off+s*40+8)
    print('  %-8s vsize=%-10d vaddr=%-8d rawsize=%-10d rawaddr=%d' % (name.decode('latin1'), vsize, vaddr, rsize, raddr))
