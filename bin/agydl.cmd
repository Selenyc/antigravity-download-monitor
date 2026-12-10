@echo off
rem download-monitor-plugin-shim
setlocal
if not defined AGYDL_DATA_DIR set "AGYDL_DATA_DIR=%USERPROFILE%\.gemini\antigravity\plugin_data\download-monitor"
set "SCRIPT=%~dp0agydl.mjs"
if not exist "%SCRIPT%" if defined AGYDL_INSTALLED_ROOT set "SCRIPT=%AGYDL_INSTALLED_ROOT%\bin\agydl.mjs"
if not exist "%SCRIPT%" set "SCRIPT=%USERPROFILE%\.gemini\config\plugins\download-monitor\bin\agydl.mjs"
if not exist "%SCRIPT%" (
  echo 找不到 agydl.mjs。请设置 AGYDL_INSTALLED_ROOT，或重新运行 scripts/install.ps1。 1>&2
  exit /b 1
)
node "%SCRIPT%" %*
exit /b %errorlevel%
