@echo off
set "LYRA=C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\lyra-cli.exe"
set "HOSTEXE=C:\Users\xinwang\AppData\Local\Temp\jyhost\JianyingPro.exe"
"%HOSTEXE%" /c "%LYRA% %*"
exit /b %ERRORLEVEL%