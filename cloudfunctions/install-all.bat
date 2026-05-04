@echo off
for /d %%i in (*) do (
  echo 正在安装 %%i ...
  cd %%i
  call npm init -y
  call npm install wx-server-sdk --save
  cd ..
)
echo 所有云函数依赖安装完成！
pause