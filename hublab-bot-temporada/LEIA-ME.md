# Bot do bolão: pausa sem jogo + temporada 2027

O que faz (no servidor bot.hublab.agency, no processo hublab-bot do pm2):
- Mensagens de jogo e ranking no WhatsApp (JOGOS DE HOJE, BOLÃO, COMEÇOU, GOL, FIM, GREEN,
  odds/📢, RECAP, Ranking) só saem quando tem jogo de ontem, hoje ou amanhã na tabela jogos_bot.
  Sem jogo, ficam paradas; voltam sozinhas com os primeiros jogos (Estaduais em janeiro contam).
- Aviso de live e avisos manuais continuam normais.
- O recap usa o ranking da temporada 2027 (o mesmo do site: total menos o retrato de 2026
  guardado em hublab_dados, chave bolao_fechamento_2026). HubCoins não mudam.

Como ligar: rodar ENVIAR-PAUSA-DO-BOT.bat e arrastar o hublabsever.pem.

Chave manual (opcional), no .env do bot: ANUNCIOS_JOGOS=auto (padrão) | pausado | ligado,
depois `pm2 restart hublab-bot --update-env`.

Desfazer: no servidor, `node ~/hublab-bot-temporada/aplicar-no-servidor.js --desfazer`
(volta whatsapp.js e supabase-sync.js das cópias *.antes-temporada).

## Liga/desliga rápido (23/12/2026)
- DESLIGAR-ANUNCIOS-DO-BOT.bat: o bot do bolão para de mandar qualquer mensagem no WhatsApp
  (anuncios-modo.txt = mudo). Ele continua atualizando o site. Não mexe na Liga.
- LIGAR-ANUNCIOS-DO-BOT.bat: volta pro automático (jogo e ranking saem quando tem jogo).
- Os dois acham sozinhos o hublabsever.pem na pasta Downloads. Na primeira vez instalam e
  reiniciam o bot; depois só trocam o arquivo de modo (vale em até 30 segundos, sem reiniciar).
