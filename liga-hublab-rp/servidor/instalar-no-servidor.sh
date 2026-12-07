#!/usr/bin/env bash
# Instala (ou atualiza) a Liga HubLab RP oficial no servidor do bot, ligada 24 horas.
#
# O que ele faz, nesta ordem:
#   1. confere o Node e o pm2 (os mesmos que já rodam o bot);
#   2. liga a liga no pm2 com o nome "liga-hublab" (porta 8787, só pra dentro da máquina) e salva,
#      pra ela voltar sozinha se o servidor reiniciar;
#   3. na primeira vez, cria a sua conta de administrador e mostra o código UMA vez;
#   4. no Caddy, faz https://bot.hublab.agency/liga... apontar pra liga (guarda cópia do Caddyfile antes
#      e volta a cópia sozinho se o Caddy não aceitar);
#   5. testa por dentro e por fora.
#
# Não mexe no bot, nem nos dados da liga (servidor/dados-servidor), nem abre porta nova.
# Rodar de novo é seguro: só atualiza.

set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR" || exit 1
DOMINIO="bot.hublab.agency"
PORTA=8787
SUDO=""; [ "$(id -u)" != "0" ] && SUDO="sudo"

ok()   { printf '\n\033[32m[ok]\033[0m %s\n' "$*"; }
aviso(){ printf '\n\033[33m[atenção]\033[0m %s\n' "$*"; }
erro() { printf '\n\033[31m[parou]\033[0m %s\n' "$*"; exit 1; }

echo "Liga HubLab RP: instalando em $DIR"

# 1. Node e pm2 ---------------------------------------------------------------
command -v node >/dev/null 2>&1 || erro "Não achei o Node nesta máquina. Manda essa mensagem pro Claude."
NODE_MAIOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAIOR" -ge 18 ] 2>/dev/null || erro "O Node daqui é a versão $(node -v); a liga precisa da 18 ou mais nova."
command -v pm2 >/dev/null 2>&1 || erro "Não achei o pm2 com este usuário. Entre com o mesmo usuário que roda o bot (o que aparece no 'pm2 list') e rode de novo."
ok "Node $(node -v) e pm2 encontrados."

node --check servidor/servidor.js || erro "O arquivo servidor/servidor.js veio quebrado. Mande essa tela pro Claude."
mkdir -p servidor/dados-servidor

# 2. pm2 ----------------------------------------------------------------------
pm2 startOrReload servidor/liga.pm2.config.js --update-env || erro "O pm2 não conseguiu ligar a liga."
pm2 save >/dev/null 2>&1 || aviso "O pm2 não salvou a lista. Rode 'pm2 save' depois."
ok "Liga ligada no pm2 com o nome liga-hublab."

INFO=""
for i in 1 2 3 4 5 6 7 8 9 10; do
  INFO="$(curl -s --max-time 3 "http://127.0.0.1:$PORTA/liga/info" || true)"
  case "$INFO" in *servidor*) break;; esac
  sleep 1
done
case "$INFO" in
  *servidor*) ok "A liga responde por dentro: $INFO";;
  *) pm2 logs liga-hublab --lines 30 --nostream; erro "A liga não respondeu na porta $PORTA. Mande esta tela pro Claude.";;
esac

# 3. conta de administrador (só na primeira vez) ------------------------------
LISTA="$(node servidor/contas.js lista 2>&1 || true)"
case "$LISTA" in
  *"Ninguém tem código"*)
    echo
    echo "================================================================"
    echo " SUA CONTA DE ADMINISTRADOR DA LIGA (aparece só agora, anote):"
    node servidor/contas.js nova "Everton" --admin
    echo " É com esse código que você entra na liga oficial no site."
    echo "================================================================"
    ;;
  *) ok "Contas que já existem:"; echo "$LISTA";;
esac

# 4. Caddy --------------------------------------------------------------------
CADDYFILE=""
for f in /etc/caddy/Caddyfile "$HOME/Caddyfile" /root/Caddyfile; do
  if $SUDO test -f "$f"; then CADDYFILE="$f"; break; fi
done

BLOCO="	handle /liga* {
		reverse_proxy 127.0.0.1:$PORTA
	}"

if [ -z "$CADDYFILE" ]; then
  aviso "Não achei o Caddyfile. A liga está ligada, mas ainda não aparece no site.
Mande pro Claude o resultado deste comando:  ls /etc/caddy; ps aux | grep -i -E 'caddy|nginx' | head"
elif $SUDO grep -q 'handle /liga\*' "$CADDYFILE"; then
  ok "O Caddy já manda /liga pra liga ($CADDYFILE)."
else
  LINHAS="$($SUDO grep -n -E "^[[:space:]]*([^#]*[ ,])?(https?://)?$(echo "$DOMINIO" | sed 's/\./\\./g')([ ,:][^{]*)?\{[[:space:]]*$" "$CADDYFILE" | cut -d: -f1)"
  QTD="$(printf '%s\n' "$LINHAS" | grep -c . || true)"
  if [ "$QTD" != "1" ]; then
    aviso "Não achei um bloco único do $DOMINIO no $CADDYFILE. A liga está ligada, mas ainda não aparece no site.
Mande pro Claude o resultado deste comando:  $SUDO cat $CADDYFILE"
  else
    COPIA="$CADDYFILE.antes-da-liga-$(date +%Y%m%d-%H%M%S)"
    $SUDO cp "$CADDYFILE" "$COPIA" || erro "Não consegui guardar a cópia do Caddyfile."
    TMP="$(mktemp)"
    $SUDO awk -v n="$LINHAS" -v bloco="$BLOCO" '{ print } NR == n { print bloco }' "$CADDYFILE" > "$TMP"
    $SUDO cp "$TMP" "$CADDYFILE"; rm -f "$TMP"
    if command -v caddy >/dev/null 2>&1 && ! $SUDO caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1; then
      $SUDO cp "$COPIA" "$CADDYFILE"
      aviso "O Caddy não aceitou a mudança, então voltei o Caddyfile como estava. Mande essa tela pro Claude."
    else
      if $SUDO systemctl reload caddy 2>/dev/null || $SUDO caddy reload --config "$CADDYFILE" --adapter caddyfile 2>/dev/null; then
        ok "Caddy atualizado: https://$DOMINIO/liga agora leva pra liga. Cópia antiga em $COPIA"
      else
        $SUDO cp "$COPIA" "$CADDYFILE"
        aviso "Não consegui recarregar o Caddy, então voltei o Caddyfile como estava. Mande essa tela pro Claude."
      fi
    fi
  fi
fi

# 5. teste de fora --------------------------------------------------------------
sleep 2
FORA="$(curl -s --max-time 8 "https://$DOMINIO/liga/info" || true)"
case "$FORA" in
  *servidor*) ok "Tudo certo: https://$DOMINIO/liga/info responde. Pode avisar o Claude que a liga está no ar.";;
  *) aviso "Por fora ainda não respondeu (veio: ${FORA:-nada}). Mande esta tela pro Claude.";;
esac

echo
echo "Comandos úteis:  pm2 logs liga-hublab   |   pm2 restart liga-hublab   |   node servidor/contas.js nova \"Nome\""
