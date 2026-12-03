import re
p = r'C:\AI Video Studio工程参考\unpacked\core.dec.bin'
d = open(p, 'rb').read()
# V8 code cache stores strings as UTF-8/UTF-16/one-byte; pull all printable runs
out = []
for m in re.finditer(rb'[\x20-\x7e]{5,}', d):
    s = m.group().decode('ascii', 'ignore')
    out.append(s)
open(r'C:\AI Video Studio工程参考\unpacked\core_strings.txt', 'w', encoding='utf-8').write('\n'.join(out))
print('runs', len(out))

# also utf-16le
u16 = []
for m in re.finditer(rb'(?:[\x20-\x7e]\x00){4,}', d):
    u16.append(m.group().decode('utf-16le', 'ignore'))
open(r'C:\AI Video Studio工程参考\unpacked\core_strings_u16.txt', 'w', encoding='utf-8').write('\n'.join(u16))
print('u16 runs', len(u16))
