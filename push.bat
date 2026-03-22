@echo off
cd /d "E:\bhartnix ai"
git add .
set /p msg="Commit message likho: "
git commit -m "%msg%"
git push
echo.
echo ✅ Push ho gaya!
pause