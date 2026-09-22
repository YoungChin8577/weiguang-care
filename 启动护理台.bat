@echo off
chcp 65001 >nul
title 微光同行 - 胶质瘤护理台
cd /d %~dp0
echo 正在启动护理台...
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  node server.js
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  python -m http.server 8765
  goto :eof
)
echo 未找到 Node.js 或 Python，请直接双击打开 dist 目录中的单文件版。
pause
