@echo off
rem Start the Kajo scale bridge automatically, hidden, every time this user signs in to Windows.
cd /d "%~dp0"
schtasks /Create /F /SC ONLOGON /RL LIMITED /TN "Kajo Scale Bridge" /TR "\"%WINDIR%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe\" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%~dp0kajo-scale.ps1\""
if errorlevel 1 (echo Could not create the task. & pause & exit /b 1)
schtasks /Run /TN "Kajo Scale Bridge"
echo Done. The bridge now runs in the background and starts with Windows.
pause
