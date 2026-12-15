@echo off
setlocal
title HubLab Bot - pausar anuncios sem jogo
echo.
echo  HubLab Bot - pausa os anuncios de jogo e ranking no WhatsApp quando nao tem jogo
echo  ---------------------------------------------------------------------------------
echo  O bot so volta a anunciar jogo e ranking quando tiver jogo (sozinho).
echo  Live e avisos continuam normais. O recap passa a usar o ranking 2027 (zerado).
echo  Guarda copia dos arquivos antes de mexer.
echo.
echo  Voce precisa da chave do servidor (o arquivo hublabsever.pem, na pasta Downloads).
echo.
set "CHAVE="
set /p CHAVE=Arraste aqui o arquivo .pem e aperte Enter: 
set "CHAVE=%CHAVE:"=%"
if not exist "%CHAVE%" (
  echo.
  echo  Nao achei esse arquivo. Confira o caminho e rode de novo.
  pause
  exit /b 1
)
set "USUARIO=ubuntu"
set /p USUARIO=Usuario do servidor [Enter = ubuntu]: 
set "SERVIDOR=bot.hublab.agency"

echo.
echo  1/2 Enviando pro servidor (se perguntar se confia, responda yes)...
ssh -i "%CHAVE%" %USUARIO%@%SERVIDOR% "mkdir -p ~/hublab-bot-temporada"
scp -i "%CHAVE%" "%~dp0temporada-bot.js" "%~dp0aplicar-no-servidor.js" %USUARIO%@%SERVIDOR%:hublab-bot-temporada/
if errorlevel 1 (
  echo  O envio falhou. Mande esta tela pro Claude.
  pause
  exit /b 1
)

echo  2/2 Ligando no bot...
ssh -t -i "%CHAVE%" %USUARIO%@%SERVIDOR% "node ~/hublab-bot-temporada/aplicar-no-servidor.js"

echo.
echo  Se apareceu "Pronto", ja esta valendo. Mande um print desta tela pro Claude.
pause
