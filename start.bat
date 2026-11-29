@echo off
title Pyxel Studio Server
cd /d "%~dp0backend"
echo Starting Pyxel Studio at http://127.0.0.1:8000 ...
start http://127.0.0.1:8000
"%~dp0backend\.venv\Scripts\python.exe" run.py
pause
