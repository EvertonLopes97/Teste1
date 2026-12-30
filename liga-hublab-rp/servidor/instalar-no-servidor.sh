#!/usr/bin/env bash
# Instala (ou atualiza) a Liga HubLab RP oficial no servidor do bot, ligada 24 horas.
#
# O que ele faz, nesta ordem:
#   1. confere o Node e o pm2 (os mesmos que já rodam o bot) e liga o Supabase do bot na liga
#      (copia só SUPABASE_URL e SUPABASE_KEY do .env do bot pra servidor/.env-nuvem, que não vai pro Git);
#   2. na primeira vez cria a sua conta de administrador e mostra o código UMA vez;
#      depois liga a liga no pm2 com o nome "liga-hublab" (porta 8787, só pra dentro da máquina) e salva,
#      pra ela voltar sozinha se o servidor reiniciar;
#   3. no Caddy, faz https://bot.hublab.agency/liga... apontar pra liga (guarda cópia do Caddyfile antes
#      e volta a cópia sozinho se o Caddy não aceitar);
#   4. testa por dentro e por fora.
#
# Não mexe no bot, nem nos dados da liga (servidor/dados-servidor), nem abre porta nova.
# Tudo da liga fica salvo também no Supabase, na tabela hublab_dados do bot (ver servidor/nuvem.js).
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

# 1b. Supabase: usa o mesmo do bot (copia só SUPABASE_URL e SUPABASE_KEY do .env do bot) ------
ENV_NUVEM="servidor/.env-nuvem"
if [ -s "$ENV_NUVEM" ]; then
  ok "Supabase já configurado pra liga ($ENV_NUVEM)."
else
  ENV_BOT="$(pm2 jlist 2>/dev/null | node -e '
    let t = ""; process.stdin.on("data", c => t += c).on("end", () => {
      let l = []; try { l = JSON.parse(t); } catch (e) {}
      const fs = require("fs"), path = require("path");
      for (const p of l) {
        const cwd = p && p.pm2_env && p.pm2_env.pm_cwd; if (!cwd || p.name === "liga-hublab") continue;
        const arq = path.join(cwd, ".env");
        try { if (/^\s*SUPABASE_URL\s*=/m.test(fs.readFileSync(arq, "utf8"))) { console.log(arq); return; } } catch (e) {}
      }
    });' 2>/dev/null)"
  if [ -n "$ENV_BOT" ]; then
    ( umask 077; grep -E '^[[:space:]]*(SUPABASE_URL|SUPABASE_KEY)[[:space:]]*=' "$ENV_BOT" > "$ENV_NUVEM" )
    chmod 600 "$ENV_NUVEM"
    ok "Copiei o endereço e a chave do Supabase do bot ($ENV_BOT) pra $ENV_NUVEM."
  else
    aviso "Não achei o .env do bot com SUPABASE_URL. A liga liga mesmo assim, salvando só no disco do servidor.
Mande essa tela pro Claude."
  fi
fi
if [ -s "$ENV_NUVEM" ]; then
  node servidor/nuvem.js --testar || aviso "O Supabase não aceitou gravar na tabela hublab_dados. A liga liga mesmo assim, salvando no disco. Mande essa tela pro Claude."
fi

# 2a. conta de administrador (só na primeira vez; antes de ligar, pros times nascerem no seu nome)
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

# 2. pm2 ----------------------------------------------------------------------
pm2 startOrReload servidor/liga.pm2.config.js --update-env || erro "O pm2 não conseguiu ligar a liga."
pm2 save >/dev/null 2>&1 || aviso "O pm2 não salvou a lista. Rode 'pm2 save' depois."
ok "Liga ligada no pm2 com o nome liga-hublab."

# a liga nova primeiro baixa tudo do Supabase (liga, contas, histórico e áudios) e só depois abre a porta:
# com o histórico grande isso passa de 10 segundos, então espera até uns 3 minutos antes de dizer que não subiu
INFO=""
echo "Esperando a liga voltar (ela baixa os dados do Supabase antes; pode levar uns minutos)..."
for i in $(seq 1 90); do
  INFO="$(curl -s --max-time 3 "http://127.0.0.1:$PORTA/liga/info" || true)"
  case "$INFO" in *servidor*) break;; esac
  if [ $((i % 10)) -eq 0 ]; then echo "  ainda carregando... ($((i * 2)) s)"; fi
  sleep 2
done
case "$INFO" in
  *servidor*) ok "A liga responde por dentro: $INFO";;
  *) pm2 status liga-hublab || true; pm2 logs liga-hublab --lines 40 --nostream --err || true; pm2 logs liga-hublab --lines 20 --nostream --out || true
     erro "A liga não respondeu na porta $PORTA depois de 3 minutos. Mande esta tela pro Claude.";;
esac

# 4. Caddy --------------------------------------------------------------------
CADDYFILE=""
for f in /etc/caddy/Caddyfile "$HOME/Caddyfile" /root/Caddyfile; do
  if $SUDO test -f "$f"; then CADDYFILE="$f"; break; fi
done

# /liga e /liga/... = a liga oficial que o site usa; /liga-aovivo/... = o jogo ao vivo 24h (assistir: /liga-aovivo/assistir)
BLOCO="	@ligahublab path /liga /liga/*
	handle @ligahublab {
		reverse_proxy 127.0.0.1:$PORTA
	}
	redir /liga-aovivo /liga-aovivo/assistir
	handle_path /liga-aovivo/* {
		reverse_proxy 127.0.0.1:$PORTA
	}"

NGINXCONF=""
if [ -z "$CADDYFILE" ] && command -v nginx >/dev/null 2>&1; then
  NGINXCONF="$($SUDO grep -l -E "server_name[[:space:]]+([^;]*[[:space:]])?$(echo "$DOMINIO" | sed 's/\./\\./g')[[:space:];]" /etc/nginx/sites-enabled/* 2>/dev/null | head -n1)"
fi

if [ -z "$CADDYFILE" ] && [ -n "$NGINXCONF" ]; then
  # Servidor com nginx (é o caso do bot hoje): põe /liga e /liga-aovivo no bloco 443 do bot.hublab.agency,
  # logo antes do "location / { return 404; }". Guarda cópia fora do nginx e volta sozinho se o nginx não aceitar.
  REAL="$(readlink -f "$NGINXCONF")"
  if $SUDO grep -q 'liga-hublab (inicio)' "$REAL"; then
    ok "O nginx já manda /liga e /liga-aovivo pra liga ($REAL)."
  else
    COPIA="$HOME/nginx-$(basename "$REAL").antes-da-liga-$(date +%Y%m%d-%H%M%S)"
    $SUDO cp "$REAL" "$COPIA" || erro "Não consegui guardar a cópia do nginx."
    TMP="$(mktemp)"
    if $SUDO cat "$REAL" | python3 -c '
import re, sys
t = sys.stdin.read()
alvo = re.compile(r"^([ \t]*)location[ \t]+/[ \t]*\{[ \t]*return[ \t]+404;[ \t]*\}[ \t]*$", re.M)
achados = alvo.findall(t)
if len(achados) != 1:
    sys.exit(3)
cab = ("proxy_http_version 1.1; proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; "
       "proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; "
       "proxy_buffering off; proxy_read_timeout 1h; client_max_body_size 5m;")
def bloco(m):
    e = m.group(1)
    return "\n".join([
        e + "# liga-hublab (inicio)",
        e + "location = /liga { proxy_pass http://127.0.0.1:" + sys.argv[1] + "; " + cab + " }",
        e + "location /liga/ { proxy_pass http://127.0.0.1:" + sys.argv[1] + "; " + cab + " }",
        e + "location = /liga-aovivo { return 302 /liga-aovivo/assistir; }",
        e + "location /liga-aovivo/ { proxy_pass http://127.0.0.1:" + sys.argv[1] + "/; " + cab + " }",
        e + "# liga-hublab (fim)",
        m.group(0)])
sys.stdout.write(alvo.sub(bloco, t))
' "$PORTA" > "$TMP"; then
      $SUDO cp "$TMP" "$REAL"; rm -f "$TMP"
      if $SUDO nginx -t >/dev/null 2>&1 && $SUDO systemctl reload nginx; then
        ok "nginx atualizado: https://$DOMINIO/liga (liga oficial) e https://$DOMINIO/liga-aovivo/assistir (jogo ao vivo 24h). Cópia antiga em $COPIA"
      else
        $SUDO cp "$COPIA" "$REAL"; $SUDO nginx -t >/dev/null 2>&1 && $SUDO systemctl reload nginx
        aviso "O nginx não aceitou a mudança, então voltei como estava. Mande esta tela pro Claude, com o resultado de:  sudo nginx -t"
      fi
    else
      rm -f "$TMP"
      aviso "Não achei um lugar único pra encaixar a liga no nginx ($REAL). Nada foi mudado. Mande esta tela pro Claude."
    fi
  fi
elif [ -z "$CADDYFILE" ]; then
  aviso "Não achei o Caddyfile nem o nginx do $DOMINIO. A liga está ligada, mas ainda não aparece no site.
Mande pro Claude o resultado deste comando:  ls /etc/caddy /etc/nginx/sites-enabled; ps aux | grep -i -E 'caddy|nginx' | head"
elif $SUDO grep -q '@ligahublab' "$CADDYFILE"; then
  ok "O Caddy já manda /liga e /liga-aovivo pra liga ($CADDYFILE)."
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
        ok "Caddy atualizado: https://$DOMINIO/liga (liga oficial) e https://$DOMINIO/liga-aovivo/assistir (jogo ao vivo 24h). Cópia antiga em $COPIA"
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
  *servidor*) ok "Tudo certo: https://$DOMINIO/liga/info responde. Ao vivo 24h: https://$DOMINIO/liga-aovivo/assistir . Pode avisar o Claude que a liga está no ar.";;
  *) aviso "Por fora ainda não respondeu (veio: ${FORA:-nada}). Mande esta tela pro Claude.";;
esac

# 6. voz de IA da coletiva (Kokoro). Se não der, a liga segue igual, com a voz do navegador.
bash "$DIR/servidor/instalar-voz.sh" || aviso "A voz de IA não instalou agora. A liga segue normal."

echo
echo "Comandos úteis:  pm2 logs liga-hublab   |   pm2 restart liga-hublab   |   node servidor/contas.js nova \"Nome\""
