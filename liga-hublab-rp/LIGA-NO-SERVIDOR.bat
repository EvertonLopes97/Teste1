@echo off
chcp 65001 >nul
REM Liga HubLab RP: liga com código de acesso pra cada pessoa, rodando só neste PC (http://localhost:8787).
REM Não abre pra internet: pra amigos de fora entrarem, isso é um passo à parte, que você decide.
REM Precisa do Node 18 ou mais novo (https://nodejs.org).
cd /d "%~dp0"
where node >nul 2>nul || (echo Não achei o Node. Instale o Node 18+ e rode de novo. & pause & exit /b 1)
:menu
echo.
echo  1 - Criar o MEU código (administrador)
echo  2 - Criar código de um amigo
echo  3 - Ver quem tem código
echo  4 - Ligar a liga neste PC e abrir o painel
echo  5 - Sair
set /p op=Escolha: 
if "%op%"=="1" goto admin
if "%op%"=="2" goto amigo
if "%op%"=="3" goto lista
if "%op%"=="4" goto ligar
goto fim
:admin
set /p nome=Seu nome (igual vai aparecer na liga): 
node servidor\contas.js nova "%nome%" --admin
goto menu
:amigo
set /p nome=Nome do amigo: 
node servidor\contas.js nova "%nome%"
goto menu
:lista
node servidor\contas.js lista
goto menu
:ligar
echo Ligando a liga numa janela nova (feche aquela janela pra desligar)...
start "Liga HubLab RP" node servidor\servidor.js
timeout /t 3 /nobreak >nul
start "" "http://localhost:8787/liga.html"
goto menu
:fim