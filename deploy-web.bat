@echo off
REM ============================================================
REM  推送 Web 产物到 gh-pages 分支（供 Vercel / GitHub Pages 部署）
REM
REM  产物来源：_vercel_dist/（由 _make_vercel.py 生成）
REM  目标分支：gh-pages（orphan，只含静态文件，不含源码）
REM
REM  前置：
REM    1. pnpm build:web          构建 Web 产物
REM    2. python _make_vercel.py  生成部署包
REM
REM  用法：在 kiss-translator 目录下双击本文件
REM ============================================================

setlocal
cd /d "%~dp0"

if not exist "_vercel_dist\index.html" (
  echo [ERROR] _vercel_dist\index.html 不存在。
  echo         请先运行：
  echo           pnpm build:web
  echo           python _make_vercel.py
  exit /b 1
)

echo ============================================================
echo  推送产物到 gh-pages
echo ============================================================
echo.

set "TMPDIR=%TEMP%\translate-deploy-%RANDOM%"
mkdir "%TMPDIR%"
xcopy /E /I /Y /Q "_vercel_dist" "%TMPDIR%" >nul

pushd "%TMPDIR%"
git init -q
git checkout -q -b gh-pages
git add -A
git -c user.name="ZhiYi Deploy" -c user.email="noreply@miyucaicai.cn" commit -q -m "deploy: web build"
git remote add origin https://github.com/anbeime/translate.git

echo 推送中（19.3 MB，首次可能较慢）...
git push -f origin gh-pages
set "RC=%ERRORLEVEL%"
popd

rmdir /S /Q "%TMPDIR%"

if "%RC%"=="0" (
  echo.
  echo [OK] 已推送到 gh-pages 分支。
  echo.
  echo 下一步 - Vercel：
  echo   1. vercel.com -^> Add New -^> Project -^> 选 anbeime/translate
  echo   2. Framework Preset = Other
  echo   3. Root Directory     = ./        ^(仓库根^)
  echo   4. Build Command      = 留空 + Override
  echo   5. Output Directory   = 留空 + Override
  echo   6. Install Command    = 留空 + Override
  echo   7. Settings -^> Git -^> Production Branch 改为 gh-pages
  echo   8. Deploy，拿到 xxx.vercel.app 地址
  echo   9. Settings -^> Domains 添加 translate.miyucaicai.cn
  echo  10. 按 Vercel 提示到 DNS 添加解析记录
) else (
  echo.
  echo [FAIL] 推送失败（退出码 %RC%）。请检查网络与仓库权限。
)

endlocal
