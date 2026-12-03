
## gp.dll 敏感导入
  - IsDebuggerPresent  x2
  - NtQueryInformationProcess  x1
  - CreateToolhelp32Snapshot  x2
  - VirtualProtect  x2
  - WriteProcessMemory  x1
  - ReadProcessMemory  x1
  - OpenProcess  x1
  - GetProcAddress  x2
  - CreateFileW  x2
  - NtQuerySystemInformation  x1
  - SetUnhandledExceptionFilter  x2
  依赖: ADVAPI32.dll, CRYPT32.dll, KERNEL32.dll, Normaliz.dll, SHELL32.dll, SHLWAPI.dll, USER32.dll, VERSION.dll, WLDAP32.dll, WS2_32.dll, bcrypt.dll, gp.dll, ntdll.dll, parfait.dll

## gpShell.dll 敏感导入
  - IsDebuggerPresent  x1
  - NtQueryInformationProcess  x1
  - CreateToolhelp32Snapshot  x1
  - VirtualProtect  x1
  - OpenProcess  x1
  - GetProcAddress  x1
  - CreateFileW  x1
  - SetUnhandledExceptionFilter  x1
  依赖: ADVAPI32.dll, KERNEL32.dll, USERENV.dll, WTSAPI32.dll, gpShell.dll, ntdll.dll

## gpHackerProc.dll 敏感导入
  - IsDebuggerPresent  x1
  - NtQueryInformationProcess  x1
  - VirtualProtect  x1
  - VirtualProtectEx  x1
  - WriteProcessMemory  x1
  - ReadProcessMemory  x1
  - OpenProcess  x1
  - GetProcAddress  x1
  - CreateFileW  x1
  - NtQuerySystemInformation  x1
  - NtSetInformationThread  x1
  - SetUnhandledExceptionFilter  x1
  依赖: ADVAPI32.dll, CRYPT32.dll, KERNEL32.dll, Normaliz.dll, SHELL32.dll, SHLWAPI.dll, USER32.dll, USERENV.dll, VERSION.dll, WLDAP32.dll, WS2_32.dll, WTSAPI32.dll, bcrypt.dll, gpHackerProc.dll, ntdll.dll

## metasecml.dll 敏感导入
  - IsDebuggerPresent  x1
  - CreateToolhelp32Snapshot  x1
  - Process32First  x1
  - Process32Next  x1
  - ReadProcessMemory  x1
  - OpenProcess  x1
  - GetProcAddress  x1
  - WinVerifyTrust  x1
  - CreateFileW  x1
  - NtQuerySystemInformation  x1
  - SetUnhandledExceptionFilter  x1
  依赖: ADVAPI32.dll, CRYPT32.dll, IMM32.dll, KERNEL32.dll, OLEAUT32.dll, SETUPAPI.dll, SHLWAPI.dll, USER32.dll, VERSION.dll, WINHTTP.dll, WINTRUST.dll, WS2_32.dll, bcrypt.dll, metasecml.dll, ntdll.dll, ole32.dll

## VESafeGuard.dll 敏感导入
  - IsDebuggerPresent  x1
  - VirtualProtect  x1
  - GetProcAddress  x1
  - CreateFileW  x1
  - SetUnhandledExceptionFilter  x1
  依赖: KERNEL32.dll, VESafeGuard.dll

## 配置文件

### preSign.dat  2317 B
```
b'VEConfig.dll\r\nQt6Core.dll\r\nmsvcp140.dll\r\nvcruntime140.dll\r\nvcruntime140_1.dll\r\nmsvcp140_1.dll\r\nQt6Qml.dll\r\nQt6Network.dll\r\nQt6Svg.dll\r\nQt6Gui.dll\r\nmsvcp140_2.dll\r\nQt6Core5Compat.dll\r\nQt6QuickControls2.dll\r\nQt6QuickTemplates2.dll\r\nQt6Quick.dll\r\nQt6QmlModels.dll\r\nQt6OpenGL.dll\r\nQt6Widgets.dll\r\nmetasecml.dll\r\ndeviceregister_shared.dll\r\npc_push.dll\r\nlynx.dll\r\nrenderkit_windows.dll\r\never_cloud_sdk.dll\r\nPlatinumWebView.dll\r\nbase.dll\r\nbytebench.dll\r\navcodec-61.dll\r\navformat-61.dll\r\navutil-59.dll\r\nswscale-8.dll\r\npthreadVC2.dll\r\nzlib.dll\r\nswresample-5.dll\r\ndav1d.dll\r\nbytebenchsdk.dll\r\nres_pool.dll\r\nFus'
```

### lv_safe_guard.ini
```
[global]
inject_check_enable=1
inject_sign_check=0
inject_app_sign_check=1
privacy_check_enable=0
[inject_module_blacklist]
module1=nahimicosd.dll
module2=audiodevprops2.dll
module3=shellexc64.dll
module4=rtsshooks64.dll
module5=grooveex.dll
module_size=5
[app_sign_check_list]
app_sign_dir1=.
app_sign_dir1_mod1=openvino.dll
app_sign_dir1_size=1
app_sign_size=1

```
