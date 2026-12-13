@echo off
rem Kajo & Bon scale bridge. Keep this window open (or run install-autostart.bat once).
cd /d "%~dp0"
"%WINDIR%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0kajo-scale.ps1" %*
if errorlevel 1 pause
