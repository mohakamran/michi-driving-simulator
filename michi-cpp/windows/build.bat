@echo off
rem Builds the game on Windows: windows\build.bat   (first: tools/setup.sh in Git Bash). The game is dist\MICHI\MICHI.exe
cd /d "%~dp0.."
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath`) do call "%%i\VC\Auxiliary\Build\vcvars64.bat"
cmake -G Ninja -S . -B build/win -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=clang-cl || exit /b 1
ninja -C build/win -k 0 || exit /b 1
if not exist dist\MICHI mkdir dist\MICHI
copy /y build\win\MICHI.exe dist\MICHI\ >nul || exit /b 1
xcopy /e /i /q /y /d assets dist\MICHI\assets >nul || exit /b 1
echo Ready: dist\MICHI\MICHI.exe
