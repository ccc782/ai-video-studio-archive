import json, io, os, re
d=r'C:\AI Video Studio工程参考\jianying_rea2\security'
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=os.path.join(d,'GUARD-MECHANISM.md')
w=io.open(out,'w',encoding='utf-8')
sens=['IsDebuggerPresent','CheckRemoteDebuggerPresent','NtQueryInformationProcess','OutputDebugString','CreateToolhelp32Snapshot','Process32First','Process32Next','Module32First','VirtualProtect','VirtualProtectEx','WriteProcessMemory','ReadProcessMemory','OpenProcess','CreateRemoteThread','SetWindowsHookEx','GetProcAddress','LoadLibrary','WinVerifyTrust','CryptVerifySignature','BCryptVerifySignature','CreateFileW','NtQuerySystemInformation','QueryFullProcessImageName','EnumProcesses','SymInitialize','MiniDumpWriteDump','NtSetInformationThread','LdrRegisterDllNotification','RegOpenKeyEx','AddVectoredExceptionHandler','SetUnhandledExceptionFilter']
for n in ('gp','gpShell','gpHackerProc','metasecml','VESafeGuard'):
    p=os.path.join(d,'imports-'+n+'.json')
    if not os.path.exists(p): continue
    j=json.load(open(p,encoding='utf-8-sig'))
    raw=json.dumps(j, ensure_ascii=False)
    w.write('\n## '+n+'.dll 敏感导入\n')
    hit=False
    for s in sens:
        c=raw.count('"'+s+'"')
        if c: w.write('  - '+s+'  x'+str(c)+'\n'); hit=True
    if not hit: w.write('  （无命中）\n')
    dlls=sorted(set(re.findall(r'"([A-Za-z0-9_\-\.]+\.(?:dll|DLL))"', raw)))
    keep=[x for x in dlls if not x.lower().startswith(('api-ms','kernelbase'))]
    w.write('  依赖: '+', '.join(keep[:20])+'\n')
w.write('\n## 配置文件\n')
for f in ('preSign.dat','safe_guard.dat'):
    p=os.path.join(app,f)
    if os.path.exists(p):
        b=open(p,'rb').read()
        w.write('\n### '+f+'  '+str(len(b))+' B\n```\n'+repr(b[:600])+'\n```\n')
p=os.path.join(r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config','lv_safe_guard.ini')
if os.path.exists(p):
    t=open(p,encoding='utf-8',errors='ignore').read()
    w.write('\n### lv_safe_guard.ini\n```\n'+t[:800]+'\n```\n')
w.close()
print('written', os.path.getsize(out))
