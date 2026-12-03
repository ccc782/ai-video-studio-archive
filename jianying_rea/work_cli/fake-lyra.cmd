@echo off
echo ARGS: %*>> "%~dp0fake-lyra.log"
echo CWD: %CD%>> "%~dp0fake-lyra.log"
echo ROOTWS: %LYRA_CLI_ROOT_WORKSPACE% PLAT: %LYRA_CLI_TARGET_PLATFORM% TOKEN_SET: %JIANYING_AGENT_RUNTIME_TOKEN%>> "%~dp0fake-lyra.log"
echo {"ok":true,"type":"lyra_result","applied":true,"note":"fake lyra"} 
exit /b 0
