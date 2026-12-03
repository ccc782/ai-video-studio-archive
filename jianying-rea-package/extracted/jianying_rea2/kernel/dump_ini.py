import os
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config'
for f in ('ToolbarCfg','TrackHeaderCfg','globalSetting','commonSetting.ini'):
    p=os.path.join(base,f)
    if not os.path.exists(p): continue
    t=open(p,encoding='utf-8',errors='ignore').read()
    print('\n' + '='*18, f, f'({len(t)} B)', '='*18)
    print(t[:1500])
