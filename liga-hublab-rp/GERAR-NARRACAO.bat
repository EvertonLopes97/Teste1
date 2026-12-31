@echo off
chcp 65001 >nul
REM Liga HubLab RP: grava as falas do narrador com a sua voz no VoiceStudio (deixe o VoiceStudio ABERTO).
REM Ex.: GERAR-NARRACAO.bat --voz "detto"     (escolhe o perfil)
cd /d "%~dp0"
python ferramentas\narracao\gerar_narracao.py %*
echo.
pause
