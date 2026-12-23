@echo off
setlocal
title HubLab Bot - desligar anuncios de jogo
echo.
echo  HubLab Bot - desligar anuncios de jogo
echo  -------------------------------------------------
echo  Para todas as mensagens do bot do bolao no WhatsApp. O site segue atualizando.
echo  A Liga nao muda.
echo.
set "CHAVE=%USERPROFILE%\Downloads\hublabsever.pem"
if not exist "%CHAVE%" (
  set "CHAVE="
  set /p CHAVE=Arraste aqui o arquivo hublabsever.pem e aperte Enter: 
)
set "CHAVE=%CHAVE:"=%"
if not exist "%CHAVE%" (
  echo  Nao achei a chave hublabsever.pem. Confira e rode de novo.
  pause
  exit /b 1
)
set "SERVIDOR=ubuntu@bot.hublab.agency"
echo  Conectando no servidor (se perguntar se confia, responda yes)...
ssh -i "%CHAVE%" %SERVIDOR% "mkdir -p ~/hublab-bot-temporada"
scp -i "%CHAVE%" "%~dp0temporada-bot.js" "%~dp0aplicar-no-servidor.js" %SERVIDOR%:hublab-bot-temporada/
if errorlevel 1 (
  echo  O envio falhou. Mande esta tela pro Claude.
  pause
  exit /b 1
)
ssh -t -i "%CHAVE%" %SERVIDOR% "node ~/hublab-bot-temporada/aplicar-no-servidor.js --modo mudo"
echo.
echo  Se apareceu "Pronto", ja esta valendo. Se deu erro, mande um print pro Claude.
pause
