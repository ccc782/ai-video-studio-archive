@echo off
chcp 65001 >nul
setlocal
set "PORT=8770"
set "HERE=%~dp0"
set "BUNDLED=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"

set "PY=python"
where python >nul 2>nul
if not %errorlevel%==0 (
  if exist "%BUNDLED%" (
    set "PY=%BUNDLED%"
  ) else (
    echo.
    echo  没找到 python。装一个：https://www.python.org/downloads/
    pause
    exit /b 1
  )
)

rem 等服务起来再开浏览器
start "" cmd /c "timeout /t 2 >nul & start "" http://127.0.0.1:%PORT%"
"%PY%" "%HERE%server.py" %PORT%

echo.
echo 服务已停止。
pause
endlocal