@echo off
cd /d "%~dp0"
set PORT=31864
echo CampusDrive local demo - keep this window open. Press Ctrl+C to stop.
echo http://127.0.0.1:31864
start "" "http://127.0.0.1:31864"
node server.js --demo
pause
