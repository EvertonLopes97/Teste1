#!/usr/bin/env bash
# Voz de IA da liga (Kokoro): instala e liga 24 horas no servidor, sem precisar do seu PC ligado.
# Quem chama é o instalar-no-servidor.sh, no fim. Se algo der errado aqui, a liga continua normal
# (a coletiva só usa a voz do navegador, como antes). Rodar de novo é seguro: só atualiza.
#
# O que ele faz:
#   1. confere memória e disco (precisa de uns 700 MB de memória livre e 1 GB de disco);
#   2. cria um ambiente Python só da voz (servidor/voz/.venv) e instala o kokoro-onnx;
#   3. baixa o modelo Kokoro (uns 350 MB, só na primeira vez) e confere o arquivo;
#   4. liga no pm2 com o nome "voz-liga" (porta 8790, só pra dentro da máquina) e testa.
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VOZ="$DIR/voz"
ok()   { printf '\n\033[32m[ok]\033[0m %s\n' "$*"; }
aviso(){ printf '\n\033[33m[voz]\033[0m %s\n' "$*"; }
para() { aviso "$* A liga segue normal, só sem a voz de IA por enquanto. Mande esta tela pro Claude."; exit 0; }

echo "Voz de IA da liga: instalando em $VOZ"
LIVRE_MB="$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0)"
TOTAL_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0)"
DISCO_MB="$(df -Pm "$VOZ" 2>/dev/null | awk 'NR==2 {print $4}')"
echo "Memória: ${LIVRE_MB} MB livres de ${TOTAL_MB} MB. Disco livre: ${DISCO_MB:-?} MB."
if pm2 describe voz-liga >/dev/null 2>&1; then JA=1; else JA=0; fi
[ "$JA" = 1 ] || [ "$LIVRE_MB" -ge 700 ] 2>/dev/null || para "Memória livre baixa (${LIVRE_MB} MB; precisa de uns 700 MB)."
[ "${DISCO_MB:-0}" -ge 1000 ] 2>/dev/null || para "Pouco disco livre (${DISCO_MB:-?} MB; precisa de 1 GB)."

command -v python3 >/dev/null 2>&1 || para "Não achei o Python 3 no servidor."
PYV="$(python3 -c 'import sys; print("%d%02d" % sys.version_info[:2])')"
[ "$PYV" -ge 310 ] 2>/dev/null && [ "$PYV" -lt 314 ] 2>/dev/null || para "O Python daqui é o $(python3 -V 2>&1); a voz precisa do 3.10 ao 3.13."
if [ ! -x "$VOZ/.venv/bin/python" ]; then
  python3 -m venv "$VOZ/.venv" 2>/dev/null || {
    SUDO=""; [ "$(id -u)" != "0" ] && SUDO="sudo"
    aviso "Instalando o pacote python3-venv do sistema (pode pedir a senha do servidor)..."
    $SUDO apt-get install -y python3-venv >/dev/null 2>&1 && python3 -m venv "$VOZ/.venv"
  } || para "Não consegui criar o ambiente Python da voz."
fi
"$VOZ/.venv/bin/python" -m pip install -q --upgrade pip >/dev/null 2>&1
"$VOZ/.venv/bin/python" -m pip install -q "kokoro-onnx==0.6.1" soundfile || para "Não consegui instalar o kokoro-onnx."
ok "Bibliotecas da voz instaladas."

mkdir -p "$VOZ/modelos"
baixar() { # arquivo, endereço, sha256
  local arq="$VOZ/modelos/$1"
  if [ -s "$arq" ] && echo "$3  $arq" | sha256sum -c --status 2>/dev/null; then return 0; fi
  echo "Baixando $1..."
  curl -fsSL --retry 3 -o "$arq.parte" "$2" || return 1
  echo "$3  $arq.parte" | sha256sum -c --status || { rm -f "$arq.parte"; return 1; }
  mv "$arq.parte" "$arq"
}
URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1"
baixar kokoro-v1.0.onnx "$URL/kokoro-v1.0.onnx" beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a || para "Não consegui baixar o modelo da voz."
baixar voices-v1.0.bin "$URL/voices-v1.0.bin" bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d || para "Não consegui baixar as vozes."
ok "Modelo Kokoro baixado e conferido."

if [ "$JA" = 1 ]; then pm2 restart voz-liga --update-env >/dev/null; else pm2 start "$VOZ/voz.pm2.config.js" >/dev/null; fi || para "O pm2 não ligou a voz."
pm2 save >/dev/null 2>&1
for i in $(seq 1 40); do
  if curl -fs http://127.0.0.1:8790/saude >/dev/null 2>&1; then break; fi; sleep 2
done
if curl -fs -o /dev/null -X POST -H 'Content-Type: application/json' -d '{"texto":"Teste da voz da liga.","voz":"fem"}' http://127.0.0.1:8790/falar; then
  ok "Voz de IA ligada 24 horas (pm2: voz-liga). A coletiva já fala com ela."
else
  pm2 stop voz-liga >/dev/null 2>&1
  para "A voz não respondeu no teste (veja: pm2 logs voz-liga)."
fi
