@echo off
setlocal
title Liga HubLab RP - enviar pro servidor do bot
echo.
echo  Liga HubLab RP - enviar a liga oficial pro servidor do bot (bot.hublab.agency)
echo  ------------------------------------------------------------------------------
echo  Isto copia a pasta da liga pro servidor e liga ela 24 horas (pm2 + Caddy).
echo  Nao mexe no bot nem nos dados da liga que ja estiverem la.
echo.
echo  Voce precisa da chave de acesso do servidor (o arquivo .pem que voce usa pra entrar nele).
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
set "PACOTE=%TEMP%\liga-hublab-rp.tgz"

echo.
echo  1/3 Empacotando a pasta da liga...
if exist "%PACOTE%" del "%PACOTE%"
tar -czf "%PACOTE%" --exclude=*dados-servidor* --exclude=*.env-nuvem* --exclude=*.bat -C "%~dp0." .
if errorlevel 1 (
  echo  Nao consegui empacotar. Mande esta tela pro Claude.
  pause
  exit /b 1
)

echo  2/3 Enviando pro servidor (na primeira vez ele pergunta se confia, responda yes)...
scp -i "%CHAVE%" "%PACOTE%" %USUARIO%@%SERVIDOR%:liga-hublab-rp.tgz
if errorlevel 1 (
  echo  O envio falhou. Mande esta tela pro Claude.
  pause
  exit /b 1
)

echo  3/3 Instalando e ligando no servidor...
ssh -t -i "%CHAVE%" %USUARIO%@%SERVIDOR% "mkdir -p ~/liga-hublab-rp && tar -xzf ~/liga-hublab-rp.tgz -C ~/liga-hublab-rp && rm -f ~/liga-hublab-rp.tgz && sed -i 's/\r$//' ~/liga-hublab-rp/servidor/*.sh && bash ~/liga-hublab-rp/servidor/instalar-no-servidor.sh"

del "%PACOTE%" 2>nul
echo.
echo  Pronto. Se apareceu o codigo de administrador, anote. Mande um print desta tela pro Claude.
pause
