import os, re, io
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\settings-keys.txt'
files=['ToolbarCfg','TrackHeaderCfg','globalSetting','commonSetting.ini','keymapSettings','draftLayoutConfig.ini','ve_ab_conf.ini']
w=io.open(out,'w',encoding='utf-8')
for f in files:
    p=os.path.join(base,f)
    if not os.path.exists(p): continue
    t=open(p,encoding='utf-8',errors='ignore').read()
    keys=re.findall(r'^([A-Za-z_][\w\.]*)\s*=', t, re.M)
    w.write(f'\n===== {f} ({len(t)} B, {len(keys)} keys) =====\n')
    for k in keys: w.write(k+'\n')
w.close()
print('written', out, os.path.getsize(out))
# 打印与吸附/联动/预览/缩放相关的键
t=open(out,encoding='utf-8').read()
import re as r2
print('\n=== 相关键 ===')
for ln in t.split('\n'):
    if r2.search(r'(adsor|snap|link|preview|zoom|scale|magnet|track|mark|fold)', ln, r2.I):
        print(' ', ln)
